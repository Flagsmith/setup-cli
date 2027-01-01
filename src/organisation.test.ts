import { describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import * as path from 'node:path'

import { discoverConfig, resolveOrganisation } from './organisation.js'

// A git repository with a nested directory, like a checked-out workspace.
function repo(): { root: string; nested: string } {
  const root = mkdtempSync(path.join(tmpdir(), 'setup-cli-'))
  mkdirSync(path.join(root, '.git'))
  const nested = path.join(root, 'apps', 'web')
  mkdirSync(nested, { recursive: true })
  return { root, nested }
}

function writeConfig(dir: string, config: unknown): string {
  const file = path.join(dir, 'flagsmith.json')
  writeFileSync(file, JSON.stringify(config))
  return file
}

describe('resolveOrganisation', () => {
  it('prefers the input over the environment and flagsmith.json', () => {
    const { root } = repo()
    writeConfig(root, { organisation: 3 })

    expect(
      resolveOrganisation(' 1 ', { FLAGSMITH_ORGANISATION: '2' }, root),
    ).toEqual({ id: 1, source: 'input' })
  })

  it('falls back to FLAGSMITH_ORGANISATION', () => {
    const { root } = repo()
    writeConfig(root, { organisation: 3 })

    expect(
      resolveOrganisation('', { FLAGSMITH_ORGANISATION: '2' }, root),
    ).toEqual({ id: 2, source: 'FLAGSMITH_ORGANISATION' })
  })

  it.each([3, '3'])('reads %j from the nearest flagsmith.json', (value) => {
    const { root, nested } = repo()
    const file = writeConfig(root, { organisation: value, project: 10 })

    expect(resolveOrganisation('', {}, nested)).toEqual({
      id: 3,
      source: file,
    })
  })

  it('reads the file named by FLAGSMITH_CONFIG_PATH', () => {
    const { root, nested } = repo()
    writeConfig(root, { organisation: 3 })
    const other = writeConfig(nested, { organisation: 4 })

    expect(
      resolveOrganisation('', { FLAGSMITH_CONFIG_PATH: other }, root),
    ).toEqual({ id: 4, source: other })
  })

  it('is undefined without a source', () => {
    const { root } = repo()

    expect(resolveOrganisation('', {}, root)).toBeUndefined()
  })

  it('is undefined when flagsmith.json has no organisation', () => {
    const { root } = repo()
    writeConfig(root, { project: 10 })

    expect(resolveOrganisation('', {}, root)).toBeUndefined()
  })

  it.each([
    ['the input', 'Acme', {}, undefined],
    [
      'FLAGSMITH_ORGANISATION',
      '',
      { FLAGSMITH_ORGANISATION: 'Acme' },
      undefined,
    ],
    ['flagsmith.json', '', {}, { organisation: 'Acme' }],
    ['the input', '0', {}, undefined],
  ])('rejects a name or invalid ID from %s', (_, input, env, config) => {
    const { root } = repo()
    if (config) {
      writeConfig(root, config)
    }

    expect(() => resolveOrganisation(input, env, root)).toThrow(
      'must be an organisation ID',
    )
  })

  it('names a flagsmith.json that is not JSON', () => {
    const { root } = repo()
    writeFileSync(path.join(root, 'flagsmith.json'), '{nope')

    expect(() => resolveOrganisation('', {}, root)).toThrow(
      `Could not read ${path.join(root, 'flagsmith.json')}`,
    )
  })
})

describe('discoverConfig', () => {
  it('stops at the git top level', () => {
    const parent = mkdtempSync(path.join(tmpdir(), 'setup-cli-'))
    writeConfig(parent, { organisation: 1 })
    const root = path.join(parent, 'repo')
    mkdirSync(path.join(root, '.git'), { recursive: true })

    expect(discoverConfig(root)).toBeUndefined()
  })

  it('only checks the directory itself outside a git repository', () => {
    const parent = mkdtempSync(path.join(tmpdir(), 'setup-cli-'))
    writeConfig(parent, { organisation: 1 })
    const child = path.join(parent, 'child')
    mkdirSync(child)

    expect(discoverConfig(child)).toBeUndefined()
    expect(discoverConfig(parent)).toBe(path.join(parent, 'flagsmith.json'))
  })
})
