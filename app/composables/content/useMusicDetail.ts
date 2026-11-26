import { articleCommentsSection, type CommentPagination } from './useArticleComments'
import type { Ref } from 'vue'
import { mergeArticleDetailBase, useContentDetail } from './useContentDetail'
import { createEmptyMusicDetail, type MusicDetailDTO } from '../../features/content/model/music-detail'
import type { FetchArticleDetailOptions } from '../../features/content/api/article-detail'
import type { ContentRecommendationItem } from '../../types/content'
import { fetchContentArticle } from '../../features/content/api/content-article'
import type { fetchArticleComments } from '../../features/content/api/article-actions'
import { mapContentArticleToMusicDetail } from '../../features/content/presentation/content-music-detail'
import { fetchRelatedRecommendations } from '../../features/recommendation/api/related-content'

async function fetchCanonicalMusicDetail(id: string, options: FetchArticleDetailOptions = {}) {
  const article = await fetchContentArticle(id, { baseURL: options.apiBase, signal: options.signal })
  return mapContentArticleToMusicDetail(article)
}

async function fetchCanonicalMusicRecommendations(id: string, options: FetchArticleDetailOptions = {}) {
  return fetchRelatedRecommendations(id, { apiBase: options.apiBase, signal: options.signal })
}

export interface UseMusicDetailOptions extends Omit<FetchArticleDetailOptions, 'fetcher'> {
  fetcher?: (id: string, options?: FetchArticleDetailOptions) => Promise<MusicDetailDTO>
  commentsFetcher?: typeof fetchArticleComments
  commentPagination?: CommentPagination
  recommendationsFetcher?: (id: string, options?: FetchArticleDetailOptions) => Promise<ContentRecommendationItem[]>
  initialDetail?: MusicDetailDTO | Ref<MusicDetailDTO | null | undefined>
  autoLoadOnIdChange?: boolean
  viewerKey?: Ref<string>
}

export function useMusicDetail(id: string | Ref<string>, options: UseMusicDetailOptions = {}) {
  const { detail, pending, error, loaded, load, loadDeferred, deferredPending, deferredErrors, retrySection } = useContentDetail<MusicDetailDTO, FetchArticleDetailOptions>(id, {
    fetcher: options.fetcher ?? fetchCanonicalMusicDetail,
    createEmpty: createEmptyMusicDetail,
    requestOptions: { apiBase: options.apiBase, authToken: options.authToken },
    initialDetail: options.initialDetail,
    autoLoadOnIdChange: options.autoLoadOnIdChange,
    viewerKey: options.viewerKey,
    mergeBase: mergeArticleDetailBase,
    mapLoadedDetail: value => ({ ...value, comments: [], recommendations: [] }),
    deferredSections: {
      comments: articleCommentsSection<MusicDetailDTO>(options.commentPagination, options.commentsFetcher),
      recommendations: {
        fetcher: options.recommendationsFetcher ?? fetchCanonicalMusicRecommendations,
        apply(value, recommendations: ContentRecommendationItem[]) { return { ...value, recommendations } }
      }
    }
  })
  return {
    commentsError: deferredErrors.comments!, recommendationsError: deferredErrors.recommendations!, retrySection, detail, pending, error, loaded, load, loadDeferred, commentsPending: deferredPending.comments!, recommendationsPending: deferredPending.recommendations! }
}
