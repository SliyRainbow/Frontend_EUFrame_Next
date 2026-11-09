import type { Ref } from 'vue'
import { useContentDetail } from './useContentDetail'
import { createEmptyMusicDetail, type MusicDetailDTO } from '../../features/content/model/music-detail'
import type { FetchArticleDetailOptions, ArticleCommentView } from '../../features/content/api/article-detail'
import type { ContentRecommendationItem } from '../../types/content'
import { fetchContentArticle } from '../../features/content/api/content-article'
import { fetchArticleComments } from '../../features/content/api/article-actions'
import { mapContentArticleToMusicDetail } from '../../features/content/presentation/content-music-detail'
import { fetchRelatedRecommendations } from '../../features/recommendation/api/related-content'

async function fetchCanonicalMusicDetail(id: string, options: FetchArticleDetailOptions = {}) {
  const article = await fetchContentArticle(id, { baseURL: options.apiBase, signal: options.signal })
  return mapContentArticleToMusicDetail(article)
}

async function fetchCanonicalMusicComments(id: string, options: FetchArticleDetailOptions = {}) {
  return (await fetchArticleComments(id, {
    apiBase: options.apiBase,
    authToken: options.authToken,
    signal: options.signal
  })).items
}

async function fetchCanonicalMusicRecommendations(id: string, options: FetchArticleDetailOptions = {}) {
  return fetchRelatedRecommendations(id, { apiBase: options.apiBase, signal: options.signal })
}

export interface UseMusicDetailOptions extends Omit<FetchArticleDetailOptions, 'fetcher'> {
  fetcher?: (id: string, options?: FetchArticleDetailOptions) => Promise<MusicDetailDTO>
  commentsFetcher?: (id: string, options?: FetchArticleDetailOptions) => Promise<ArticleCommentView[]>
  recommendationsFetcher?: (id: string, options?: FetchArticleDetailOptions) => Promise<ContentRecommendationItem[]>
  initialDetail?: MusicDetailDTO | Ref<MusicDetailDTO | null | undefined>
  autoLoadOnIdChange?: boolean
  viewerKey?: Ref<string>
}

export function useMusicDetail(id: string | Ref<string>, options: UseMusicDetailOptions = {}) {
  const { detail, pending, error, loaded, load, loadDeferred, deferredPending } = useContentDetail<MusicDetailDTO, FetchArticleDetailOptions>(id, {
    fetcher: options.fetcher ?? fetchCanonicalMusicDetail,
    createEmpty: createEmptyMusicDetail,
    requestOptions: { apiBase: options.apiBase, authToken: options.authToken },
    initialDetail: options.initialDetail,
    autoLoadOnIdChange: options.autoLoadOnIdChange,
    viewerKey: options.viewerKey,
    mapLoadedDetail: value => ({ ...value, comments: [], recommendations: [] }),
    deferredSections: {
      comments: {
        fetcher: options.commentsFetcher ?? fetchCanonicalMusicComments,
        apply(value, comments: ArticleCommentView[]) { return { ...value, comments } }
      },
      recommendations: {
        fetcher: options.recommendationsFetcher ?? fetchCanonicalMusicRecommendations,
        apply(value, recommendations: ContentRecommendationItem[]) { return { ...value, recommendations } }
      }
    }
  })
  return { detail, pending, error, loaded, load, loadDeferred, commentsPending: deferredPending.comments!, recommendationsPending: deferredPending.recommendations! }
}
