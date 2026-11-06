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
import { listMediaAssets } from '../../features/content/api/content-media-assets'
import type { MediaAssetKind, MediaAssetSummary } from '../../features/content/model/media-asset'
import type { Fetcher } from '../../services/http'

export interface UseMediaAssetCatalogOptions {
  kind: MaybeRefOrGetter<MediaAssetKind>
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
  const identity = computed(() => JSON.stringify([sessionKey.value, toValue(options.kind)]))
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
      const page = await listMediaAssets({
        kind: toValue(options.kind),
        status: 'READY',
        cursor: initialized.value ? nextCursor.value : '',
        size: options.size ?? 30
      }, {
        apiBase: options.apiBase ?? config.public.apiBase as string | undefined,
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
