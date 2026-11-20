import type { ContentArticleDetail } from '../model/content-article'
import type { ArticleActionView, ArticleAuthorView } from '../api/article-detail'
import { CONTENT_ACTION_DESCRIPTORS } from '../model/article-view'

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

/**
 * 在共用动作描述符之上补计数。描述符是唯一来源（见 model/article-view），
 * 首屏占位与这里落地的动作因此不会出现集合或图标不一致。
 */
export function buildContentActions(article: ContentArticleDetail, downloadable = false): ArticleActionView[] {
  const counts: Record<string, number> = {
    like: article.stats.likes,
    favorite: article.stats.favorites,
    comment: article.stats.comments
  }
  return [
    ...CONTENT_ACTION_DESCRIPTORS.map((action) => {
      const count = counts[action.key]
      return count === undefined ? { ...action } : { ...action, count: formatContentCount(count) }
    }),
    // 下载只在真有可下载资源时出现：文学的正文导出属后端 P1，无资源时不给误导性入口。
    ...(downloadable ? [{ key: 'download', label: '下载', icon: 'i-lucide-download' }] : [])
  ]
}
