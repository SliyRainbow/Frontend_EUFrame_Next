import type { ContentArticleDetail } from '../model/content-article'
import type { ArticleActionView, ArticleAuthorView } from '../api/article-detail'

export function formatContentCount(value: number): string {
  return value >= 10000 ? `${(value / 10000).toFixed(1)}万` : String(Math.max(0, value))
}

export function formatContentDate(value: string | null): string {
  return value ? value.split('T')[0]?.replace(/-/g, '/') ?? value : ''
}

export function formatMediaDuration(milliseconds: number | null): string {
  if (milliseconds == null || milliseconds < 0) return '00:00'
  const total = Math.floor(milliseconds / 1000)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  return hours > 0
    ? `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    : `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

export function mapContentAuthor(article: ContentArticleDetail): ArticleAuthorView {
  return {
    id: article.author?.id ?? article.authorId,
    nickname: article.author?.displayName ?? '未知用户',
    level: 1,
    bio: '',
    avatarUrl: article.author?.avatarUrl ?? '',
    coverUrl: '',
    followed: false,
    stats: []
  }
}

export function buildContentActions(article: ContentArticleDetail, downloadable = false): ArticleActionView[] {
  return [
    { key: 'like', label: '点赞', icon: 'i-lucide-thumbs-up', count: formatContentCount(article.stats.likes), countable: true, toggle: true },
    { key: 'favorite', label: '收藏', icon: 'i-lucide-star', count: formatContentCount(article.stats.favorites), countable: true, toggle: true },
    { key: 'comment', label: '评论', icon: 'i-lucide-message-square', count: formatContentCount(article.stats.comments), countable: true },
    { key: 'share', label: '分享', icon: 'i-lucide-share-2' },
    ...(downloadable ? [{ key: 'download', label: '下载', icon: 'i-lucide-download' }] : [])
  ]
}
