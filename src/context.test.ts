import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import * as path from 'node:path'

import * as exec from '@actions/exec'

import {
  isCheckedOut,
  organisationId,
  parseCliContext,
  resolveContext,
} from './context.js'

vi.mock('@actions/exec', () => ({ getExecOutput: vi.fn() }))

// The shape of `flagsmith config --json`.
function context(
  organisation: unknown,
  source = 'config',
  apiUrl: unknown = 'https://api.flagsmith.com',
): string {
  return JSON.stringify({
    configPath: { value: '/repo/flagsmith.json', source: 'default' },
    organisation: { value: organisation, source },
    apiUrl: { value: apiUrl, source: 'default' },
  })
}

describe('parseCliContext', () => {
  it.each(['cli', 'env', 'config'])('reads an ID from %s', (source) => {
    expect(parseCliContext(context(12345, source))).toEqual({
      apiUrl: 'https://api.flagsmith.com',
      organisation: { value: 12345, source },
    })
  })

  it('has no organisation when the CLI resolves none', () => {
    expect(parseCliContext(context(null, 'default'))).toEqual({
      apiUrl: 'https://api.flagsmith.com',
    })
  })

  it('normalises the API URL without a trailing slash', () => {
    expect(
      parseCliContext(
        context(null, 'default', 'https://flagsmith.example.com/'),
      ).apiUrl,
    ).toBe('https://flagsmith.example.com')
  })

  it('keeps an organisation name, which the CLI accepts with a static key', () => {
    expect(parseCliContext(context('Acme')).organisation).toEqual({
      value: 'Acme',
      source: 'config',
    })
  })

  it.each([[null], ['']])('rejects a missing API URL %j', (apiUrl) => {
    expect(() => parseCliContext(context(null, 'default', apiUrl))).toThrow(
      'returned no API URL',
    )
  })

  it('rejects output that is not JSON', () => {
    expect(() => parseCliContext('Error: nope')).toThrow('not JSON')
  })
})

describe('organisationId', () => {
  it('returns an ID', () => {
    expect(organisationId({ value: 12345, source: 'cli' })).toBe(12345)
  })

  it.each([['Acme'], [0], [1.5]])('rejects %j', (value) => {
    expect(() => organisationId({ value, source: 'config' })).toThrow(
      'The organisation must be an ID, got',
    )
  })
})

describe('resolveContext', () => {
  const getExecOutput = vi.mocked(exec.getExecOutput)

  beforeEach(() => {
    getExecOutput.mockReset()
  })

  it('passes the inputs to the CLI as flags', async () => {
    getExecOutput.mockResolvedValue({
      exitCode: 0,
      stdout: context(12345, 'cli', 'https://flagsmith.example.com'),
      stderr: '',
    })

    await expect(
      resolveContext({
        apiUrl: ' https://flagsmith.example.com ',
        organisation: ' 12345 ',
      }),
    ).resolves.toEqual({
      apiUrl: 'https://flagsmith.example.com',
      organisation: { value: 12345, source: 'cli' },
    })
    expect(getExecOutput).toHaveBeenCalledWith(
      'flagsmith',
      [
        'config',
        '--json',
        '--api-url',
        'https://flagsmith.example.com',
        '--organisation',
        '12345',
      ],
      expect.objectContaining({
        env: expect.objectContaining({ DO_NOT_TRACK: '1' }),
      }),
    )
  })

  it('leaves the CLI to resolve the context without inputs', async () => {
    getExecOutput.mockResolvedValue({
      exitCode: 0,
      stdout: context(7, 'config'),
      stderr: '',
    })

    await expect(
      resolveContext({ apiUrl: '', organisation: '' }),
    ).resolves.toEqual({
      apiUrl: 'https://api.flagsmith.com',
      organisation: { value: 7, source: 'config' },
    })
    expect(getExecOutput.mock.calls[0]?.[1]).toEqual(['config', '--json'])
  })

  it('reports the CLI error when it fails', async () => {
    getExecOutput.mockResolvedValue({
      exitCode: 1,
      stdout: '',
      stderr: 'Error: parsing /repo/flagsmith.json: invalid character\n',
    })

    await expect(
      resolveContext({ apiUrl: '', organisation: '' }),
    ).rejects.toThrow(
      'Could not resolve the Flagsmith context with `flagsmith config`: Error: parsing /repo/flagsmith.json: invalid character',
    )
  })
})

describe('isCheckedOut', () => {
  it('is true for a workspace with a repository', () => {
    const workspace = mkdtempSync(path.join(tmpdir(), 'setup-cli-'))
    mkdirSync(path.join(workspace, '.git'))

    expect(isCheckedOut(workspace)).toBe(true)
  })

  it('is false for an empty workspace, or none', () => {
    expect(isCheckedOut(mkdtempSync(path.join(tmpdir(), 'setup-cli-')))).toBe(
      false,
    )
    expect(isCheckedOut(undefined)).toBe(false)
  })
})
