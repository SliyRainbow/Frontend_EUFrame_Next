import { ref, shallowRef, watch, type Ref } from 'vue'
import { useNuxtApp, useRuntimeConfig } from '#imports'
import { getMediaAssetAccess } from '../../features/content/api/content-media-assets'
import type { MediaAssetAccess } from '../../features/content/model/media-asset'
import type { Fetcher } from '../../services/http'
import { useAuthSession } from '../auth/useAuthSession'

interface CachedMediaAssetAccess extends MediaAssetAccess { expiresAtMs: number }
interface AccessRuntime {
  sessionKey: string
  version: number
  cache: Map<string, CachedMediaAssetAccess>
  requests: Map<string, Promise<MediaAssetAccess>>
}
// Nuxt instances are stable request identities; useState refs are wrappers, not identity keys.
const runtimes = new WeakMap<object, AccessRuntime>()
const CACHE_LIMIT = 128

export interface UseMediaAssetAccessOptions {
  apiBase?: string
  fetcher?: Fetcher
  now?: () => number
  expirySkewMs?: number
}
export interface UseMediaAssetAccessHandle {
  url: Readonly<Ref<string | null>>
  expiresAt: Readonly<Ref<string | null>>
  pending: Readonly<Ref<boolean>>
  error: Readonly<Ref<Error | null>>
  resolve: (assetId: string, force?: boolean) => Promise<string>
  peek: (assetId: string) => string | null
  clear: () => void
}
function resetRuntime(runtime: AccessRuntime, sessionKey = runtime.sessionKey): void {
  runtime.sessionKey = sessionKey
  runtime.version += 1
  runtime.cache.clear()
  runtime.requests.clear()
}
/** Clear only the current Nuxt application's capabilities and invalidate unfinished requests. */
export function clearMediaAssetAccessCache(): void {
  const runtime = runtimes.get(useNuxtApp())
  if (runtime) resetRuntime(runtime)
}

export function useMediaAssetAccess(options: UseMediaAssetAccessOptions = {}): UseMediaAssetAccessHandle {
  const app = useNuxtApp()
  const config = useRuntimeConfig()
  const { sessionKey } = useAuthSession()
  const apiBase = options.apiBase ?? config.public.apiBase as string | undefined
  const now = options.now ?? Date.now
  const expirySkewMs = Math.max(0, options.expirySkewMs ?? 5_000)
  let runtime = runtimes.get(app)
  if (!runtime) {
    runtime = { sessionKey: sessionKey.value, version: 0, cache: new Map(), requests: new Map() }
    runtimes.set(app, runtime)
  }
  const accessRuntime = runtime
  const url = ref<string | null>(null)
  const expiresAt = ref<string | null>(null)
  const pending = ref(false)
  const error = shallowRef<Error | null>(null)
  let generation = 0

  function synchronizeSession() {
    if (accessRuntime.sessionKey !== sessionKey.value) resetRuntime(accessRuntime, sessionKey.value)
  }
  synchronizeSession()
  watch(sessionKey, () => { synchronizeSession(); clear() }, { flush: 'sync' })

  function keyFor(assetId: string) { return `${apiBase ?? ''}\n${assetId}` }
  function cached(assetId: string): CachedMediaAssetAccess | null {
    synchronizeSession()
    const key = keyFor(assetId)
    const value = accessRuntime.cache.get(key)
    if (!value) return null
    if (value.expiresAtMs - expirySkewMs <= now()) {
      accessRuntime.cache.delete(key)
      return null
    }
    return value
  }
  function peek(assetId: string): string | null { return cached(assetId)?.url ?? null }

  async function resolve(assetId: string, force = false): Promise<string> {
    if (!assetId) throw new Error('Media asset ID is required')
    synchronizeSession()
    const expectedSession = sessionKey.value
    const expectedVersion = accessRuntime.version
    const requestGeneration = ++generation
    const key = keyFor(assetId)
    if (force) accessRuntime.cache.delete(key)
    const existing = cached(assetId)
    if (existing) {
      url.value = existing.url
      expiresAt.value = existing.expiresAt
      pending.value = false
      error.value = null
      return existing.url
    }
    pending.value = true
    error.value = null
    try {
      let request = accessRuntime.requests.get(key)
      if (!request) {
        request = getMediaAssetAccess(assetId, { apiBase, ...(options.fetcher ? { fetcher: options.fetcher } : {}) })
        accessRuntime.requests.set(key, request)
        void request.finally(() => {
          if (accessRuntime.requests.get(key) === request) accessRuntime.requests.delete(key)
        }).catch(() => undefined)
      }
      const access = await request
      if (sessionKey.value !== expectedSession || accessRuntime.version !== expectedVersion) {
        throw new Error('Media access session changed')
      }
      const expiresAtMs = Date.parse(access.expiresAt)
      if (Number.isFinite(expiresAtMs) && expiresAtMs > now()) {
        for (const [cachedKey, value] of accessRuntime.cache) {
          if (value.expiresAtMs <= now()) accessRuntime.cache.delete(cachedKey)
        }
        accessRuntime.cache.delete(key)
        accessRuntime.cache.set(key, { ...access, expiresAtMs })
        while (accessRuntime.cache.size > CACHE_LIMIT) {
          const oldest = accessRuntime.cache.keys().next().value
          if (oldest !== undefined) accessRuntime.cache.delete(oldest)
        }
      }
      if (requestGeneration === generation) {
        url.value = access.url
        expiresAt.value = access.expiresAt
      }
      return access.url
    } catch (reason) {
      if (requestGeneration === generation) error.value = reason instanceof Error ? reason : new Error(String(reason))
      throw reason
    } finally {
      if (requestGeneration === generation) pending.value = false
    }
  }
  function clear(): void {
    generation += 1
    url.value = null
    expiresAt.value = null
    pending.value = false
    error.value = null
  }
  return { url, expiresAt, pending, error, resolve, peek, clear }
}
