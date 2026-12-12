/** Cross-tab invalidation hints contain no identities or credentials. The server remains authoritative. */
export const SESSION_CHANGE_STORAGE_KEY = 'euframe:session:changed'
const LOCAL_SESSION_PUBLISHED = 'euframe:session:published'

export function publishSessionChange(): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(SESSION_CHANGE_STORAGE_KEY, `${Date.now()}:${crypto.randomUUID()}`)
    // The originating tab already invalidated its session. A later focus is only a probe.
    window.dispatchEvent(new Event(LOCAL_SESSION_PUBLISHED))
  } catch { /* Focus/visibility revalidation covers disabled storage. */ }
}

function sessionChangeHint(): string | null {
  try { return window.localStorage.getItem(SESSION_CHANGE_STORAGE_KEY) } catch { return null }
}

export function observeSessionChanges(refresh: (externalChange: boolean) => Promise<unknown>): () => void {
  let running = false
  let dirty = false
  let externalChange = false
  let closed = false
  let lastHint = sessionChangeHint()
  async function synchronize(changed = false) {
    if (closed) return
    dirty = true
    externalChange ||= changed
    if (running) return
    running = true
    try {
      while (dirty && !closed) {
        dirty = false
        const invalidate = externalChange
        externalChange = false
        await refresh(invalidate)
      }
    } catch { /* A network failure does not establish logout. */ }
    finally { running = false }
  }
  const onStorage = (event: StorageEvent) => {
    if (event.key !== SESSION_CHANGE_STORAGE_KEY) return
    lastHint = sessionChangeHint()
    void synchronize(true)
  }
  const onFocus = () => {
    // A frozen tab can miss the storage event; compare the opaque marker on return.
    const hint = sessionChangeHint()
    const changed = hint !== lastHint
    lastHint = hint
    void synchronize(changed)
  }
  const onVisibility = () => { if (document.visibilityState === 'visible') onFocus() }
  const onPublished = () => { lastHint = sessionChangeHint() }
  window.addEventListener(LOCAL_SESSION_PUBLISHED, onPublished)
  window.addEventListener('storage', onStorage)
  window.addEventListener('focus', onFocus)
  document.addEventListener('visibilitychange', onVisibility)
  return () => {
    closed = true
    window.removeEventListener(LOCAL_SESSION_PUBLISHED, onPublished)
    window.removeEventListener('storage', onStorage)
    window.removeEventListener('focus', onFocus)
    document.removeEventListener('visibilitychange', onVisibility)
  }
}
