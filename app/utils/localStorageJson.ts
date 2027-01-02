/**
 * SSR-safe helpers for reading, writing, and removing JSON payloads in `window.localStorage`.
 * Swallows storage and parse errors so callers gracefully fall back to in-memory state.
 */
export function readLocalJson(key: string): unknown {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function writeLocalJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Fallback to in-memory session state if storage is unavailable.
  }
}

export function removeLocalJson(key: string): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(key)
  } catch {
    // Fallback to in-memory session state if storage is unavailable.
  }
}
