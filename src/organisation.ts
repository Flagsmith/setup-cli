import * as exec from '@actions/exec'

export interface ResolvedOrganisation {
  id: number
  /** Where the CLI found the ID: `cli`, `env` or `config`. */
  source: string
}

interface ResolvedValue {
  value?: unknown
  source?: unknown
}

interface CliContext {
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
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) {
    throw new Error(
      `The organisation must be an ID, got "${String(value)}" (source: ${String(source)}). ` +
        "Names can't be used for the token exchange. Find the ID in " +
        'Organisation settings.',
    )
  }
  return { id: value, source: String(source) }
}
