import type { ContentArticleDetail } from '../model/article'
import type { ArticleActionView, ArticleAuthorView } from '../api/articleDetail'
import { CONTENT_ACTION_DESCRIPTORS } from '../model/articleView'
import { isEnglishLocale } from '../../../utils/locale'
import { formatCompactCount, formatDurationMilliseconds } from './formatters'

const EN_ACTION_LABELS: Readonly<Record<string, string>> = {
  like: 'Like',
  favorite: 'Save',
  comment: 'Comment',
  share: 'Share',
  download: 'Download'
}

export function formatContentCount(value: number, locale = 'zh-CN'): string {
  return formatCompactCount(Math.max(0, value), locale)
}

export function formatContentDate(value: string | null): string {
  return value ? value.split('T')[0]?.replace(/-/g, '/') ?? value : ''
}

export function formatMediaDuration(milliseconds: number | null): string {
  return formatDurationMilliseconds(milliseconds, '00:00')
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
