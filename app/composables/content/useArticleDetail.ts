import type { Ref } from 'vue'
import { fetchContentArticle } from '../../features/content/api/article'
import type { fetchArticleComments } from '../../features/content/api/articleActions'
import type { ArticleCommentView, FetchArticleDetailOptions } from '../../features/content/api/articleDetail'
import type { ContentArticleDetail } from '../../features/content/model/article'
import { fetchRelatedRecommendations } from '../../features/recommendation/api/relatedContent'
import type { ContentRecommendationItem } from '../../types/content'
import { articleCommentsSection, type CommentPagination } from './useArticleComments'
import { mergeArticleDetailBase, useContentDetail } from './useContentDetail'

export interface StandardArticleDetailBase {
  comments: ArticleCommentView[]
  recommendations: ContentRecommendationItem[]
}

export interface StandardArticleDetailConfig<T extends StandardArticleDetailBase> {
  createEmpty: (id: string) => T
  mapArticle: (article: ContentArticleDetail) => T
}

export interface UseStandardArticleDetailOptions<T> extends Omit<FetchArticleDetailOptions, 'fetcher'> {
  fetcher?: (id: string, options?: FetchArticleDetailOptions) => Promise<T>
  commentsFetcher?: typeof fetchArticleComments
  commentPagination?: CommentPagination
  recommendationsFetcher?: (id: string, options?: FetchArticleDetailOptions) => Promise<ContentRecommendationItem[]>
  initialDetail?: T | Ref<T | null | undefined>
  autoLoadOnIdChange?: boolean
  viewerKey?: Ref<string>
}

async function fetchCanonicalRecommendations(id: string, options: FetchArticleDetailOptions = {}) {
  return fetchRelatedRecommendations(id, { apiBase: options.apiBase, signal: options.signal })
}

/**
 * 标准文章详情共享组合式函数（图集、游戏、文学、音乐共用）：
 * 封装 useContentDetail 骨架、规范文章拉取、评论与推荐延迟分区及统一返回形态。
 */
export function useStandardArticleDetail<T extends StandardArticleDetailBase>(
  id: string | Ref<string>,
  config: StandardArticleDetailConfig<T>,
  options: UseStandardArticleDetailOptions<T> = {}
) {
  const baseFetcher = options.fetcher ?? (async (requestedId: string, requestOptions: FetchArticleDetailOptions = {}) =>
    config.mapArticle(await fetchContentArticle(requestedId, { baseURL: requestOptions.apiBase, signal: requestOptions.signal }))
  )
  const recommendationsFetcher = options.recommendationsFetcher ?? fetchCanonicalRecommendations

  const { detail, pending, error, loaded, load, loadDeferred, deferredPending, deferredErrors, retrySection }
    = useContentDetail<T, FetchArticleDetailOptions>(id, {
      fetcher: baseFetcher,
      createEmpty: config.createEmpty,
      requestOptions: { apiBase: options.apiBase, authToken: options.authToken },
      initialDetail: options.initialDetail,
      autoLoadOnIdChange: options.autoLoadOnIdChange,
      viewerKey: options.viewerKey,
      mergeBase: mergeArticleDetailBase,
      mapLoadedDetail: result => ({ ...result, comments: [], recommendations: [] }),
      deferredSections: {
        comments: articleCommentsSection<T>(options.commentPagination, options.commentsFetcher),
        recommendations: {
          fetcher: recommendationsFetcher,
          apply(detail, recommendations: ContentRecommendationItem[]) {
            return { ...detail, recommendations }
          }
        }
      }
    })

  return {
    commentsError: deferredErrors.comments!,
    recommendationsError: deferredErrors.recommendations!,
    retrySection,
    detail,
    pending,
    commentsPending: deferredPending.comments!,
    recommendationsPending: deferredPending.recommendations!,
    error,
    loaded,
    load,
    loadDeferred
  }
}
