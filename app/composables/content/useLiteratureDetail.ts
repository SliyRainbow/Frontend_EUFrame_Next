import { articleCommentsSection, type CommentPagination } from './useArticleComments'
import type { Ref } from 'vue'
import { mergeArticleDetailBase, useContentDetail } from './useContentDetail'
import { createEmptyLiteratureDetail, type LiteratureDetailDTO } from '../../features/content/model/literature-detail'
import type { FetchArticleDetailOptions } from '../../features/content/api/article-detail'
import type { ContentRecommendationItem } from '../../types/content'
import { fetchContentArticle } from '../../features/content/api/content-article'
import type { fetchArticleComments } from '../../features/content/api/article-actions'
import { fetchRelatedRecommendations } from '../../features/recommendation/api/related-content'
import { mapContentArticleToLiteratureDetail } from '../../features/content/presentation/content-literature-detail'

async function fetchCanonicalLiteratureDetail(id: string, options: FetchArticleDetailOptions = {}) {
  const article = await fetchContentArticle(id, { baseURL: options.apiBase, signal: options.signal })
  return mapContentArticleToLiteratureDetail(article)
}

async function fetchCanonicalLiteratureRecommendations(id: string, options: FetchArticleDetailOptions = {}) {
  return fetchRelatedRecommendations(id, { apiBase: options.apiBase, signal: options.signal })
}

export interface UseLiteratureDetailOptions extends Omit<FetchArticleDetailOptions, 'fetcher'> {
  fetcher?: (id: string, options?: FetchArticleDetailOptions) => Promise<LiteratureDetailDTO>
  commentsFetcher?: typeof fetchArticleComments
  commentPagination?: CommentPagination
  recommendationsFetcher?: (id: string, options?: FetchArticleDetailOptions) => Promise<ContentRecommendationItem[]>
  initialDetail?: LiteratureDetailDTO | Ref<LiteratureDetailDTO | null | undefined>
  autoLoadOnIdChange?: boolean
  viewerKey?: Ref<string>
}

export function useLiteratureDetail(id: string | Ref<string>, options: UseLiteratureDetailOptions = {}) {
  const { detail, pending, error, loaded, load, loadDeferred, deferredPending, deferredErrors, retrySection } = useContentDetail<LiteratureDetailDTO, FetchArticleDetailOptions>(id, {
    fetcher: options.fetcher ?? fetchCanonicalLiteratureDetail,
    createEmpty: createEmptyLiteratureDetail,
    requestOptions: { apiBase: options.apiBase, authToken: options.authToken },
    initialDetail: options.initialDetail,
    autoLoadOnIdChange: options.autoLoadOnIdChange,
    viewerKey: options.viewerKey,
    mergeBase: mergeArticleDetailBase,
    mapLoadedDetail: value => ({ ...value, comments: [], recommendations: [] }),
    deferredSections: {
      comments: articleCommentsSection<LiteratureDetailDTO>(options.commentPagination, options.commentsFetcher),
      recommendations: {
        fetcher: options.recommendationsFetcher ?? fetchCanonicalLiteratureRecommendations,
        apply(value, recommendations: ContentRecommendationItem[]) { return { ...value, recommendations } },
        warnLabel: '推荐'
      }
    }
  })
  return {
    commentsError: deferredErrors.comments!, recommendationsError: deferredErrors.recommendations!, retrySection,
    detail, pending, error, loaded, load, loadDeferred,
    commentsPending: deferredPending.comments!,
    recommendationsPending: deferredPending.recommendations!
  }
}
