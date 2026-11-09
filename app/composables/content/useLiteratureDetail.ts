import type { Ref } from 'vue'
import { useContentDetail } from './useContentDetail'
import { createEmptyLiteratureDetail, type LiteratureDetailDTO } from '../../features/content/model/literature-detail'
import type { FetchArticleDetailOptions, ArticleCommentView } from '../../features/content/api/article-detail'
import type { ContentRecommendationItem } from '../../types/content'
import { fetchContentArticle } from '../../features/content/api/content-article'
import { fetchArticleComments } from '../../features/content/api/article-actions'
import { fetchRelatedRecommendations } from '../../features/recommendation/api/related-content'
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

async function fetchCanonicalLiteratureRecommendations(id: string, options: FetchArticleDetailOptions = {}) {
  return fetchRelatedRecommendations(id, { apiBase: options.apiBase, signal: options.signal })
}

export interface UseLiteratureDetailOptions extends Omit<FetchArticleDetailOptions, 'fetcher'> {
  fetcher?: (id: string, options?: FetchArticleDetailOptions) => Promise<LiteratureDetailDTO>
  commentsFetcher?: (id: string, options?: FetchArticleDetailOptions) => Promise<ArticleCommentView[]>
  recommendationsFetcher?: (id: string, options?: FetchArticleDetailOptions) => Promise<ContentRecommendationItem[]>
  initialDetail?: LiteratureDetailDTO | Ref<LiteratureDetailDTO | null | undefined>
  autoLoadOnIdChange?: boolean
  viewerKey?: Ref<string>
}

export function useLiteratureDetail(id: string | Ref<string>, options: UseLiteratureDetailOptions = {}) {
  const { detail, pending, error, loaded, load, loadDeferred, deferredPending } = useContentDetail<LiteratureDetailDTO, FetchArticleDetailOptions>(id, {
    fetcher: options.fetcher ?? fetchCanonicalLiteratureDetail,
    createEmpty: createEmptyLiteratureDetail,
    requestOptions: { apiBase: options.apiBase, authToken: options.authToken },
    initialDetail: options.initialDetail,
    autoLoadOnIdChange: options.autoLoadOnIdChange,
    viewerKey: options.viewerKey,
    mapLoadedDetail: value => ({ ...value, comments: [], recommendations: [] }),
    deferredSections: {
      comments: {
        fetcher: options.commentsFetcher ?? fetchCanonicalLiteratureComments,
        apply(value, comments: ArticleCommentView[]) { return { ...value, comments } }
      },
      recommendations: {
        fetcher: options.recommendationsFetcher ?? fetchCanonicalLiteratureRecommendations,
        apply(value, recommendations: ContentRecommendationItem[]) { return { ...value, recommendations } },
        warnLabel: '推荐'
      }
    }
  })
  return {
    detail, pending, error, loaded, load, loadDeferred,
    commentsPending: deferredPending.comments!,
    recommendationsPending: deferredPending.recommendations!
  }
}
