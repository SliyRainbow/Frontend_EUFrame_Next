import type { ContentFeedItem, ContentFeedPreview } from './content-feed'
import { normalizeId } from '../../../utils/id'
import { safeImageUrl } from '../../../utils/safe-url'

/** 搜索、作者作品和公开收藏共用的作品摘要，对应后端 ContentSearchView.Item。 */
export interface ContentSummary {
  id: string
  authorId: string
  authorNickname: string | null
  authorAvatar: string | null
  title: string
  summary: string | null
  coverUrl: string | null
  type: ContentFeedItem['type']
  rating: 'GENERAL' | 'TEEN' | 'MATURE' | 'ADULT'
  tags: string[]
  viewCount: number
  likeCount: number
  createdAt: string
  updatedAt: string
  coverWidth?: number | null
  coverHeight?: number | null
  preview?: ContentFeedPreview | null
  commentCount?: number
  favoriteCount?: number
  publishedAt?: string | null
}

/** 将作品摘要转换为信息流模型，保留封面尺寸、统计和媒体预览。 */
export function mapContentSummaryToFeedItem(content: ContentSummary): ContentFeedItem {
  return {
    id: normalizeId(content.id, 'content id'),
    authorId: normalizeId(content.authorId, 'author id'),
    title: content.title,
    coverUrl: safeImageUrl(content.coverUrl),
    coverWidth: content.coverWidth ?? null,
    coverHeight: content.coverHeight ?? null,
    summary: content.summary,
    type: content.type,
    viewCount: content.viewCount,
    likeCount: content.likeCount,
    commentCount: content.commentCount ?? 0,
    favoriteCount: content.favoriteCount ?? 0,
    createdAt: content.publishedAt ?? content.createdAt,
    authorNickname: content.authorNickname ?? null,
    authorAvatar: safeImageUrl(content.authorAvatar),
    tags: content.tags,
    preview: content.preview ?? null
  }
}
