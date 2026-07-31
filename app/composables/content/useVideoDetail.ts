import { computed, isRef, ref, watch, type Ref } from 'vue'
import {
  createEmptyVideoDetail,
  type FetchVideoDetailOptions,
  type VideoCommentDTO,
  type VideoDanmakuDTO,
  type VideoDetailDTO
} from '../../features/content/model/video-detail'
import type { ContentRecommendationItem } from '../../types/content'
import { fetchContentArticle } from '../../features/content/api/content-article'
import { fetchArticleComments } from '../../features/content/api/article-actions'
import { fetchVideoEpisodeDanmaku } from '../../features/content/api/video-episode-danmaku'
import { mapContentArticleToVideoDetail } from '../../features/content/presentation/content-video-detail'
import { fetchArticleRecommendations } from '../../features/content/api/article-recommendations'

async function fetchCanonicalVideoDetail(id: string, options: FetchVideoDetailOptions = {}) {
  const article = await fetchContentArticle(id, { baseURL: options.apiBase, signal: options.signal })
  return mapContentArticleToVideoDetail(article)
}

async function fetchCanonicalVideoDanmaku(id: string, options: FetchVideoDetailOptions = {}) {
  const article = await fetchContentArticle(id, { baseURL: options.apiBase, signal: options.signal })
  if (article.type !== 'VIDEO' || article.content.kind !== 'VIDEO') return []
  const episode = article.content.episodes[0]
  return episode ? fetchVideoEpisodeDanmaku(episode.id, { baseURL: options.apiBase, signal: options.signal }) : []
}

async function fetchCanonicalVideoComments(id: string, options: FetchVideoDetailOptions = {}) {
  return (await fetchArticleComments(id, {
    apiBase: options.apiBase,
    authToken: options.authToken,
    signal: options.signal
  })).items
}

async function fetchCanonicalRecommendations(id: string, options: FetchVideoDetailOptions = {}) {
  return fetchArticleRecommendations({ currentId: id, currentType: 'VIDEO', size: 8, apiBase: options.apiBase })
}

export interface UseVideoDetailOptions extends Omit<FetchVideoDetailOptions, 'fetcher'> {
  fetcher?: (id: string, options?: FetchVideoDetailOptions) => Promise<VideoDetailDTO>
  danmakuFetcher?: (id: string, options?: FetchVideoDetailOptions) => Promise<VideoDanmakuDTO[]>
  commentsFetcher?: (id: string, options?: FetchVideoDetailOptions) => Promise<VideoCommentDTO[]>
  recommendationsFetcher?: (id: string, options?: FetchVideoDetailOptions) => Promise<ContentRecommendationItem[]>
  initialDetail?: VideoDetailDTO | Ref<VideoDetailDTO | null | undefined>
  autoLoadOnIdChange?: boolean
}

export function useVideoDetail(id: string | Ref<string>, options: UseVideoDetailOptions = {}) {
  const currentId = computed(() => typeof id === 'string' ? id : id.value)
  const initialDetail = computed(() => isRef(options.initialDetail) ? options.initialDetail.value : options.initialDetail)
  const detail = ref<VideoDetailDTO>(initialDetail.value ?? createEmptyVideoDetail(currentId.value))
  const pending = ref(false)
  const danmakuPending = ref(false)
  const commentsPending = ref(false)
  const recommendationsPending = ref(false)
  const error = ref<unknown>(null)
  const loaded = ref(Boolean(initialDetail.value))
  let generation = 0
  let activeBaseRequest: Promise<void> | null = null
  let activeBaseId: string | null = null
  let deferredGeneration = -1
  let deferredId: string | null = null

  const requestOptions: FetchVideoDetailOptions = {
    apiBase: options.apiBase,
    authToken: options.authToken
  }
  const baseFetcher = options.fetcher ?? fetchCanonicalVideoDetail
  const danmakuFetcher = options.danmakuFetcher ?? fetchCanonicalVideoDanmaku
  const commentsFetcher = options.commentsFetcher ?? fetchCanonicalVideoComments
  const recommendationsFetcher = options.recommendationsFetcher ?? fetchCanonicalRecommendations

  function resetDeferred() {
    deferredGeneration = -1
    deferredId = null
    danmakuPending.value = false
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
    danmakuPending.value = true
    commentsPending.value = true
    recommendationsPending.value = true

    const danmakuRequest = danmakuFetcher(requestedId, requestOptions)
      .then((danmaku) => {
        if (requestGeneration !== generation || requestedId !== currentId.value) return
        detail.value = { ...detail.value, danmaku, player: { ...detail.value.player, danmakuCount: danmaku.length } }
      })
      .catch((err) => {
        if (typeof console !== 'undefined') console.warn('[useVideoDetail] 弹幕加载失败：', err)
      })
      .finally(() => {
        if (requestGeneration === generation && requestedId === currentId.value) danmakuPending.value = false
      })

    const commentsRequest = commentsFetcher(requestedId, requestOptions)
      .then((comments) => {
        if (requestGeneration !== generation || requestedId !== currentId.value) return
        detail.value = { ...detail.value, comments }
      })
      .catch((err) => {
        if (typeof console !== 'undefined') console.warn('[useVideoDetail] 评论加载失败：', err)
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
        if (typeof console !== 'undefined') console.warn('[useVideoDetail] 推荐加载失败：', err)
      })
      .finally(() => {
        if (requestGeneration === generation && requestedId === currentId.value) recommendationsPending.value = false
      })

    return Promise.all([danmakuRequest, commentsRequest, recommendationsRequest]).then(() => undefined)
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
        detail.value = { ...base, danmaku: [], comments: [], recommendations: [], player: { ...base.player, danmakuCount: 0 } }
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
    detail.value = matches ? injected as VideoDetailDTO : createEmptyVideoDetail(next)
    pending.value = false
    error.value = null
    loaded.value = matches
    if (!matches && options.autoLoadOnIdChange !== false) void load()
  })

  return {
    detail,
    pending,
    danmakuPending,
    commentsPending,
    recommendationsPending,
    error,
    loaded,
    load,
    loadDeferred
  }
}
