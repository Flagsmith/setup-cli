import * as exec from '@actions/exec'

import { ORGANISATION_ENV } from './constants.js'

export interface ResolvedOrganisation {
  id: number
  /** Where the ID came from, for the job log. */
  source: string
}

interface ResolvedValue {
  value?: unknown
  source?: unknown
}

interface CliContext {
  configPath?: ResolvedValue
  organisation?: ResolvedValue
}

/**
 * Resolve the organisation whose trust relationships the token is exchanged
 * against, as the installed CLI resolves it: the `organisation` input (passed
 * as `--organisation`), then `FLAGSMITH_ORGANISATION`, then `flagsmith.json`.
 */
export async function resolveOrganisation(
  input: string,
): Promise<ResolvedOrganisation | undefined> {
  const args = ['config', '--json']
  if (input.trim()) {
    args.push('--organisation', input.trim())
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
      `Could not resolve the organisation with \`flagsmith config\`: ${stderr.trim() || `exit code ${exitCode}`}`,
    )
  }
  return parseCliContext(stdout)
}

/**
 * The organisation from `flagsmith config --json`. Only IDs are accepted: a
 * name can't be resolved before authenticating, and names aren't unique.
 */
export function parseCliContext(
  stdout: string,
): ResolvedOrganisation | undefined {
  let context: CliContext
  try {
    context = JSON.parse(stdout) as CliContext
  } catch {
    throw new Error(
      '`flagsmith config --json` returned output that is not JSON',
    )
  }
  const { value, source } = context.organisation ?? {}
  if (value === undefined || value === null) {
    return undefined
  }
  const where = describeSource(source, context.configPath?.value)
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw new Error(
      `The organisation from ${where} must be an ID, got "${String(value)}". ` +
        "Names can't be used for the token exchange. Find the ID in " +
        'Organisation settings.',
    )
  }
  return { id: value, source: where }
}

function describeSource(source: unknown, configPath: unknown): string {
  switch (source) {
    case 'cli':
      return 'the organisation input'
    case 'env':
      return ORGANISATION_ENV
    case 'config':
      return typeof configPath === 'string' ? configPath : 'flagsmith.json'
    default:
      return String(source)
  }
}
