/** Cross-tab invalidation hints contain no identities or credentials. The server remains authoritative. */
export const SESSION_CHANGE_STORAGE_KEY = 'euframe:session:changed'

export function publishSessionChange(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(SESSION_CHANGE_STORAGE_KEY, `${Date.now()}:${crypto.randomUUID()}`)
  } catch { /* Focus/visibility revalidation covers disabled storage. */ }
}

export function observeSessionChanges(refresh: () => Promise<unknown>): () => void {
  let running = false
  let dirty = false
  let closed = false
  async function synchronize() {
    if (closed) return
    dirty = true
    if (running) return
    running = true
    try {
      while (dirty && !closed) {
        dirty = false
        await refresh()
      }
    } catch { /* A network failure does not establish logout. */ }
    finally { running = false }
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key === SESSION_CHANGE_STORAGE_KEY) void synchronize()
  }
  const onFocus = () => { void synchronize() }
  const onVisibility = () => { if (document.visibilityState === 'visible') void synchronize() }
  window.addEventListener('storage', onStorage)
  window.addEventListener('focus', onFocus)
  document.addEventListener('visibilitychange', onVisibility)
  return () => {
    closed = true
    window.removeEventListener('storage', onStorage)
    window.removeEventListener('focus', onFocus)
    document.removeEventListener('visibilitychange', onVisibility)
  }
}
