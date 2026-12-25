import { getCurrentScope, onScopeDispose, ref, shallowRef } from 'vue'
import { ApiError } from '../../services/http'
import {
  fetchSearchOverview,
  fetchSearchResult,
  fetchSuggestions,
  type SearchFetcher,
  type SearchOverviewCounts,
  type SearchPage,
  type SearchResultRequest,
  type SearchResultType,
  type SearchTopicItem,
  type SearchUser
} from '../../features/discovery/api/search'
import type { ContentSummary } from '../../features/content/model/summary'

export interface UseSearchSuggestionsOptions {
  apiBase?: string
  fetcher?: SearchFetcher
  debounceMs?: number
  minLength?: number
  fetchSuggestionsImpl?: typeof fetchSuggestions
}

/** Invalidate immediately on input changes, including while the next debounce is still waiting. */
export function useSearchSuggestions(options: UseSearchSuggestionsOptions = {}) {
  const suggestions = ref<string[]>([])
  const pending = ref(false)
  const error = shallowRef<unknown>(null)
  const impl = options.fetchSuggestionsImpl ?? fetchSuggestions
  let timer: ReturnType<typeof setTimeout> | undefined
  let controller: AbortController | undefined
  let sequence = 0
  let disposed = false

  function reset() {
    clearTimeout(timer)
    timer = undefined
    controller?.abort()
    controller = undefined
    sequence += 1
    suggestions.value = []
    pending.value = false
    error.value = null
  }

  function run(keyword: string) {
    reset()
    const value = keyword.trim()
    if (disposed || value.length < (options.minLength ?? 1)) return
    const expected = sequence
    timer = setTimeout(async () => {
      if (disposed || expected !== sequence) return
      timer = undefined
      const request = new AbortController()
      controller = request
      pending.value = true
      try {
        const items = await impl(value, { apiBase: options.apiBase, fetcher: options.fetcher, signal: request.signal })
        if (!disposed && expected === sequence) suggestions.value = items
      } catch (failure) {
        if (failure instanceof ApiError) failure.silent = true
        if (!disposed && expected === sequence) error.value = failure
      } finally {
        if (expected === sequence) {
          pending.value = false
          controller = undefined
        }
      }
    }, options.debounceMs ?? 250)
  }

  if (getCurrentScope()) onScopeDispose(() => { disposed = true; reset() })
  return { suggestions, pending, error, run, reset }
}

export interface UseSearchResultsOptions {
  apiBase?: string
  fetcher?: SearchFetcher
  fetchResultImpl?: typeof fetchSearchResult
  fetchOverviewImpl?: typeof fetchSearchOverview
}

/** One active view owns mixed articles and category results, including loading/error state. */
export function useSearchResults(options: UseSearchResultsOptions = {}) {
  const contentPage = ref<SearchPage<ContentSummary> | null>(null)
  const topicPage = ref<SearchPage<SearchTopicItem> | null>(null)
  const userPage = ref<SearchPage<SearchUser> | null>(null)
  const overview = ref<SearchOverviewCounts | null>(null)
  const pending = ref(false)
  const loaded = ref(false)
  const error = shallowRef<unknown>(null)
  const resultImpl = options.fetchResultImpl ?? fetchSearchResult
  const overviewImpl = options.fetchOverviewImpl ?? fetchSearchOverview
  let sequence = 0
  let overviewSequence = 0
  let controller: AbortController | undefined
  let overviewController: AbortController | undefined
  let disposed = false

  function reset() {
    sequence += 1
    overviewSequence += 1
    controller?.abort()
    overviewController?.abort()
    controller = undefined
    overviewController = undefined
    contentPage.value = null
    topicPage.value = null
    userPage.value = null
    overview.value = null
    pending.value = false
    loaded.value = false
    error.value = null
  }

  async function load<T>(read: (signal: AbortSignal) => Promise<T>, commit: (result: T) => void) {
    reset()
    if (disposed) return
    const expected = sequence
    const request = new AbortController()
    controller = request
    pending.value = true
    try {
      const result = await read(request.signal)
      if (disposed || expected !== sequence) return
      commit(result)
      loaded.value = true
    } catch (failure) {
      if (failure instanceof ApiError) failure.silent = true
      if (!disposed && expected === sequence) error.value = failure
    } finally {
      if (expected === sequence) {
        pending.value = false
        controller = undefined
      }
    }
  }

  function loadByType(request: SearchResultRequest) {
    if (request.type === 'USER') {
      return load(signal => resultImpl<SearchUser>(request, { apiBase: options.apiBase, fetcher: options.fetcher, signal }),
        result => { userPage.value = result })
    }
    if (request.type === 'TOPIC') {
      return load(signal => resultImpl<SearchTopicItem>(request, { apiBase: options.apiBase, fetcher: options.fetcher, signal }),
        result => { topicPage.value = result })
    }
    return load(signal => resultImpl<ContentSummary>(request, { apiBase: options.apiBase, fetcher: options.fetcher, signal }),
      result => { contentPage.value = result })
  }

  async function loadOverview(keyword: string) {
    overviewSequence += 1
    overviewController?.abort()
    overviewController = undefined
    const trimmed = keyword.trim()
    if (disposed || !trimmed) {
      overview.value = null
      return
    }
    const expected = overviewSequence
    const req = new AbortController()
    overviewController = req
    try {
      const counts = await overviewImpl(trimmed, { apiBase: options.apiBase, fetcher: options.fetcher, signal: req.signal })
      if (!disposed && expected === overviewSequence) overview.value = counts
    } catch {
      // Overview badge enrichment is non-blocking; main search stream owns error reporting.
    } finally {
      if (expected === overviewSequence) overviewController = undefined
    }
  }

  if (getCurrentScope()) onScopeDispose(() => { disposed = true; reset() })
  return { contentPage, topicPage, userPage, overview, pending, loaded, error, loadByType, loadOverview, reset }
}

export type SearchTabKey = 'all' | 'video' | 'music' | 'literature' | 'gallery' | 'game' | 'topic' | 'user'

export const SEARCH_TAB_TYPE_MAP: Record<SearchTabKey, SearchResultType> = {
  all: 'ALL', video: 'VIDEO', music: 'MUSIC', literature: 'LITERATURE', gallery: 'GALLERY',
  game: 'GAME', topic: 'TOPIC', user: 'USER'
}
