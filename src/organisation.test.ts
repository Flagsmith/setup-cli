import { beforeEach, describe, expect, it, vi } from 'vitest'

import * as exec from '@actions/exec'

import { parseCliContext, resolveOrganisation } from './organisation.js'

vi.mock('@actions/exec', () => ({ getExecOutput: vi.fn() }))

// The shape of `flagsmith config --json`.
function context(
  organisation: unknown,
  source = 'config',
  configPath: string | null = '/repo/flagsmith.json',
): string {
  return JSON.stringify({
    configPath: { value: configPath, source: 'default' },
    organisation: { value: organisation, source },
    project: { value: 10, source: 'config' },
  })
}

describe('parseCliContext', () => {
  it.each([
    ['cli', 'the organisation input'],
    ['env', 'FLAGSMITH_ORGANISATION'],
    ['config', '/repo/flagsmith.json'],
  ])('reads an ID from %s', (source, where) => {
    expect(parseCliContext(context(12345, source))).toEqual({
      id: 12345,
      source: where,
    })
  })

  it('is undefined without an organisation', () => {
    expect(parseCliContext(context(null, 'default', null))).toBeUndefined()
  })

  it.each([['Acme'], [0], [1.5]])('rejects %j', (value) => {
    expect(() => parseCliContext(context(value))).toThrow(
      'The organisation from /repo/flagsmith.json must be an ID',
    )
  })

  it('rejects output that is not JSON', () => {
    expect(() => parseCliContext('Error: nope')).toThrow('not JSON')
  })
})

describe('resolveOrganisation', () => {
  const getExecOutput = vi.mocked(exec.getExecOutput)

  beforeEach(() => {
    getExecOutput.mockReset()
    getExecOutput.mockResolvedValue({
      exitCode: 0,
      stdout: context(12345, 'cli'),
      stderr: '',
    })
  })

  it('passes the input to the CLI as --organisation', async () => {
    await expect(resolveOrganisation(' 12345 ')).resolves.toEqual({
      id: 12345,
      source: 'the organisation input',
    })
    expect(getExecOutput).toHaveBeenCalledWith(
      'flagsmith',
      ['config', '--json', '--organisation', '12345'],
      expect.objectContaining({
        env: expect.objectContaining({ DO_NOT_TRACK: '1' }),
      }),
    )
  })

  it('leaves the CLI to resolve the organisation without an input', async () => {
    await resolveOrganisation('')

    expect(getExecOutput.mock.calls[0]?.[1]).toEqual(['config', '--json'])
  })

  it('reports the CLI error when it fails', async () => {
    getExecOutput.mockResolvedValue({
      exitCode: 1,
      stdout: '',
      stderr: 'Error: parsing /repo/flagsmith.json: invalid character\n',
    })

    await expect(resolveOrganisation('')).rejects.toThrow(
      'Could not resolve the organisation with `flagsmith config`: Error: parsing /repo/flagsmith.json: invalid character',
    )
  })
})
