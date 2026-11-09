import type { Ref } from 'vue'
import { createEmptyGameDetail, type GameDetailDTO } from '../../features/content/model/game-detail'
import type { FetchArticleDetailOptions, ArticleCommentView } from '../../features/content/api/article-detail'
import type { ContentRecommendationItem } from '../../types/content'
import { fetchContentArticle } from '../../features/content/api/content-article'
import { fetchArticleComments } from '../../features/content/api/article-actions'
import { fetchRelatedRecommendations } from '../../features/recommendation/api/related-content'
import { mapContentArticleToGameDetail } from '../../features/content/presentation/content-game-detail'
import { useContentDetail } from './useContentDetail'

async function fetchCanonicalGameDetail(id: string, options: FetchArticleDetailOptions = {}) {
  return mapContentArticleToGameDetail(await fetchContentArticle(id, { baseURL: options.apiBase, signal: options.signal }))
}

async function fetchCanonicalGameComments(id: string, options: FetchArticleDetailOptions = {}) {
  return (await fetchArticleComments(id, { apiBase: options.apiBase, authToken: options.authToken, signal: options.signal })).items
}

async function fetchCanonicalGameRecommendations(id: string, options: FetchArticleDetailOptions = {}) {
  return fetchRelatedRecommendations(id, { apiBase: options.apiBase, signal: options.signal })
}

export interface UseGameDetailOptions extends Omit<FetchArticleDetailOptions, 'fetcher'> {
  fetcher?: (id: string, options?: FetchArticleDetailOptions) => Promise<GameDetailDTO>
  commentsFetcher?: (id: string, options?: FetchArticleDetailOptions) => Promise<ArticleCommentView[]>
  recommendationsFetcher?: (id: string, options?: FetchArticleDetailOptions) => Promise<ContentRecommendationItem[]>
  initialDetail?: GameDetailDTO | Ref<GameDetailDTO | null | undefined>
  autoLoadOnIdChange?: boolean
  viewerKey?: Ref<string>
}

/** 游戏详情：共享骨架（useContentDetail）+ 游戏自己的取数与延迟分区（评论、推荐）。 */
export function useGameDetail(id: string | Ref<string>, options: UseGameDetailOptions = {}) {
  const baseFetcher = options.fetcher ?? fetchCanonicalGameDetail
  const commentsFetcher = options.commentsFetcher ?? fetchCanonicalGameComments
  const recommendationsFetcher = options.recommendationsFetcher ?? fetchCanonicalGameRecommendations

  const { detail, pending, error, loaded, load, loadDeferred, deferredPending } =
    useContentDetail<GameDetailDTO, FetchArticleDetailOptions>(id, {
      fetcher: baseFetcher,
      createEmpty: createEmptyGameDetail,
      requestOptions: { apiBase: options.apiBase, authToken: options.authToken },
      initialDetail: options.initialDetail,
      autoLoadOnIdChange: options.autoLoadOnIdChange,
    viewerKey: options.viewerKey,
      mapLoadedDetail: result => ({ ...result, comments: [], recommendations: [] }),
      deferredSections: {
        comments: {
          fetcher: commentsFetcher,
          apply(detail, comments: ArticleCommentView[]) {
            return { ...detail, comments }
          },
          warnLabel: '评论'
        },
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
