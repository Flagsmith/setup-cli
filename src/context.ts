import * as fs from 'node:fs'
import * as path from 'node:path'

import * as exec from '@actions/exec'

export interface ResolvedOrganisation {
  /** An ID or a name, as the CLI accepts both. */
  value: number | string
  /** Where the CLI found it: `cli`, `env` or `config`. */
  source: string
}

export interface ResolvedContext {
  /** The API base URL, without a trailing slash. */
  apiUrl: string
  organisation?: ResolvedOrganisation
}

interface ResolvedValue {
  value?: unknown
  source?: unknown
}

interface CliContext {
  apiUrl?: ResolvedValue
  organisation?: ResolvedValue
}

/**
 * Resolve the API URL and organisation as the installed CLI does. Inputs are
 * passed as flags, so they win over FLAGSMITH_API_URL and
 * FLAGSMITH_ORGANISATION, which win over flagsmith.json.
 */
export async function resolveContext(inputs: {
  apiUrl: string
  organisation: string
}): Promise<ResolvedContext> {
  const args = ['config', '--json']
  if (inputs.apiUrl.trim()) {
    args.push('--api-url', inputs.apiUrl.trim())
  }
  if (inputs.organisation.trim()) {
    args.push('--organisation', inputs.organisation.trim())
  }
  const { exitCode, stdout, stderr } = await exec.getExecOutput(
    'flagsmith',
    args,
    {
      ignoreReturnCode: true,
      silent: true,
      // Resolving the context isn't a command the workflow ran.
      env: { ...process.env, DO_NOT_TRACK: '1' } as Record<string, string>,
    },
  )
  if (exitCode !== 0) {
    throw new Error(
      `Could not resolve the Flagsmith context with \`flagsmith config\`: ${stderr.trim() || `exit code ${exitCode}`}`,
    )
  }
  return parseCliContext(stdout)
}

/** The context from `flagsmith config --json`. */
export function parseCliContext(stdout: string): ResolvedContext {
  let context: CliContext
  try {
    context = JSON.parse(stdout) as CliContext
  } catch {
    throw new Error(
      '`flagsmith config --json` returned output that is not JSON',
    )
  }
  const rawApiUrl = context.apiUrl?.value
  if (typeof rawApiUrl !== 'string' || !rawApiUrl) {
    throw new Error('`flagsmith config --json` returned no API URL')
  }
  const apiUrl = new URL(rawApiUrl).href.replace(/\/$/, '')

  const { value, source } = context.organisation ?? {}
  if (typeof value !== 'number' && typeof value !== 'string') {
    return { apiUrl }
  }
  return { apiUrl, organisation: { value, source: String(source) } }
}

/**
 * The organisation's ID for the token exchange. Only IDs are accepted: a name
 * can't be resolved before authenticating, and names aren't unique. Checked
 * only when exchanging, as the CLI accepts names with a static key.
 */
export function organisationId(organisation: ResolvedOrganisation): number {
  const { source, value } = organisation
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw new Error(
      `The organisation must be an ID, got "${String(value)}" (source: ${source}). ` +
        "Names can't be used for the token exchange. Find the ID in " +
        'Organisation settings.',
    )
  }
  return value
}

/** Whether the workspace holds a checked-out repository. */
export function isCheckedOut(
  workspace: string | undefined = process.env.GITHUB_WORKSPACE,
): boolean {
  return !!workspace && fs.existsSync(path.join(workspace, '.git'))
}
