import {
  computed,
  ref,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
  type Ref
} from 'vue'
import { useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import { listMediaAssets } from '../../features/media/api/assets'
import type {
  MediaAssetCatalogPage,
  MediaAssetKind,
  MediaAssetSummary
} from '../../features/media/model/asset'
import type { Fetcher } from '../../services/http'

export interface MediaAssetCatalogLoaderQuery {
  kind?: MediaAssetKind
  kinds?: readonly MediaAssetKind[]
  keyword?: string
  scope?: string
  cursor?: string
  size: number
}

export interface MediaAssetCatalogLoaderContext {
  apiBase?: string
  signal: AbortSignal
  fetcher?: Fetcher
}

export type MediaAssetCatalogLoader = (
  query: MediaAssetCatalogLoaderQuery,
  context: MediaAssetCatalogLoaderContext
) => Promise<MediaAssetCatalogPage>

export interface UseMediaAssetCatalogOptions {
  kind?: MaybeRefOrGetter<MediaAssetKind | undefined>
  kinds?: MaybeRefOrGetter<readonly MediaAssetKind[] | undefined>
  keyword?: MaybeRefOrGetter<string | undefined>
  scope?: MaybeRefOrGetter<string | undefined>
  loader?: MediaAssetCatalogLoader
  size?: number
  apiBase?: string
  fetcher?: Fetcher
}

export interface UseMediaAssetCatalogHandle {
  items: Readonly<Ref<MediaAssetSummary[]>>
  nextCursor: Readonly<Ref<string | undefined>>
  pending: Readonly<Ref<boolean>>
  error: Readonly<Ref<Error | null>>
  initialized: Readonly<Ref<boolean>>
  hasMore: Readonly<Ref<boolean>>
  loadMore: () => Promise<void>
  reload: () => Promise<void>
  reset: () => void
}

export function useMediaAssetCatalog(options: UseMediaAssetCatalogOptions): UseMediaAssetCatalogHandle {
  const config = useRuntimeConfig()
  const items = shallowRef<MediaAssetSummary[]>([])
  const nextCursor = ref<string>()
  const pending = ref(false)
  const error = shallowRef<Error | null>(null)
  const initialized = ref(false)
  const { sessionKey } = useAuthSession()
  const resolvedKind = computed(() => toValue(options.kind))
  const resolvedKinds = computed(() => {
    const multi = toValue(options.kinds)
    if (multi?.length) return [...multi]
    return resolvedKind.value ? [resolvedKind.value] : undefined
  })
  const resolvedKeyword = computed(() => toValue(options.keyword)?.trim() || '')
  const resolvedScope = computed(() => toValue(options.scope) || '')
  const identity = computed(() => JSON.stringify([
    sessionKey.value,
    resolvedKind.value ?? null,
    resolvedKinds.value ?? null,
    resolvedKeyword.value,
    resolvedScope.value
  ]))
  const requests = useRequestScope(identity)

  function reset(): void {
    requests.invalidate()
    items.value = []
    nextCursor.value = undefined
    pending.value = false
    error.value = null
    initialized.value = false
  }

  async function loadMore(): Promise<void> {
    if (pending.value || (initialized.value && !nextCursor.value)) return
    const request = requests.begin()
    pending.value = true
    error.value = null
    try {
      const apiBase = options.apiBase ?? config.public.apiBase as string | undefined
      const pageSize = options.size ?? 30
      const cursor = initialized.value ? nextCursor.value : ''
      const page = options.loader
        ? await options.loader({
            kind: resolvedKind.value,
            kinds: resolvedKinds.value,
            keyword: resolvedKeyword.value || undefined,
            scope: resolvedScope.value || undefined,
            cursor: cursor || undefined,
            size: pageSize
          }, {
            apiBase,
            signal: request.signal,
            ...(options.fetcher ? { fetcher: options.fetcher } : {})
          })
        : await listMediaAssets({
            kind: resolvedKind.value,
            status: 'READY',
            ...(resolvedKeyword.value ? { keyword: resolvedKeyword.value } : {}),
            cursor,
            size: pageSize
          }, {
            apiBase,
            signal: request.signal,
            ...(options.fetcher ? { fetcher: options.fetcher } : {})
          })
      if (!request.current()) return

      const byId = new Map(items.value.map(asset => [asset.id, asset]))
      page.items.forEach(asset => byId.set(asset.id, asset))
      items.value = [...byId.values()]
      nextCursor.value = page.nextCursor
      initialized.value = true
    } catch (reason) {
      if (!request.current()) return
      error.value = reason instanceof Error ? reason : new Error(String(reason))
    } finally {
      if (request.current()) pending.value = false
      request.finish()
    }
  }

  async function reload(): Promise<void> {
    reset()
    await loadMore()
  }

  watch(identity, reset, { flush: 'sync' })

  return {
    items,
    nextCursor,
    pending,
    error,
    initialized,
    hasMore: computed(() => !initialized.value || Boolean(nextCursor.value)),
    loadMore,
    reload,
    reset
  }
}
