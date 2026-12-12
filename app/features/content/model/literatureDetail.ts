import type { ContentRecommendationItem } from '../../../types/content'
import type { ArticleActionView, ArticleAuthorView, ArticleCommentView } from './articleView'
import { createPlaceholderContentActions } from './articleView'
import type { ArticleTaxonomyTerm } from './article'
import type { DownloadResourceGroup } from './download'

/** 目录里的一章（只有已发布章节，按顺序）；publishedAt 已格式化为展示用日期 */
export interface LiteratureDetailChapter {
  id: string
  title: string
  wordCount: number
  publishedAt: string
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
  taxonomy?: ArticleTaxonomyTerm[]
  coverUrl: string
  coverWidth?: number | null
  coverHeight?: number | null
  wordCount: number
  readingMinutes: number
  /** 导读页目录：单章与多章作品都通过章节页阅读正文。 */
  chapters: LiteratureDetailChapter[]
  /** 最近一章的发布日期（已格式化），没有章节时为空串 */
  latestChapterAt: string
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
    readingMinutes: 0, chapters: [], latestChapterAt: '',
    author: { id: '', nickname: '', level: 1, bio: '', avatarUrl: '', coverUrl: '', followed: false, stats: [] },
    actions: createPlaceholderContentActions(), comments: [], recommendations: []
  }
}
