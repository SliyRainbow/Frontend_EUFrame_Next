import type { ContentRecommendationItem } from '../../../types/content'
import type { ArticleActionView, ArticleAuthorView, ArticleCommentView } from './articleView'
import { createPlaceholderContentActions } from './articleView'
import type { ArticleTaxonomyTerm } from './article'
import type { DownloadResourceGroup } from './download'

export interface GalleryImageView {
  id: string
  position: number
  title: string
  caption: string
  altText: string
  sourceUrl: string
  thumbnailUrl: string
  /** 展示文件的尺寸；未提供时沿用原图尺寸，null 表示尺寸未知。 */
  thumbnailWidth?: number | null
  thumbnailHeight?: number | null
  width: number | null
  height: number | null
}

export interface GalleryDetailDTO {
  id: string
  type: 'GALLERY'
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
  layoutStyle: 'MASONRY' | 'GRID' | 'SLIDESHOW'
  images: GalleryImageView[]
  author: ArticleAuthorView
  actions: ArticleActionView[]
  comments: ArticleCommentView[]
  recommendations: ContentRecommendationItem[]
  downloadGroups?: DownloadResourceGroup[]
}

export function createEmptyGalleryDetail(id: string): GalleryDetailDTO {
  return {
    id, type: 'GALLERY', title: '', summary: '', bodyHtml: '', publishedAt: '', views: '', likes: '',
    commentCount: 0, liked: false, collected: false, tags: [], coverUrl: '', layoutStyle: 'MASONRY', images: [],
    author: { id: '', nickname: '', level: 1, bio: '', avatarUrl: '', coverUrl: '', followed: false, stats: [] },
    actions: createPlaceholderContentActions(), comments: [], recommendations: []
  }
}
