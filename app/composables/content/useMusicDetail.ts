import { computed, isRef, ref, watch, type Ref } from 'vue'
import { createEmptyMusicDetail, type MusicDetailDTO } from '../../features/content/model/music-detail'
import type { FetchArticleDetailOptions, ArticleCommentView } from '../../features/content/api/article-detail'
import type { ContentRecommendationItem } from '../../types/content'
import { fetchContentArticle } from '../../features/content/api/content-article'
import { fetchArticleComments } from '../../features/content/api/article-actions'
import { mapContentArticleToMusicDetail } from '../../features/content/presentation/content-music-detail'
import { fetchArticleRecommendations } from '../../features/content/api/article-recommendations'

async function fetchCanonicalMusicDetail(id: string, options: FetchArticleDetailOptions = {}) {
  const article = await fetchContentArticle(id, { baseURL: options.apiBase, signal: options.signal })
  return mapContentArticleToMusicDetail(article)
}

async function fetchCanonicalMusicComments(id: string, options: FetchArticleDetailOptions = {}) {
  return (await fetchArticleComments(id, {
    apiBase: options.apiBase,
    authToken: options.authToken,
    signal: options.signal
  })).items
}

async function fetchCanonicalMusicRecommendations(id: string, options: FetchArticleDetailOptions = {}) {
  return fetchArticleRecommendations({ currentId: id, currentType: 'MUSIC', size: 8, apiBase: options.apiBase })
}

export interface UseMusicDetailOptions extends Omit<FetchArticleDetailOptions, 'fetcher'> {
  fetcher?: (id: string, options?: FetchArticleDetailOptions) => Promise<MusicDetailDTO>
  commentsFetcher?: (id: string, options?: FetchArticleDetailOptions) => Promise<ArticleCommentView[]>
  recommendationsFetcher?: (id: string, options?: FetchArticleDetailOptions) => Promise<ContentRecommendationItem[]>
  initialDetail?: MusicDetailDTO | Ref<MusicDetailDTO | null | undefined>
  autoLoadOnIdChange?: boolean
}

export function useMusicDetail(id: string | Ref<string>, options: UseMusicDetailOptions = {}) {
  const currentId = computed(() => typeof id === 'string' ? id : id.value)
  const initialDetail = computed(() => isRef(options.initialDetail) ? options.initialDetail.value : options.initialDetail)
  const detail = ref<MusicDetailDTO>(initialDetail.value ?? createEmptyMusicDetail(currentId.value))
  const pending = ref(false)
  const commentsPending = ref(false)
  const recommendationsPending = ref(false)
  const error = ref<unknown>(null)
  const loaded = ref(Boolean(initialDetail.value))
  let generation = 0
  let activeBaseRequest: Promise<void> | null = null
  let activeBaseId: string | null = null
  let deferredGeneration = -1
  let deferredId: string | null = null

  const requestOptions: FetchArticleDetailOptions = {
    apiBase: options.apiBase,
    authToken: options.authToken
  }
  const baseFetcher = options.fetcher ?? fetchCanonicalMusicDetail
  const commentsFetcher = options.commentsFetcher ?? fetchCanonicalMusicComments
  const recommendationsFetcher = options.recommendationsFetcher ?? fetchCanonicalMusicRecommendations

  function resetDeferred() {
    deferredGeneration = -1
    deferredId = null
    commentsPending.value = false
    recommendationsPending.value = false
  }

  function loadDeferred() {
    const requestedId = currentId.value
    if (!loaded.value || !requestedId) return Promise.resolve()
    const requestGeneration = generation
    if (deferredGeneration === requestGeneration && deferredId === requestedId) return Promise.resolve()
    deferredGeneration = requestGeneration
    deferredId = requestedId
    commentsPending.value = true
    recommendationsPending.value = true

    const commentsRequest = commentsFetcher(requestedId, requestOptions)
      .then((comments) => {
        if (requestGeneration !== generation || requestedId !== currentId.value) return
        detail.value = { ...detail.value, comments }
      })
      .catch((err) => {
        if (typeof console !== 'undefined') console.warn('[useMusicDetail] 评论加载失败：', err)
      })
      .finally(() => {
        if (requestGeneration === generation && requestedId === currentId.value) commentsPending.value = false
      })

    const recommendationsRequest = recommendationsFetcher(requestedId, requestOptions)
      .then((recommendations) => {
        if (requestGeneration !== generation || requestedId !== currentId.value) return
        detail.value = { ...detail.value, recommendations }
      })
      .catch((err) => {
        if (typeof console !== 'undefined') console.warn('[useMusicDetail] 推荐加载失败：', err)
      })
      .finally(() => {
        if (requestGeneration === generation && requestedId === currentId.value) recommendationsPending.value = false
      })

    return Promise.all([commentsRequest, recommendationsRequest]).then(() => undefined)
  }

  function load() {
    const requestedId = currentId.value
    if (activeBaseRequest && activeBaseId === requestedId) return activeBaseRequest
    const requestGeneration = ++generation
    resetDeferred()
    pending.value = true
    error.value = null
    activeBaseId = requestedId
    let request!: Promise<void>
    // eslint-disable-next-line prefer-const -- the promise compares itself in finally
    request = (async () => {
      try {
        const base = await baseFetcher(requestedId, requestOptions)
        if (requestGeneration !== generation || requestedId !== currentId.value) return
        detail.value = { ...base, comments: [], recommendations: [] }
        loaded.value = true
        pending.value = false
      } catch (err) {
        if (requestGeneration !== generation || requestedId !== currentId.value) return
        error.value = err
        pending.value = false
      } finally {
        if (activeBaseRequest === request) {
          activeBaseRequest = null
          activeBaseId = null
        }
      }
    })()
    activeBaseRequest = request
    return request
  }

  watch(initialDetail, (next) => {
    if (!next || next.id !== currentId.value) return
    generation++
    resetDeferred()
    detail.value = next
    pending.value = false
    error.value = null
    loaded.value = true
  }, { immediate: true, flush: 'sync' })

  watch(currentId, (next, previous) => {
    if (next === previous) return
    generation++
    resetDeferred()
    const injected = initialDetail.value
    const matches = Boolean(injected) && injected?.id === next
    detail.value = matches ? injected as MusicDetailDTO : createEmptyMusicDetail(next)
    pending.value = false
    error.value = null
    loaded.value = matches
    if (!matches && options.autoLoadOnIdChange !== false) void load()
  })

  return {
    detail,
    pending,
    commentsPending,
    recommendationsPending,
    error,
    loaded,
    load,
    loadDeferred
  }
}
