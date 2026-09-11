import { computed, isRef, ref, watch, type Ref } from 'vue'
import { createEmptyLiteratureDetail, type LiteratureDetailDTO } from '../../features/content/model/literature-detail'
import type { FetchArticleDetailOptions, ArticleCommentView } from '../../features/content/api/article-detail'
import { fetchContentArticle } from '../../features/content/api/content-article'
import { fetchArticleComments } from '../../features/content/api/article-actions'
import { mapContentArticleToLiteratureDetail } from '../../features/content/presentation/content-literature-detail'

async function fetchCanonicalLiteratureDetail(id: string, options: FetchArticleDetailOptions = {}) {
  const article = await fetchContentArticle(id, { baseURL: options.apiBase, signal: options.signal })
  return mapContentArticleToLiteratureDetail(article)
}

async function fetchCanonicalLiteratureComments(id: string, options: FetchArticleDetailOptions = {}) {
  return (await fetchArticleComments(id, {
    apiBase: options.apiBase,
    authToken: options.authToken,
    signal: options.signal
  })).items
}

export interface UseLiteratureDetailOptions extends Omit<FetchArticleDetailOptions, 'fetcher'> {
  fetcher?: (id: string, options?: FetchArticleDetailOptions) => Promise<LiteratureDetailDTO>
  commentsFetcher?: (id: string, options?: FetchArticleDetailOptions) => Promise<ArticleCommentView[]>
  initialDetail?: LiteratureDetailDTO | Ref<LiteratureDetailDTO | null | undefined>
  autoLoadOnIdChange?: boolean
}

export function useLiteratureDetail(id: string | Ref<string>, options: UseLiteratureDetailOptions = {}) {
  const currentId = computed(() => typeof id === 'string' ? id : id.value)
  const initialDetail = computed(() => isRef(options.initialDetail) ? options.initialDetail.value : options.initialDetail)
  const detail = ref<LiteratureDetailDTO>(initialDetail.value ?? createEmptyLiteratureDetail(currentId.value))
  const pending = ref(false)
  const commentsPending = ref(false)
  const error = ref<unknown>(null)
  const loaded = ref(Boolean(initialDetail.value))
  let generation = 0
  let deferredGeneration = -1
  let activeBaseRequest: Promise<void> | null = null
  let activeBaseId: string | null = null

  const requestOptions: FetchArticleDetailOptions = { apiBase: options.apiBase, authToken: options.authToken }
  const baseFetcher = options.fetcher ?? fetchCanonicalLiteratureDetail
  const commentsFetcher = options.commentsFetcher ?? fetchCanonicalLiteratureComments

  function resetDeferred() {
    deferredGeneration = -1
    commentsPending.value = false
  }

  function loadDeferred() {
    const requestedId = currentId.value
    const requestGeneration = generation
    if (!loaded.value || !requestedId || deferredGeneration === requestGeneration) return Promise.resolve()
    deferredGeneration = requestGeneration
    commentsPending.value = true
    return commentsFetcher(requestedId, requestOptions)
      .then((comments) => {
        if (requestGeneration === generation && requestedId === currentId.value) detail.value = { ...detail.value, comments }
      })
      .catch((err) => {
        if (typeof console !== 'undefined') console.warn('[useLiteratureDetail] 评论加载失败：', err)
      })
      .finally(() => {
        if (requestGeneration === generation && requestedId === currentId.value) commentsPending.value = false
      })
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
    // eslint-disable-next-line prefer-const -- the request clears itself in finally
    request = (async () => {
      try {
        const base = await baseFetcher(requestedId, requestOptions)
        if (requestGeneration !== generation || requestedId !== currentId.value) return
        detail.value = { ...base, comments: [] }
        loaded.value = true
      } catch (err) {
        if (requestGeneration === generation && requestedId === currentId.value) error.value = err
      } finally {
        if (requestGeneration === generation) pending.value = false
        if (activeBaseRequest === request) { activeBaseRequest = null; activeBaseId = null }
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
    detail.value = matches ? injected as LiteratureDetailDTO : createEmptyLiteratureDetail(next)
    pending.value = false
    error.value = null
    loaded.value = matches
    if (!matches && options.autoLoadOnIdChange !== false) void load()
  })

  return { detail, pending, commentsPending, error, loaded, load, loadDeferred }
}
