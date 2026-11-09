import type { ContentFact } from './content-facts'
import type { ContentRecommendationItem } from '../../../types/content'
import type { ApiResult } from '../../../services/http'
import type { ArticleActionView, ArticleAuthorView, ArticleCommentView } from './article-view'
import { createPlaceholderContentActions } from './article-view'
import type { ArticleTaxonomyTerm } from './content-article'
import type { DownloadResourceGroup } from './content-download'

/** 播放器能直接挂上的一条字幕：ArtPlayer 认 vtt、srt、ass（SSA 按 ass 解析） */
export interface VideoPlayerSubtitle {
  url: string
  type: 'vtt' | 'srt' | 'ass'
  label: string
}

export interface VideoPlayerDTO {
  provider: 'artplayer'
  sourceUrl: string
  posterUrl: string
  duration: string
  danmakuCount: number
  /** 第一条在开播时显示，其余在播放器设置里切换；TTML 等播放器放不了的不在这里（下载里仍有） */
  subtitles: VideoPlayerSubtitle[]
}

export type VideoAuthorDTO = ArticleAuthorView

export interface VideoEpisodeDTO {
  id: string
  title: string
  duration: string
  active: boolean
  sourceUrl?: string
  /** 切到这一集时播放器换上的海报与字幕 */
  posterUrl?: string
  subtitles?: VideoPlayerSubtitle[]
}

export type VideoCommentDTO = ArticleCommentView

export interface VideoDanmakuDTO {
  text: string
  time: number
  color: string
  mode: 0 | 1 | 2
}

export interface VideoDetailDTO {
  id: string
  type: 'VIDEO'
  title: string
  publishedAt: string
  views: string
  likes: string
  liked: boolean
  collected: boolean
  description: string
  tags: string[]
  facts?: ContentFact[]
  taxonomy?: ArticleTaxonomyTerm[]
  player: VideoPlayerDTO
  author: VideoAuthorDTO
  actions: ArticleActionView[]
  episodes: VideoEpisodeDTO[]
  totalDuration?: string
  recommendations: ContentRecommendationItem[]
  comments: VideoCommentDTO[]
  danmaku: VideoDanmakuDTO[]
  promotionImageUrl: string
  downloadGroups?: DownloadResourceGroup[]
}

export interface VideoDetailFetchOptions {
  baseURL?: string
  headers?: Record<string, string>
  credentials?: 'omit' | 'same-origin' | 'include'
  signal?: AbortSignal
}

export type VideoDetailFetcher = <T>(url: string, options?: VideoDetailFetchOptions) => Promise<ApiResult<T>>

export interface FetchVideoDetailOptions {
  apiBase?: string
  authToken?: string
  fetcher?: VideoDetailFetcher
  signal?: AbortSignal
}

export function createEmptyVideoDetail(id: string): VideoDetailDTO {
  return {
    id, type: 'VIDEO', title: '', publishedAt: '', views: '', likes: '', liked: false, collected: false,
    description: '', tags: [],
    player: { provider: 'artplayer', sourceUrl: '', posterUrl: '', duration: '00:00', danmakuCount: 0, subtitles: [] },
    author: { id: '', nickname: '', level: 1, bio: '', avatarUrl: '', coverUrl: '', followed: false, stats: [] },
    actions: createPlaceholderContentActions(),
    episodes: [], recommendations: [], comments: [], danmaku: [], promotionImageUrl: ''
  }
}
