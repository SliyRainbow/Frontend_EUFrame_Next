import type { Ref } from 'vue'
import { createEmptyGalleryDetail, type GalleryDetailDTO } from '../../features/content/model/gallery-detail'
import type { FetchArticleDetailOptions, ArticleCommentView } from '../../features/content/api/article-detail'
import type { ContentRecommendationItem } from '../../types/content'
import { fetchContentArticle } from '../../features/content/api/content-article'
import { fetchArticleComments } from '../../features/content/api/article-actions'
import { fetchRelatedRecommendations } from '../../features/recommendation/api/related-content'
import { mapContentArticleToGalleryDetail } from '../../features/content/presentation/content-gallery-detail'
import { useContentDetail } from './useContentDetail'

async function fetchCanonicalGalleryDetail(id: string, options: FetchArticleDetailOptions = {}) {
  return mapContentArticleToGalleryDetail(await fetchContentArticle(id, { baseURL: options.apiBase, signal: options.signal }))
}
async function fetchCanonicalGalleryComments(id: string, options: FetchArticleDetailOptions = {}) {
  return (await fetchArticleComments(id, { apiBase: options.apiBase, authToken: options.authToken, signal: options.signal })).items
}
async function fetchCanonicalGalleryRecommendations(id: string, options: FetchArticleDetailOptions = {}) {
  return fetchRelatedRecommendations(id, { apiBase: options.apiBase, signal: options.signal })
}

export interface UseGalleryDetailOptions extends Omit<FetchArticleDetailOptions, 'fetcher'> {
  fetcher?: (id: string, options?: FetchArticleDetailOptions) => Promise<GalleryDetailDTO>
  commentsFetcher?: (id: string, options?: FetchArticleDetailOptions) => Promise<ArticleCommentView[]>
  recommendationsFetcher?: (id: string, options?: FetchArticleDetailOptions) => Promise<ContentRecommendationItem[]>
  initialDetail?: GalleryDetailDTO | Ref<GalleryDetailDTO | null | undefined>
  autoLoadOnIdChange?: boolean
  viewerKey?: Ref<string>
}

/** 图集详情：共享骨架（useContentDetail）+ 图集自己的取数与延迟分区（评论、推荐）。 */
export function useGalleryDetail(id: string | Ref<string>, options: UseGalleryDetailOptions = {}) {
  const baseFetcher = options.fetcher ?? fetchCanonicalGalleryDetail
  const commentsFetcher = options.commentsFetcher ?? fetchCanonicalGalleryComments
  const recommendationsFetcher = options.recommendationsFetcher ?? fetchCanonicalGalleryRecommendations

  const { detail, pending, error, loaded, load, loadDeferred, deferredPending } =
    useContentDetail<GalleryDetailDTO, FetchArticleDetailOptions>(id, {
      fetcher: baseFetcher,
      createEmpty: createEmptyGalleryDetail,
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
