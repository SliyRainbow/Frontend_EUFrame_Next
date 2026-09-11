import { computed, isRef, ref, watch, type Ref } from 'vue'
import { createEmptyGalleryDetail, type GalleryDetailDTO } from '../../features/content/model/gallery-detail'
import type { FetchArticleDetailOptions, ArticleCommentView } from '../../features/content/api/article-detail'
import type { ContentRecommendationItem } from '../../types/content'
import { fetchContentArticle } from '../../features/content/api/content-article'
import { fetchArticleComments } from '../../features/content/api/article-actions'
import { fetchArticleRecommendations } from '../../features/content/api/article-recommendations'
import { mapContentArticleToGalleryDetail } from '../../features/content/presentation/content-gallery-detail'

async function fetchCanonicalGalleryDetail(id: string, options: FetchArticleDetailOptions = {}) {
  return mapContentArticleToGalleryDetail(await fetchContentArticle(id, { baseURL: options.apiBase, signal: options.signal }))
}
async function fetchCanonicalGalleryComments(id: string, options: FetchArticleDetailOptions = {}) {
  return (await fetchArticleComments(id, { apiBase: options.apiBase, authToken: options.authToken, signal: options.signal })).items
}
async function fetchCanonicalGalleryRecommendations(id: string, options: FetchArticleDetailOptions = {}) {
  return fetchArticleRecommendations({
    currentId: id,
    currentType: 'GALLERY',
    apiBase: options.apiBase
  })
}

export interface UseGalleryDetailOptions extends Omit<FetchArticleDetailOptions, 'fetcher'> {
  fetcher?: (id: string, options?: FetchArticleDetailOptions) => Promise<GalleryDetailDTO>
  commentsFetcher?: (id: string, options?: FetchArticleDetailOptions) => Promise<ArticleCommentView[]>
  recommendationsFetcher?: (id: string, options?: FetchArticleDetailOptions) => Promise<ContentRecommendationItem[]>
  initialDetail?: GalleryDetailDTO | Ref<GalleryDetailDTO | null | undefined>
  autoLoadOnIdChange?: boolean
}

export function useGalleryDetail(id: string | Ref<string>, options: UseGalleryDetailOptions = {}) {
  const currentId = computed(() => typeof id === 'string' ? id : id.value)
  const initialDetail = computed(() => isRef(options.initialDetail) ? options.initialDetail.value : options.initialDetail)
  const detail = ref<GalleryDetailDTO>(initialDetail.value ?? createEmptyGalleryDetail(currentId.value))
  const pending = ref(false), commentsPending = ref(false), recommendationsPending = ref(false), error = ref<unknown>(null), loaded = ref(Boolean(initialDetail.value))
  let generation = 0, deferredGeneration = -1, activeId: string | null = null, activeRequest: Promise<void> | null = null
  const requestOptions: FetchArticleDetailOptions = { apiBase: options.apiBase, authToken: options.authToken }
  const baseFetcher = options.fetcher ?? fetchCanonicalGalleryDetail
  const commentsFetcher = options.commentsFetcher ?? fetchCanonicalGalleryComments
  const recommendationsFetcher = options.recommendationsFetcher ?? fetchCanonicalGalleryRecommendations

  function resetDeferred() {
    deferredGeneration = -1
    commentsPending.value = false
    recommendationsPending.value = false
  }

  function loadDeferred() {
    const requestedId = currentId.value, requestGeneration = generation
    if (!loaded.value || !requestedId || deferredGeneration === requestGeneration) return Promise.resolve()
    deferredGeneration = requestGeneration
    commentsPending.value = true
    recommendationsPending.value = true

    const commentsPromise = commentsFetcher(requestedId, requestOptions)
      .then((comments) => {
        if (requestGeneration === generation && requestedId === currentId.value) {
          detail.value = { ...detail.value, comments }
        }
      })
      .catch((err) => {
        if (typeof console !== 'undefined') console.warn('[useGalleryDetail] 评论加载失败：', err)
      })
      .finally(() => {
        if (requestGeneration === generation && requestedId === currentId.value) {
          commentsPending.value = false
        }
      })

    const recommendationsPromise = recommendationsFetcher(requestedId, requestOptions)
      .then((recommendations) => {
        if (requestGeneration === generation && requestedId === currentId.value) {
          detail.value = { ...detail.value, recommendations }
        }
      })
      .catch((err) => {
        if (typeof console !== 'undefined') console.warn('[useGalleryDetail] 推荐加载失败：', err)
      })
      .finally(() => {
        if (requestGeneration === generation && requestedId === currentId.value) {
          recommendationsPending.value = false
        }
      })

    return Promise.all([commentsPromise, recommendationsPromise]).then(() => undefined)
  }

  function load() {
    const requestedId = currentId.value
    if (activeRequest && activeId === requestedId) return activeRequest
    const requestGeneration = ++generation
    resetDeferred()
    pending.value = true
    error.value = null
    activeId = requestedId
    let request!: Promise<void>
    // eslint-disable-next-line prefer-const -- request clears itself in finally
    request = (async () => {
      try {
        const result = await baseFetcher(requestedId, requestOptions)
        if (requestGeneration !== generation || requestedId !== currentId.value) return
        detail.value = { ...result, comments: [], recommendations: [] }
        loaded.value = true
      } catch (err) {
        if (requestGeneration === generation && requestedId === currentId.value) error.value = err
      } finally {
        if (requestGeneration === generation) pending.value = false
        if (activeRequest === request) {
          activeRequest = null
          activeId = null
        }
      }
    })()
    activeRequest = request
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
    detail.value = matches ? (injected as GalleryDetailDTO) : createEmptyGalleryDetail(next)
    pending.value = false
    error.value = null
    loaded.value = matches
    if (!matches && options.autoLoadOnIdChange !== false) void load()
  })

  return { detail, pending, commentsPending, recommendationsPending, error, loaded, load, loadDeferred }
}
