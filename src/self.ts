import * as core from '@actions/core'
import { exec } from '@actions/exec'

/** The CLI's switch for its own feature flags. */
export const FLAGS_ENABLED_ENV = 'FLAGSMITH_ON_FLAGSMITH_ENABLED'

/** The CLI's switch for its usage telemetry. */
export const EVENTS_ENABLED_ENV = 'FLAGSMITH_ON_FLAGSMITH_EVENTS_ENABLED'

/** State key for the binary the post step sends telemetry with. */
const BINARY_STATE = 'binary'

export interface SelfOptions {
  flags: boolean
  telemetry: boolean
}

/** Turn off what the inputs opt out of, fetch the CLI's flags, and keep the binary for the post step. */
export async function setUpSelf(
  binary: string,
  { flags, telemetry }: SelfOptions,
): Promise<void> {
  // Before the refresh, so an opted-out refresh records nothing either.
  if (telemetry) {
    core.saveState(BINARY_STATE, binary)
  } else {
    core.exportVariable(EVENTS_ENABLED_ENV, 'false')
  }
  if (flags) {
    await runQuietly(binary, ['self', 'flag', 'refresh'])
  } else {
    core.exportVariable(FLAGS_ENABLED_ENV, 'false')
  }
}

/** Send the telemetry the job's commands queued, before the runner cleans up. */
export async function sendTelemetry(): Promise<void> {
  const binary = core.getState(BINARY_STATE)
  if (binary) {
    await runQuietly(binary, ['self', 'telemetry', 'send'])
  }
}

/** Run the CLI for its side effects: stderr to the log, stdout nowhere, never failing the job. */
async function runQuietly(binary: string, args: string[]): Promise<void> {
  try {
    // Silent, as exec writes stderr to its stdout stream otherwise.
    await exec(binary, args, {
      ignoreReturnCode: true,
      silent: true,
      listeners: { stderr: (data) => process.stderr.write(data) },
    })
  } catch (error) {
    core.info(error instanceof Error ? error.message : String(error))
  }
}
