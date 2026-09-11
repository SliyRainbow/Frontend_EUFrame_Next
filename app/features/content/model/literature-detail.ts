import type { ArticleActionView, ArticleAuthorView, ArticleCommentView } from '../api/article-detail'
import type { DownloadResourceGroup } from './content-download'

export interface LiteratureDetailDTO {
  id: string
  type: 'LITERATURE'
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
  wordCount: number
  readingMinutes: number
  author: ArticleAuthorView
  actions: ArticleActionView[]
  comments: ArticleCommentView[]
  downloadGroups?: DownloadResourceGroup[]
}

export function createEmptyLiteratureDetail(id: string): LiteratureDetailDTO {
  return {
    id, type: 'LITERATURE', title: '', summary: '', bodyHtml: '', publishedAt: '', updatedAt: '',
    views: '', likes: '', commentCount: 0, liked: false, collected: false, tags: [], coverUrl: '', wordCount: 0,
    readingMinutes: 0,
    author: { id: '', nickname: '', level: 1, bio: '', avatarUrl: '', coverUrl: '', followed: false, stats: [] },
    actions: [], comments: []
  }
}
