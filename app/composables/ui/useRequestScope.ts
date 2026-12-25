import { getCurrentScope, onScopeDispose, toValue, watch, type MaybeRefOrGetter } from 'vue'

export interface ScopedRequest {
  signal: AbortSignal
  /** A response may commit state only while its owner and generation remain current. */
  current(): boolean
  finish(): void
}

/** Cancels requests when their identity changes or their Vue scope is disposed. */
export function useRequestScope(identity: MaybeRefOrGetter<string>) {
  const controllers = new Set<AbortController>()
  let generation = 0
  let disposed = false

  function invalidate() {
    generation += 1
    for (const controller of controllers) controller.abort()
    controllers.clear()
  }

  function begin(replace = false): ScopedRequest {
    if (replace) invalidate()
    const expectedIdentity = toValue(identity)
    const expectedGeneration = generation
    const controller = new AbortController()
    if (disposed) controller.abort()
    else controllers.add(controller)
    return {
      signal: controller.signal,
      current: () => !disposed && !controller.signal.aborted
        && generation === expectedGeneration && toValue(identity) === expectedIdentity,
      finish: () => { controllers.delete(controller) }
    }
  }

  watch(() => toValue(identity), invalidate, { flush: 'sync' })
  if (getCurrentScope()) onScopeDispose(() => { disposed = true; invalidate() })
  return { begin, invalidate }
}
