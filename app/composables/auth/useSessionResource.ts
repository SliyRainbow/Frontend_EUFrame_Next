import { watch } from 'vue'
import { useNuxtApp, useState } from '#imports'
import { ApiError } from '../../services/http'
import { useAuthSession } from './useAuthSession'

interface ResourceLoad { controller: AbortController, promise: Promise<void> }
// Promises never enter the SSR payload. Each SSR request has its own Nuxt app.
const activeLoads = new WeakMap<object, Map<string, ResourceLoad>>()

/** Shared private data, deduplicated within one app and invalidated on account/session changes. */
export function useSessionResource<T>(key: string, initial: () => T, loader: (signal: AbortSignal) => Promise<T>) {
  const app = useNuxtApp()
  const { sessionKey } = useAuthSession()
  const owner = useState(`${key}-owner`, () => sessionKey.value)
  const value = useState<T>(key, initial)
  const loaded = useState(`${key}-loaded`, () => false)
  const pending = useState(`${key}-pending`, () => false)
  const generation = useState(`${key}-generation`, () => 0)
  let requests = activeLoads.get(app)
  if (!requests) {
    requests = new Map()
    activeLoads.set(app, requests)
  }
  const loads = requests

  function cancelRead() {
    loads.get(key)?.controller.abort()
    loads.delete(key)
    pending.value = false
  }

  function reset() {
    cancelRead()
    owner.value = sessionKey.value
    generation.value += 1
    value.value = initial()
    loaded.value = false
  }

  function synchronizeOwner() {
    if (owner.value !== sessionKey.value) reset()
  }
  synchronizeOwner()
  watch(sessionKey, synchronizeOwner, { flush: 'sync' })

  async function refresh(): Promise<void> {
    synchronizeOwner()
    const existing = loads.get(key)
    if (existing) return existing.promise
    const expected = sessionKey.value
    const request: ResourceLoad = { controller: new AbortController(), promise: Promise.resolve() }
    const current = () => sessionKey.value === expected && !request.controller.signal.aborted && loads.get(key) === request
    loads.set(key, request)
    pending.value = true
    request.promise = (async () => {
      try {
        const result = await loader(request.controller.signal)
        if (current()) { value.value = result; loaded.value = true }
      } catch (error) {
        if (error instanceof ApiError) error.silent = true
        // Transient failures retain the current account's previous value; callers may retry.
        if (current()) loaded.value = false
      } finally {
        if (loads.get(key) === request) { loads.delete(key); pending.value = false }
      }
    })()
    return request.promise
  }

  async function ensureLoaded() {
    synchronizeOwner()
    if (!loaded.value) await refresh()
  }

  /** A successful write supersedes older reads. The caller must validate its write scope first. */
  function replace(result: T) {
    cancelRead()
    value.value = result
    loaded.value = true
  }

  // A consumer unmounting must not cancel a shared read still awaited by the layout or guard.
  return { value, loaded, pending, generation, refresh, ensureLoaded, replace, reset }
}
