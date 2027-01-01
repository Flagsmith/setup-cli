import * as fs from 'node:fs'
import * as path from 'node:path'

import * as exec from '@actions/exec'

export interface ResolvedOrganisation {
  id: number
  /** Where the CLI found the ID: `cli`, `env` or `config`. */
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

/**
 * The context from `flagsmith config --json`. Only organisation IDs are
 * accepted: a name can't be resolved before authenticating, and names aren't
 * unique.
 */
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
  if (value === undefined || value === null) {
    return { apiUrl }
  }
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw new Error(
      `The organisation must be an ID, got "${String(value)}" (source: ${String(source)}). ` +
        "Names can't be used for the token exchange. Find the ID in " +
        'Organisation settings.',
    )
  }
  return { apiUrl, organisation: { id: value, source: String(source) } }
}

/** Whether the workspace holds a checked-out repository. */
export function isCheckedOut(
  workspace: string | undefined = process.env.GITHUB_WORKSPACE,
): boolean {
  return !!workspace && fs.existsSync(path.join(workspace, '.git'))
}
