const localQueues = new WeakMap<object, Promise<unknown>>()

/** Serialize cookie-changing requests across tabs, with local serialization for older browsers. */
export async function withSessionMutationLock<T>(operation: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return navigator.locks.request('euframe-session-mutation', operation)
  }
  if (typeof navigator === 'undefined') return operation()
  const previous = localQueues.get(navigator) ?? Promise.resolve()
  const current = previous.catch(() => undefined).then(operation)
  localQueues.set(navigator, current)
  try { return await current } finally {
    if (localQueues.get(navigator) === current) localQueues.delete(navigator)
  }
}

/** Never race rotating refresh cookies across tabs on a browser without cross-tab exclusion. */
export async function withAutomaticRefreshLock<T>(operation: () => Promise<T>): Promise<T> {
  if (typeof navigator === 'undefined' || !navigator.locks) {
    throw new DOMException('Automatic session recovery requires Web Locks. Please sign in again.', 'NotSupportedError')
  }
  return withSessionMutationLock(operation)
}
