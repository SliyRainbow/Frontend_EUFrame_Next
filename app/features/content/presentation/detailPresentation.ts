import type { ContentArticleDetail } from '../model/article'
import type { ArticleActionView, ArticleAuthorView } from '../api/articleDetail'
import { CONTENT_ACTION_DESCRIPTORS } from '../model/articleView'

function isEnglishLocale(locale?: string): boolean {
  return Boolean(locale && locale.toLowerCase().startsWith('en'))
}

const EN_ACTION_LABELS: Readonly<Record<string, string>> = {
  like: 'Like',
  favorite: 'Save',
  comment: 'Comment',
  share: 'Share',
  download: 'Download'
}

export function formatContentCount(value: number, locale = 'zh-CN'): string {
  const safe = Math.max(0, value)
  if (isEnglishLocale(locale)) {
    if (safe >= 1_000_000) return `${(safe / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
    if (safe >= 1_000) return `${(safe / 1_000).toFixed(1).replace(/\.0$/, '')}K`
    return String(safe)
  }
  return safe >= 10000 ? `${(safe / 10000).toFixed(1)}万` : String(safe)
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

export function mapContentAuthor(article: ContentArticleDetail, locale = 'zh-CN'): ArticleAuthorView {
  return {
    id: article.author?.id ?? article.authorId,
    nickname: article.author?.displayName ?? (isEnglishLocale(locale) ? 'Unknown user' : '未知用户'),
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
export function buildContentActions(article: ContentArticleDetail, downloadable = false, locale = 'zh-CN'): ArticleActionView[] {
  const isEn = isEnglishLocale(locale)
  const counts: Record<string, number> = {
    like: article.stats.likes,
    favorite: article.stats.favorites,
    comment: article.stats.comments
  }
  return [
    ...CONTENT_ACTION_DESCRIPTORS.map((action) => {
      const count = counts[action.key]
      const label = isEn ? (EN_ACTION_LABELS[action.key] ?? action.label) : action.label
      return count === undefined
        ? { ...action, label }
        : { ...action, label, count: formatContentCount(count, locale) }
    }),
    // 下载只在真有可下载资源时出现：文学的正文导出属后端 P1，无资源时不给误导性入口。
    ...(downloadable ? [{ key: 'download', label: isEn ? EN_ACTION_LABELS.download! : '下载', icon: 'i-lucide-download' }] : [])
  ]
}
