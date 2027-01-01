import { beforeEach, describe, expect, it, vi } from 'vitest'

import * as core from '@actions/core'
import { exec } from '@actions/exec'

import {
  EVENTS_ENABLED_ENV,
  FLAGS_ENABLED_ENV,
  sendTelemetry,
  setUpSelf,
} from './self.js'

vi.mock('@actions/exec', () => ({ exec: vi.fn().mockResolvedValue(0) }))

vi.mock('@actions/core', () => {
  const state = new Map<string, string>()
  return {
    exportVariable: vi.fn(),
    info: vi.fn(),
    saveState: vi.fn((key: string, value: string) => state.set(key, value)),
    getState: vi.fn((key: string) => state.get(key) ?? ''),
    clearState: () => state.clear(),
  }
})

const clearState = (core as unknown as { clearState: () => void }).clearState

beforeEach(() => {
  vi.clearAllMocks()
  clearState()
})

describe('setUpSelf', () => {
  it('fetches the flags, and leaves the post step the binary', async () => {
    // When
    await setUpSelf('/bin/flagsmith', { flags: true, telemetry: true })
    await sendTelemetry()

    // Then
    expect(vi.mocked(exec).mock.calls.map((call) => call[1])).toEqual([
      ['self', 'flag', 'refresh'],
      ['self', 'telemetry', 'send'],
    ])
    expect(core.exportVariable).not.toHaveBeenCalled()
  })

  it('turns off what the inputs opt out of, for the whole job', async () => {
    // When
    await setUpSelf('/bin/flagsmith', { flags: false, telemetry: false })
    await sendTelemetry()

    // Then
    expect(exec).not.toHaveBeenCalled()
    expect(core.exportVariable).toHaveBeenCalledWith(FLAGS_ENABLED_ENV, 'false')
    expect(core.exportVariable).toHaveBeenCalledWith(
      EVENTS_ENABLED_ENV,
      'false',
    )
  })

  it('opts out of the flags alone', async () => {
    // When
    await setUpSelf('/bin/flagsmith', { flags: false, telemetry: true })
    await sendTelemetry()

    // Then
    expect(core.exportVariable).toHaveBeenCalledExactlyOnceWith(
      FLAGS_ENABLED_ENV,
      'false',
    )
    expect(vi.mocked(exec).mock.calls.map((call) => call[1])).toEqual([
      ['self', 'telemetry', 'send'],
    ])
  })

  it('turns telemetry off before the refresh, which records nothing then', async () => {
    // When
    await setUpSelf('/bin/flagsmith', { flags: true, telemetry: false })

    // Then
    expect(
      vi.mocked(core.exportVariable).mock.invocationCallOrder[0],
    ).toBeLessThan(vi.mocked(exec).mock.invocationCallOrder[0] ?? 0)
  })

  it('never fails the job', async () => {
    // Given
    vi.mocked(exec).mockRejectedValueOnce(new Error('spawn ENOENT'))

    // When
    await setUpSelf('/bin/flagsmith', { flags: true, telemetry: true })

    // Then
    expect(core.info).toHaveBeenCalledWith('spawn ENOENT')
    const options = vi.mocked(exec).mock.calls[0]?.[2]
    expect(options).toMatchObject({ ignoreReturnCode: true })
    expect(options?.silent).toBe(true) // stdout discarded
    const stderr = vi.spyOn(process.stderr, 'write').mockReturnValue(true)
    options?.listeners?.stderr?.(Buffer.from('notice'))
    expect(stderr).toHaveBeenCalledWith(Buffer.from('notice')) // to the log
    stderr.mockRestore()
  })
})

describe('sendTelemetry', () => {
  it('sends nothing when the main step left no binary', async () => {
    // When
    await sendTelemetry()

    // Then
    expect(exec).not.toHaveBeenCalled()
  })
})
