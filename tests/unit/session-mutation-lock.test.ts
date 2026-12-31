import { afterEach, describe, expect, it, vi } from 'vitest'
import { withAutomaticRefreshLock, withSessionMutationLock } from '../../app/services/auth/sessionMutationLock'

afterEach(() => vi.unstubAllGlobals())

describe('cookie mutation exclusion', () => {
  it('does not rotate cookies when the browser cannot serialize across tabs', async () => {
    vi.stubGlobal('navigator', {})
    const operation = vi.fn()
    await expect(withAutomaticRefreshLock(operation)).rejects.toMatchObject({ name: 'NotSupportedError' })
    expect(operation).not.toHaveBeenCalled()
  })

  it('serializes manual operations locally and releases the queue after failure', async () => {
    vi.stubGlobal('navigator', {})
    let release: (() => void) | undefined
    const first = withSessionMutationLock(() => new Promise<void>((resolve) => { release = resolve }))
    const operation = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce('signed-in')
    const second = withSessionMutationLock(operation)
    const rejected = expect(second).rejects.toThrow('offline')
    const third = withSessionMutationLock(operation)
    await vi.waitFor(() => expect(release).toBeDefined())
    expect(operation).not.toHaveBeenCalled()
    release?.()
    await first
    await rejected
    expect(await third).toBe('signed-in')
  })
})
