import { describe, expect, it, vi } from 'vitest'
import { observeSessionChanges, publishSessionChange, SESSION_CHANGE_STORAGE_KEY } from '../../app/services/auth/sessionEvents'

describe('cross-tab session invalidation', () => {
  it('does not treat this tab own completed login as another external change on focus', async () => {
    const refresh = vi.fn().mockResolvedValue(null)
    const close = observeSessionChanges(refresh)
    publishSessionChange()
    window.dispatchEvent(new Event('focus'))
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledWith(false))
    close()
  })

  it('distinguishes ordinary focus from an external login, including a missed storage event', async () => {
    localStorage.removeItem(SESSION_CHANGE_STORAGE_KEY)
    const refresh = vi.fn().mockResolvedValue(null)
    const close = observeSessionChanges(refresh)
    window.dispatchEvent(new Event('focus'))
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledWith(false))

    localStorage.setItem(SESSION_CHANGE_STORAGE_KEY, 'new-login')
    window.dispatchEvent(new Event('focus'))
    await vi.waitFor(() => expect(refresh).toHaveBeenLastCalledWith(true))
    window.dispatchEvent(new Event('focus'))
    await vi.waitFor(() => expect(refresh).toHaveBeenLastCalledWith(false))
    close()
  })

  it('never drops an external change queued during an ordinary check', async () => {
    let release!: () => void
    const refresh = vi.fn().mockImplementationOnce(() => new Promise<void>((resolve) => { release = resolve })).mockResolvedValue(null)
    const close = observeSessionChanges(refresh)
    window.dispatchEvent(new Event('focus'))
    window.dispatchEvent(new StorageEvent('storage', { key: SESSION_CHANGE_STORAGE_KEY, newValue: 'new-session' }))
    window.dispatchEvent(new Event('focus'))
    release()
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(2))
    expect(refresh).toHaveBeenLastCalledWith(true)
    close()
  })

  it('coalesces concurrent hints, catches a change during a read and detaches on dispose', async () => {
    let release: (() => void) | undefined
    const refresh = vi.fn().mockImplementationOnce(() => new Promise<void>((resolve) => { release = resolve })).mockResolvedValue(null)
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
