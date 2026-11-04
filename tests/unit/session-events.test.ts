import { describe, expect, it, vi } from 'vitest'
import { observeSessionChanges, publishSessionChange, SESSION_CHANGE_STORAGE_KEY } from '../../app/services/auth/session-events'

describe('cross-tab session invalidation', () => {
  it('coalesces concurrent hints, catches a change during a read and detaches on dispose', async () => {
    let release: (() => void) | undefined
    const refresh = vi.fn().mockImplementationOnce(() => new Promise<void>(resolve => { release = resolve })).mockResolvedValue(null)
    const close = observeSessionChanges(refresh)
    window.dispatchEvent(new StorageEvent('storage', { key: SESSION_CHANGE_STORAGE_KEY }))
    window.dispatchEvent(new Event('focus'))
    window.dispatchEvent(new StorageEvent('storage', { key: 'unrelated' }))
    expect(refresh).toHaveBeenCalledTimes(1)
    release?.()
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(2))
    close()
    window.dispatchEvent(new Event('focus'))
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('broadcasts an opaque hint without storing a user or credential', () => {
    publishSessionChange()
    expect(localStorage.getItem(SESSION_CHANGE_STORAGE_KEY)).toMatch(/^\d+:[0-9a-f-]{36}$/)
    localStorage.removeItem(SESSION_CHANGE_STORAGE_KEY)
  })
})
