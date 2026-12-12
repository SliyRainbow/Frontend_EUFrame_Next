import type { ContentRecommendationItem } from '../../../types/content'
import type { ArticleActionView, ArticleAuthorView, ArticleCommentView } from './articleView'
import { createPlaceholderContentActions } from './articleView'
import type { DownloadResourceGroup } from './download'
import type { ArticleTaxonomyTerm } from './article'

export interface GamePackageView {
  id: string
  /** 下载时换取受控下载地址用 */
  assetId: string
  label: string
  platform: string
  architecture: string
  url: string
  mimeType: string
  byteSize: number
  /** 资源包登记的文件名。 */
  fileName: string
}

/** 网盘链接：完整地址与提取码不在详情里，登录后按 id 换取 */
export interface GameDownloadLinkView {
  id: string
  label: string
  platform: string
  host: string
}

export interface GameReleaseView {
  id: string
  /** 空串表示未标注版本 */
  versionName: string
  releaseDate: string
  notes: string
  packages: GamePackageView[]
  links: GameDownloadLinkView[]
}

export interface GameShowcaseItemView {
  id: string
  assetId: string
  kind: 'video' | 'image'
  url: string
  mimeType: string
  label: string
  width: number | null
  height: number | null
  durationMs: number | null
  posterUrl?: string
  isCover?: boolean
}

export interface GameDetailView {
  id: string
  type: 'GAME'
  title: string
  summary: string
  bodyHtml: string
  publishedAt: string
  views: string
  likes: string
  commentCount: number
  liked: boolean
  collected: boolean
  tags: string[]
  taxonomy?: ArticleTaxonomyTerm[]
  coverUrl: string
  coverWidth?: number | null
  coverHeight?: number | null
  media: GameShowcaseItemView[]
  developer: string
  engine: string
  releaseDate: string
  releases: GameReleaseView[]
  author: ArticleAuthorView
  actions: ArticleActionView[]
  comments: ArticleCommentView[]
  recommendations: ContentRecommendationItem[]
  downloadGroups?: DownloadResourceGroup[]
}

export function createEmptyGameDetail(id: string): GameDetailView {
  return {
    id, type: 'GAME', title: '', summary: '', bodyHtml: '', publishedAt: '',
    views: '', likes: '', commentCount: 0, liked: false, collected: false, tags: [], taxonomy: [], coverUrl: '',
    media: [],
    developer: '', engine: '', releaseDate: '', releases: [],
    author: { id: '', nickname: '', level: 1, bio: '', avatarUrl: '', coverUrl: '', followed: false, stats: [] },
    actions: createPlaceholderContentActions(), comments: [], recommendations: []
  }
}
