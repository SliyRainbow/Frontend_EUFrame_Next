import type { ContentFact } from './content-facts'
import type { ContentRecommendationItem } from '../../../types/content'
import type { ArticleActionView, ArticleAuthorView, ArticleCommentView } from './article-view'
import { createPlaceholderContentActions } from './article-view'
import type { DownloadResourceGroup } from './content-download'

/** 目录里的一章（只有已发布章节，按顺序）；publishedAt 已格式化为展示用日期 */
export interface LiteratureDetailChapter {
  id: string
  title: string
  wordCount: number
  publishedAt: string
}

/** 作品只有一章时，作品页直接展示的那一章（迁移来的单篇作品、短篇都是这样） */
export interface LiteratureInlineChapter {
  id: string
  title: string
  bodyHtml: string
}

export interface LiteratureDetailDTO {
  id: string
  type: 'LITERATURE'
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
  facts?: ContentFact[]
  coverUrl: string
  coverWidth?: number | null
  coverHeight?: number | null
  wordCount: number
  readingMinutes: number
  /** 目录：正文按章读取，只有一章时详情页直接展示这一章 */
  chapters: LiteratureDetailChapter[]
  /** 最近一章的发布日期（已格式化），没有章节时为空串 */
  latestChapterAt: string
  /** 只有一章时由页面另取的正文；多章作品为 null，读者从目录进入章节页 */
  inlineChapter: LiteratureInlineChapter | null
  author: ArticleAuthorView
  actions: ArticleActionView[]
  comments: ArticleCommentView[]
  recommendations: ContentRecommendationItem[]
  downloadGroups?: DownloadResourceGroup[]
}

export function createEmptyLiteratureDetail(id: string): LiteratureDetailDTO {
  return {
    id, type: 'LITERATURE', title: '', summary: '', bodyHtml: '', publishedAt: '',
    views: '', likes: '', commentCount: 0, liked: false, collected: false, tags: [], coverUrl: '', wordCount: 0,
    readingMinutes: 0, chapters: [], latestChapterAt: '', inlineChapter: null,
    author: { id: '', nickname: '', level: 1, bio: '', avatarUrl: '', coverUrl: '', followed: false, stats: [] },
    actions: createPlaceholderContentActions(), comments: [], recommendations: []
  }
}
