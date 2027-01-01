/**
 * Detects cancellation / abort rejections across `DOMException`, plain `Error`,
 * plain object reasons, and wrapped errors carrying a direct `AbortError` `cause`.
 *
 * Narrows matched values to `object` so callers such as `WeakSet<object>` registries
 * can store the reason without type casts.
 */
export function isAbortError(error: unknown): error is object {
  if (error === null || typeof error !== 'object') return false
  if ('name' in error && error.name === 'AbortError') return true
  if ('cause' in error && error.cause !== null && typeof error.cause === 'object') {
    return 'name' in error.cause && error.cause.name === 'AbortError'
  }
  return false
}
