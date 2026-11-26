import { articleCommentsSection, type CommentPagination } from './useArticleComments'
import type { Ref } from 'vue'
import { createEmptyGameDetail, type GameDetailView } from '../../features/content/model/game-detail'
import type { FetchArticleDetailOptions } from '../../features/content/api/article-detail'
import type { ContentRecommendationItem } from '../../types/content'
import { fetchContentArticle } from '../../features/content/api/content-article'
import type { fetchArticleComments } from '../../features/content/api/article-actions'
import { fetchRelatedRecommendations } from '../../features/recommendation/api/related-content'
import { mapContentArticleToGameDetail } from '../../features/content/presentation/content-game-detail'
import { mergeArticleDetailBase, useContentDetail } from './useContentDetail'

async function fetchCanonicalGameDetail(id: string, options: FetchArticleDetailOptions = {}) {
  return mapContentArticleToGameDetail(await fetchContentArticle(id, { baseURL: options.apiBase, signal: options.signal }))
}

async function fetchCanonicalGameRecommendations(id: string, options: FetchArticleDetailOptions = {}) {
  return fetchRelatedRecommendations(id, { apiBase: options.apiBase, signal: options.signal })
}

export interface UseGameDetailOptions extends Omit<FetchArticleDetailOptions, 'fetcher'> {
  fetcher?: (id: string, options?: FetchArticleDetailOptions) => Promise<GameDetailView>
  commentsFetcher?: typeof fetchArticleComments
  commentPagination?: CommentPagination
  recommendationsFetcher?: (id: string, options?: FetchArticleDetailOptions) => Promise<ContentRecommendationItem[]>
  initialDetail?: GameDetailView | Ref<GameDetailView | null | undefined>
  autoLoadOnIdChange?: boolean
  viewerKey?: Ref<string>
}

/** 游戏详情：共享骨架（useContentDetail）+ 游戏自己的取数与延迟分区（评论、推荐）。 */
export function useGameDetail(id: string | Ref<string>, options: UseGameDetailOptions = {}) {
  const baseFetcher = options.fetcher ?? fetchCanonicalGameDetail
  const recommendationsFetcher = options.recommendationsFetcher ?? fetchCanonicalGameRecommendations

  const { detail, pending, error, loaded, load, loadDeferred, deferredPending, deferredErrors, retrySection } =
    useContentDetail<GameDetailView, FetchArticleDetailOptions>(id, {
      fetcher: baseFetcher,
      createEmpty: createEmptyGameDetail,
      requestOptions: { apiBase: options.apiBase, authToken: options.authToken },
      initialDetail: options.initialDetail,
      autoLoadOnIdChange: options.autoLoadOnIdChange,
      viewerKey: options.viewerKey,
      mergeBase: mergeArticleDetailBase,
      mapLoadedDetail: result => ({ ...result, comments: [], recommendations: [] }),
      deferredSections: {
        comments: articleCommentsSection<GameDetailView>(options.commentPagination, options.commentsFetcher),
        recommendations: {
          fetcher: recommendationsFetcher,
          apply(detail, recommendations: ContentRecommendationItem[]) {
            return { ...detail, recommendations }
          },
          warnLabel: '推荐'
        }
      }
    })

  return {
    commentsError: deferredErrors.comments!, recommendationsError: deferredErrors.recommendations!, retrySection,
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
