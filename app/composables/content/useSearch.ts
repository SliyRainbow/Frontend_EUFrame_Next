import { ref, shallowRef } from 'vue'
import {
  fetchSearchOverview,
  fetchSearchResult,
  fetchSuggestions,
  type SearchFetcher,
  type SearchOverview,
  type SearchPage,
  type SearchContentItem,
  type SearchResultRequest,
  type SearchResultType,
  type SearchTopicItem,
  type SearchUser
} from '../../services/search/search'

const EMPTY_OVERVIEW: SearchOverview = {
  videos: [],
  musics: [],
  literatures: [],
  galleries: [],
  topics: [],
  users: [],
  videoCount: 0,
  musicCount: 0,
  literatureCount: 0,
  galleryCount: 0,
  topicCount: 0,
  userCount: 0
}

export interface UseSearchSuggestionsOptions {
  apiBase?: string
  fetcher?: SearchFetcher
  /** 防抖延迟（毫秒），默认 250ms */
  debounceMs?: number
  /** 输入最少字符数，默认 1 */
  minLength?: number
  fetchSuggestionsImpl?: typeof fetchSuggestions
}

/**
 * 顶栏搜索框联想词状态。
 * - 每次新请求会让上一次的回调被忽略，避免乱序写入。
 * - `keyword` 为空或长度不足时立即清空建议且不发请求。
 */
export function useSearchSuggestions(options: UseSearchSuggestionsOptions = {}) {
  const suggestions = ref<string[]>([])
  const pending = ref(false)
  const error = shallowRef<unknown>(null)
  const debounceMs = options.debounceMs ?? 250
  const minLength = options.minLength ?? 1
  const impl = options.fetchSuggestionsImpl ?? fetchSuggestions

  let debounceTimer: ReturnType<typeof setTimeout> | null = null
  let requestSeq = 0

  function clearTimer() {
    if (debounceTimer) {
      clearTimeout(debounceTimer)
      debounceTimer = null
    }
  }

  function reset() {
    clearTimer()
    requestSeq += 1
    suggestions.value = []
    pending.value = false
    error.value = null
  }

  function run(keyword: string) {
    clearTimer()
    const trimmed = keyword.trim()
    if (trimmed.length < minLength) {
      requestSeq += 1
      suggestions.value = []
      pending.value = false
      error.value = null
      return
    }

    debounceTimer = setTimeout(() => {
      const seq = ++requestSeq
      pending.value = true
      error.value = null
      impl(trimmed, { apiBase: options.apiBase, fetcher: options.fetcher })
        .then((items) => {
          if (seq !== requestSeq) return
          suggestions.value = items
        })
        .catch((err) => {
          if (seq !== requestSeq) return
          error.value = err
          suggestions.value = []
        })
        .finally(() => {
          if (seq !== requestSeq) return
          pending.value = false
        })
    }, debounceMs)
  }

  return {
    suggestions,
    pending,
    error,
    run,
    reset
  }
}

export interface UseSearchResultsOptions {
  apiBase?: string
  fetcher?: SearchFetcher
  fetchOverviewImpl?: typeof fetchSearchOverview
  fetchResultImpl?: typeof fetchSearchResult
}

/**
 * 搜索结果页面状态：综合 + 垂直分页统一封装。
 * 综合 Tab 调用 overview，其它 Tab 调用 result（按 type 走垂直分页）。
 */
export function useSearchResults(options: UseSearchResultsOptions = {}) {
  const overview = ref<SearchOverview>({ ...EMPTY_OVERVIEW })
  const contentPage = ref<SearchPage<SearchContentItem> | null>(null)
  const topicPage = ref<SearchPage<SearchTopicItem> | null>(null)
  const userPage = ref<SearchPage<SearchUser> | null>(null)
  const pending = ref(false)
  const error = shallowRef<unknown>(null)

  const overviewImpl = options.fetchOverviewImpl ?? fetchSearchOverview
  const resultImpl = options.fetchResultImpl ?? fetchSearchResult

  let overviewSeq = 0
  let resultSeq = 0

  async function loadOverview(keyword: string) {
    const seq = ++overviewSeq
    pending.value = true
    error.value = null
    try {
      const data = await overviewImpl(keyword, { apiBase: options.apiBase, fetcher: options.fetcher })
      if (seq !== overviewSeq) return
      overview.value = data
    } catch (err) {
      if (seq !== overviewSeq) return
      error.value = err
      overview.value = { ...EMPTY_OVERVIEW }
    } finally {
      if (seq === overviewSeq) pending.value = false
    }
  }

  async function loadByType(request: SearchResultRequest) {
    const seq = ++resultSeq
    pending.value = true
    error.value = null
    try {
      if (request.type === 'USER') {
        const data = await resultImpl<SearchUser>(request, { apiBase: options.apiBase, fetcher: options.fetcher })
        if (seq !== resultSeq) return
        userPage.value = data
        contentPage.value = null
        topicPage.value = null
      } else if (request.type === 'TOPIC') {
        const data = await resultImpl<SearchTopicItem>(request, { apiBase: options.apiBase, fetcher: options.fetcher })
        if (seq !== resultSeq) return
        topicPage.value = data
        contentPage.value = null
        userPage.value = null
      } else {
        const data = await resultImpl<SearchContentItem>(request, { apiBase: options.apiBase, fetcher: options.fetcher })
        if (seq !== resultSeq) return
        contentPage.value = data
        topicPage.value = null
        userPage.value = null
      }
    } catch (err) {
      if (seq !== resultSeq) return
      error.value = err
      contentPage.value = null
      topicPage.value = null
      userPage.value = null
    } finally {
      if (seq === resultSeq) pending.value = false
    }
  }

  function reset() {
    overviewSeq += 1
    resultSeq += 1
    overview.value = { ...EMPTY_OVERVIEW }
    contentPage.value = null
    topicPage.value = null
    userPage.value = null
    pending.value = false
    error.value = null
  }

  return {
    overview,
    contentPage,
    topicPage,
    userPage,
    pending,
    error,
    loadOverview,
    loadByType,
    reset
  }
}

export type SearchTabKey = 'all' | 'video' | 'music' | 'literature' | 'gallery' | 'topic' | 'user'

export const SEARCH_TAB_TYPE_MAP: Record<Exclude<SearchTabKey, 'all'>, SearchResultType> = {
  video: 'VIDEO',
  music: 'MUSIC',
  literature: 'LITERATURE',
  gallery: 'GALLERY',
  topic: 'TOPIC',
  user: 'USER'
}
