import { articleCommentsSection, type CommentPagination } from './useArticleComments'
import type { Ref } from 'vue'
import { mergeArticleDetailBase, useContentDetail } from './useContentDetail'
import {
  createEmptyVideoDetail,
  type FetchVideoDetailOptions,
  type VideoDanmakuDTO,
  type VideoDetailDTO
} from '../../features/content/model/video-detail'
import type { ContentRecommendationItem } from '../../types/content'
import { fetchContentArticle } from '../../features/content/api/content-article'
import type { fetchArticleComments } from '../../features/content/api/article-actions'
import { fetchVideoEpisodeDanmaku } from '../../features/content/api/video-episode-danmaku'
import { mapContentArticleToVideoDetail } from '../../features/content/presentation/content-video-detail'
import { fetchRelatedRecommendations } from '../../features/recommendation/api/related-content'

async function fetchCanonicalVideoDetail(id: string, options: FetchVideoDetailOptions = {}) {
  const article = await fetchContentArticle(id, { baseURL: options.apiBase, signal: options.signal })
  return mapContentArticleToVideoDetail(article)
}

async function fetchCanonicalVideoDanmaku(id: string, options: FetchVideoDetailOptions = {}) {
  const article = await fetchContentArticle(id, { baseURL: options.apiBase, signal: options.signal })
  if (article.type !== 'VIDEO' || article.content.kind !== 'VIDEO') return []
  const episode = article.content.episodes[0]
  return episode ? fetchVideoEpisodeDanmaku(episode.id, { baseURL: options.apiBase, signal: options.signal }) : []
}

async function fetchCanonicalRecommendations(id: string, options: FetchVideoDetailOptions = {}) {
  return fetchRelatedRecommendations(id, { apiBase: options.apiBase, signal: options.signal })
}

export interface UseVideoDetailOptions extends Omit<FetchVideoDetailOptions, 'fetcher'> {
  fetcher?: (id: string, options?: FetchVideoDetailOptions) => Promise<VideoDetailDTO>
  danmakuFetcher?: (id: string, options?: FetchVideoDetailOptions) => Promise<VideoDanmakuDTO[]>
  commentsFetcher?: typeof fetchArticleComments
  commentPagination?: CommentPagination
  recommendationsFetcher?: (id: string, options?: FetchVideoDetailOptions) => Promise<ContentRecommendationItem[]>
  initialDetail?: VideoDetailDTO | Ref<VideoDetailDTO | null | undefined>
  autoLoadOnIdChange?: boolean
  viewerKey?: Ref<string>
}

export function useVideoDetail(id: string | Ref<string>, options: UseVideoDetailOptions = {}) {
  const { detail, pending, error, loaded, load, loadDeferred, deferredPending, deferredErrors, retrySection } = useContentDetail<VideoDetailDTO, FetchVideoDetailOptions>(id, {
    fetcher: options.fetcher ?? fetchCanonicalVideoDetail,
    createEmpty: createEmptyVideoDetail,
    requestOptions: { apiBase: options.apiBase, authToken: options.authToken },
    initialDetail: options.initialDetail,
    autoLoadOnIdChange: options.autoLoadOnIdChange,
    viewerKey: options.viewerKey,
    mergeBase: mergeArticleDetailBase,
    mapLoadedDetail: value => ({ ...value, danmaku: [], comments: [], recommendations: [], player: { ...value.player, danmakuCount: 0 } }),
    deferredSections: {
      danmaku: {
        fetcher: options.danmakuFetcher ?? fetchCanonicalVideoDanmaku,
        apply(value, danmaku: VideoDanmakuDTO[]) { return { ...value, danmaku, player: { ...value.player, danmakuCount: danmaku.length } } }
      },
      comments: articleCommentsSection<VideoDetailDTO>(options.commentPagination, options.commentsFetcher),
      recommendations: {
        fetcher: options.recommendationsFetcher ?? fetchCanonicalRecommendations,
        apply(value, recommendations: ContentRecommendationItem[]) { return { ...value, recommendations } }
      }
    }
  })
  return {
    commentsError: deferredErrors.comments!, recommendationsError: deferredErrors.recommendations!, retrySection, detail, pending, error, loaded, load, loadDeferred, danmakuPending: deferredPending.danmaku!, commentsPending: deferredPending.comments!, recommendationsPending: deferredPending.recommendations! }
}
