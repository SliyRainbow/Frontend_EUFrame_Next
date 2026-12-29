import { getCurrentScope, onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue'
import type { VideoDanmakuDTO } from '../../features/content/model/videoDetail'
import { fetchVideoEpisodeDanmakuPage, type VideoEpisodeDanmakuFetchOptions } from '../../features/content/api/videoEpisodeDanmaku'

const DEFAULT_PAGE_LIMIT = 100

export interface UseVideoDanmakuListOptions {
  baseURL?: string
  limit?: number
  fetcher?: VideoEpisodeDanmakuFetchOptions['fetcher']
}

/**
 * Lazy cursor-paginated danmaku list loader for the collapsible sidebar panel.
 * Avoids fetching until expanded and aborts stale requests on episode switch.
 */
export function useVideoDanmakuList(episodeId: Ref<string>, options: UseVideoDanmakuListOptions = {}) {
  const expanded = ref(false)
  const items = shallowRef<VideoDanmakuDTO[]>([])
  const nextCursor = ref<string | null>(null)
  const hasMore = ref(false)
  const loading = ref(false)
  const loadingMore = ref(false)
  const error = ref<unknown>(null)
  const loadMoreError = ref<unknown>(null)

  let loadedEpisodeId = ''
  let generation = 0
  let controller: AbortController | null = null

  function abortInFlight() {
    generation++
    controller?.abort()
    controller = null
  }

  function resetState() {
    abortInFlight()
    items.value = []
    nextCursor.value = null
    hasMore.value = false
    loading.value = false
    loadingMore.value = false
    error.value = null
    loadMoreError.value = null
    loadedEpisodeId = ''
  }

  async function loadInitial() {
    const targetId = episodeId.value
    if (!targetId) return
    abortInFlight()
    const currentGen = generation
    controller = new AbortController()
    loading.value = true
    error.value = null
    loadMoreError.value = null

    try {
      const page = await fetchVideoEpisodeDanmakuPage(targetId, {
        baseURL: options.baseURL,
        limit: options.limit ?? DEFAULT_PAGE_LIMIT,
        signal: controller.signal,
        fetcher: options.fetcher
      })
      if (currentGen !== generation) return
      items.value = page.items
      nextCursor.value = page.nextCursor
      hasMore.value = page.hasMore && Boolean(page.nextCursor)
      loadedEpisodeId = targetId
    } catch (err) {
      if (currentGen !== generation) return
      error.value = err
    } finally {
      if (currentGen === generation) {
        loading.value = false
      }
    }
  }

  async function loadMore() {
    const targetId = episodeId.value
    if (!targetId || loading.value || loadingMore.value || !hasMore.value || !nextCursor.value) return
    const currentGen = generation
    const localController = new AbortController()
    controller = localController
    loadingMore.value = true
    loadMoreError.value = null

    try {
      const page = await fetchVideoEpisodeDanmakuPage(targetId, {
        baseURL: options.baseURL,
        limit: options.limit ?? DEFAULT_PAGE_LIMIT,
        cursor: nextCursor.value,
        signal: localController.signal,
        fetcher: options.fetcher
      })
      if (currentGen !== generation) return
      items.value = [...items.value, ...page.items]
      nextCursor.value = page.nextCursor
      hasMore.value = page.hasMore && Boolean(page.nextCursor)
    } catch (err) {
      if (currentGen !== generation) return
      // Keep already-loaded items on pagination failure (per AGENTS.md).
      loadMoreError.value = err
    } finally {
      if (currentGen === generation) {
        loadingMore.value = false
      }
    }
  }

  function toggleExpanded() {
    expanded.value = !expanded.value
    if (expanded.value && episodeId.value && loadedEpisodeId !== episodeId.value && !loading.value) {
      void loadInitial()
    }
  }

  function retry() {
    if (items.value.length > 0 && loadMoreError.value) {
      void loadMore()
    } else {
      void loadInitial()
    }
  }

  watch(episodeId, (nextId, prevId) => {
    if (nextId === prevId) return
    resetState()
    if (expanded.value && nextId) {
      void loadInitial()
    }
  })

  if (getCurrentScope()) {
    onScopeDispose(() => {
      abortInFlight()
    })
  }

  return {
    expanded,
    items,
    hasMore,
    loading,
    loadingMore,
    error,
    loadMoreError,
    toggleExpanded,
    loadInitial,
    loadMore,
    retry
  }
}
