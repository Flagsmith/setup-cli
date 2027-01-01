import * as fs from 'node:fs'
import * as path from 'node:path'

import {
  CONFIG_FILE_NAME,
  CONFIG_PATH_ENV,
  ORGANISATION_ENV,
} from './constants.js'

export interface ResolvedOrganisation {
  id: number
  /** Where the ID came from, for the job log. */
  source: string
}

/**
 * Resolve the organisation whose trust relationships the token is exchanged
 * against, with the CLI's precedence: the `organisation` input (the CLI's
 * `--organisation`), then `FLAGSMITH_ORGANISATION`, then `flagsmith.json`.
 *
 * Only IDs are accepted: a name can't be resolved before authenticating, and
 * names aren't unique.
 */
export function resolveOrganisation(
  input: string,
  env: NodeJS.ProcessEnv = process.env,
  cwd: string = process.cwd(),
): ResolvedOrganisation | undefined {
  if (input.trim()) {
    return { id: parseId(input, 'The organisation input'), source: 'input' }
  }
  const fromEnv = env[ORGANISATION_ENV]
  if (fromEnv?.trim()) {
    return { id: parseId(fromEnv, ORGANISATION_ENV), source: ORGANISATION_ENV }
  }
  const configPath = env[CONFIG_PATH_ENV] || discoverConfig(cwd)
  if (!configPath) {
    return undefined
  }
  const organisation = readConfig(configPath).organisation
  if (organisation === undefined || organisation === null) {
    return undefined
  }
  return {
    id: parseId(String(organisation), configPath),
    source: configPath,
  }
}

function parseId(raw: string, where: string): number {
  const value = raw.trim()
  if (/^\d+$/.test(value) && Number(value) > 0) {
    return Number(value)
  }
  throw new Error(
    `${where} must be an organisation ID, got "${value}". Names can't be ` +
      'used for the token exchange. Find the ID in Organisation settings.',
  )
}

function readConfig(configPath: string): { organisation?: unknown } {
  let parsed: unknown
  try {
    parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'))
  } catch (error) {
    throw new Error(
      `Could not read ${configPath}: ${error instanceof Error ? error.message : String(error)}`,
    )
  }
  return parsed && typeof parsed === 'object' ? parsed : {}
}

/**
 * The nearest `flagsmith.json`, walking up from `dir` to the git top level,
 * as the CLI finds it. Outside a git repository only `dir` itself is checked.
 */
export function discoverConfig(dir: string): string | undefined {
  const start = path.resolve(dir)
  const stop = gitTopLevel(start) ?? start
  for (let current = start; ; current = path.dirname(current)) {
    const candidate = path.join(current, CONFIG_FILE_NAME)
    if (isFile(candidate)) {
      return candidate
    }
    if (current === stop || current === path.dirname(current)) {
      return undefined
    }
  }
}

function gitTopLevel(dir: string): string | undefined {
  for (let current = dir; ; current = path.dirname(current)) {
    if (fs.existsSync(path.join(current, '.git'))) {
      return current
    }
    if (current === path.dirname(current)) {
      return undefined
    }
  }
}

function isFile(candidate: string): boolean {
  try {
    return fs.statSync(candidate).isFile()
  } catch {
    return false
  }
}
