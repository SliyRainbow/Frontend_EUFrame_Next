import type { ContentRecommendationItem } from '../../../types/content'
import type { ApiResult } from '../../../services/http'
import type { ArticleActionView, ArticleAuthorView, ArticleCommentView } from '../api/article-detail'
import type { ArticleTaxonomyTerm } from './content-article'
import type { DownloadResourceGroup } from './content-download'

export interface VideoPlayerDTO {
  provider: 'artplayer'
  sourceUrl: string
  posterUrl: string
  duration: string
  danmakuCount: number
}

export type VideoAuthorDTO = ArticleAuthorView

export interface VideoEpisodeDTO {
  id: string
  title: string
  duration: string
  active: boolean
  sourceUrl?: string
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
  taxonomy?: ArticleTaxonomyTerm[]
  player: VideoPlayerDTO
  author: VideoAuthorDTO
  actions: ArticleActionView[]
  episodes: VideoEpisodeDTO[]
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
    player: { provider: 'artplayer', sourceUrl: '', posterUrl: '', duration: '00:00', danmakuCount: 0 },
    author: { id: '', nickname: '', level: 1, bio: '', avatarUrl: '', coverUrl: '', followed: false, stats: [] },
    actions: [
      { key: 'like', label: '点赞', icon: 'i-lucide-thumbs-up', countable: true, toggle: true },
      { key: 'favorite', label: '收藏', icon: 'i-lucide-star', countable: true, toggle: true },
      { key: 'comment', label: '评论', icon: 'i-lucide-message-square', countable: true },
      { key: 'share', label: '分享', icon: 'i-lucide-share-2' }
    ],
    episodes: [], recommendations: [], comments: [], danmaku: [], promotionImageUrl: ''
  }
}

export function createVideoDetailPrototype(id: string): VideoDetailDTO {
  return {
    id,
    type: 'VIDEO',
    title: '【马图记忆独家/教程】入门级教学：乌妈教你画小马！',
    publishedAt: '2025/9/6', views: '528', likes: '22', liked: false, collected: false,
    description: '【马图记忆独家/教程】入门级教学：乌妈教你画小马！本页为视频内页原型，播放器区域预留 Artplayer 与弹幕能力。',
    tags: ['VIDEO', '绘画教程', '小马', '入门教学'],
    player: { provider: 'artplayer', sourceUrl: '/prototype/video-detail/demo.mp4', posterUrl: '/prototype/video-detail/poster.svg', duration: '05:24', danmakuCount: 1 },
    author: {
      id: 'exist', nickname: 'Exist', level: 1, bio: '该用户还没有填写简介~',
      avatarUrl: '/prototype/video-detail/author-avatar.svg', coverUrl: '/prototype/video-detail/author-cover.svg', followed: false,
      stats: [{ label: '视频', value: '558' }, { label: '关注', value: '0' }, { label: '粉丝', value: '2.8k' }]
    },
    actions: [
      { key: 'like', label: '点赞', icon: 'i-lucide-thumbs-up', count: '22', countable: true, toggle: true },
      { key: 'favorite', label: '收藏', icon: 'i-lucide-star', count: '5', countable: true, toggle: true },
      { key: 'comment', label: '评论', icon: 'i-lucide-message-square', count: '1', countable: true },
      { key: 'share', label: '分享', icon: 'i-lucide-share-2' }
    ],
    episodes: [
      { id: 'ep-1', title: '头的画法', duration: '12:45', active: true },
      { id: 'ep-2', title: '身体画法', duration: '12:45', active: false },
      { id: 'ep-3', title: '鬃毛画法', duration: '12:45', active: false },
      { id: 'ep-4', title: '翅膀画法', duration: '12:45', active: false },
      { id: 'ep-5', title: '其他细节和补充', duration: '12:45', active: false }
    ],
    recommendations: [
      { id: 'rec-1', type: 'VIDEO', title: '【自制同人】凝彩全主剧阵：织色火焰', subtitle: '用户1', views: '135', duration: '03:30', coverUrl: '/prototype/video-detail/recommendation-1.svg' },
      { id: 'rec-2', type: 'VIDEO', title: '当小马遇上口袋妖怪', subtitle: '用户16', views: '163', duration: '04:12', coverUrl: '/prototype/video-detail/recommendation-2.svg' },
      { id: 'rec-3', type: 'VIDEO', title: '让瑞瑞开始吧', subtitle: '用户', views: '230', duration: '02:48', coverUrl: '/prototype/video-detail/recommendation-3.svg' },
      { id: 'rec-4', type: 'VIDEO', title: 'Fluttershy 的秘密森林', subtitle: '用户3', views: '275', duration: '05:20', coverUrl: '/prototype/video-detail/recommendation-4.svg' },
      { id: 'rec-5', type: 'VIDEO', title: '20 Percent Cooler! 经典片段', subtitle: '用户9', views: '308', duration: '01:56', coverUrl: '/prototype/video-detail/recommendation-5.svg' }
    ],
    comments: [{ id: 'comment-1', userId: '', author: 'User_JessDoodaa', avatarUrl: '/prototype/video-detail/comment-avatar.svg', content: '弓弓弓弓了 弓弓弓弓', postedAt: '03/19 18:25', likes: 0, isLiked: false, children: [] }],
    danmaku: [{ text: '弓弓弓弓了 弓弓弓弓', time: 5, color: '#FFFFFF', mode: 0 }],
    promotionImageUrl: '/prototype/video-detail/promotion.svg'
  }
}

export async function fetchVideoDetailPrototype(id: string): Promise<VideoDetailDTO> {
  return createVideoDetailPrototype(id)
}
