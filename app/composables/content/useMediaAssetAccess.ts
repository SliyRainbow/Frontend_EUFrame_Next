import { ref, shallowRef, type Ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import { getMediaAssetAccess } from '../../features/content/api/content-media-assets'
import type { MediaAssetAccess } from '../../features/content/model/media-asset'
import type { Fetcher } from '../../services/http'

interface CachedMediaAssetAccess extends MediaAssetAccess {
  expiresAtMs: number
}

const accessCache = new Map<string, CachedMediaAssetAccess>()
const accessRequests = new Map<string, Promise<MediaAssetAccess>>()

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

function cacheKey(apiBase: string | undefined, assetId: string): string {
  return `${apiBase ?? ''}\n${assetId}`
}

export function clearMediaAssetAccessCache(): void {
  accessCache.clear()
  accessRequests.clear()
}

export function useMediaAssetAccess(options: UseMediaAssetAccessOptions = {}): UseMediaAssetAccessHandle {
  const config = useRuntimeConfig()
  const apiBase = options.apiBase ?? config.public.apiBase as string | undefined
  const now = options.now ?? Date.now
  const expirySkewMs = Math.max(0, options.expirySkewMs ?? 5_000)
  const url = ref<string | null>(null)
  const expiresAt = ref<string | null>(null)
  const pending = ref(false)
  const error = shallowRef<Error | null>(null)
  let generation = 0

  function cached(assetId: string): CachedMediaAssetAccess | null {
    const key = cacheKey(apiBase, assetId)
    const value = accessCache.get(key)
    if (!value) return null
    if (value.expiresAtMs - expirySkewMs <= now()) {
      accessCache.delete(key)
      return null
    }
    return value
  }

  function peek(assetId: string): string | null {
    return cached(assetId)?.url ?? null
  }

  async function resolve(assetId: string, force = false): Promise<string> {
    if (!assetId) throw new Error('Media asset ID is required')
    const requestGeneration = ++generation
    const key = cacheKey(apiBase, assetId)
    if (force) accessCache.delete(key)
    const existing = cached(assetId)
    if (existing) {
      url.value = existing.url
      expiresAt.value = existing.expiresAt
      error.value = null
      return existing.url
    }

    pending.value = true
    error.value = null
    try {
      let request = accessRequests.get(key)
      if (!request) {
        request = getMediaAssetAccess(assetId, {
          apiBase,
          ...(options.fetcher ? { fetcher: options.fetcher } : {})
        })
        accessRequests.set(key, request)
        void request.finally(() => {
          if (accessRequests.get(key) === request) accessRequests.delete(key)
        }).catch(() => undefined)
      }
      const access = await request
      const expiresAtMs = Date.parse(access.expiresAt)
      if (Number.isFinite(expiresAtMs) && expiresAtMs > now()) {
        accessCache.set(key, { ...access, expiresAtMs })
      }
      if (requestGeneration === generation) {
        url.value = access.url
        expiresAt.value = access.expiresAt
      }
      return access.url
    } catch (reason) {
      if (requestGeneration === generation) {
        error.value = reason instanceof Error ? reason : new Error(String(reason))
      }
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
