import type { ArticleActionView, ArticleAuthorView, ArticleCommentView } from '../api/article-detail'
import type { DownloadResourceGroup } from './content-download'

export interface GamePackageView {
  id: string
  platform: string
  architecture: string
  versionName: string
  url: string
  mimeType: string
  byteSize: number
  fileName: string
}

export interface GameDetailDTO {
  id: string
  type: 'GAME'
  title: string
  summary: string
  bodyHtml: string
  publishedAt: string
  updatedAt: string
  views: string
  likes: string
  commentCount: number
  liked: boolean
  collected: boolean
  tags: string[]
  coverUrl: string
  developer: string
  engine: string
  releaseDate: string
  packages: GamePackageView[]
  author: ArticleAuthorView
  actions: ArticleActionView[]
  comments: ArticleCommentView[]
  downloadGroups?: DownloadResourceGroup[]
}

export function createEmptyGameDetail(id: string): GameDetailDTO {
  return {
    id, type: 'GAME', title: '', summary: '', bodyHtml: '', publishedAt: '', updatedAt: '',
    views: '', likes: '', commentCount: 0, liked: false, collected: false, tags: [], coverUrl: '',
    developer: '', engine: '', releaseDate: '', packages: [],
    author: { id: '', nickname: '', level: 1, bio: '', avatarUrl: '', coverUrl: '', followed: false, stats: [] },
    actions: [], comments: []
  }
}
