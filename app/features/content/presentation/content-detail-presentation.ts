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

/** A total is meaningful only when every playable item's duration is known. */
export function totalMediaDuration(sources: ReadonlyArray<{ durationMs: number | null }>): string {
  if (!sources.length || sources.some(source => source.durationMs == null || !Number.isFinite(source.durationMs) || source.durationMs <= 0)) return ''
  return formatMediaDuration(sources.reduce((sum, source) => sum + source.durationMs!, 0))
}

const IMAGE_SOURCE = /<img\b[^>]*?\ssrc\s*=\s*(["'])(.*?)\1/gi

/** 比较图片是不是同一张：只看路径（解码、不分大小写），不看站点、查询串与 CDN 处理后缀（`…jpg@1256w_942h_web.webp`） */
function imagePathKey(url: string): string {
  try {
    return decodeURIComponent(new URL(url, 'https://image.invalid').pathname).replace(/@[^/]*$/, '').toLowerCase()
  } catch {
    return ''
  }
}

/**
 * 正文里是否已经有这张图。老站的正文常把题图再嵌一遍，详情页据此决定标题下还要不要另放封面，
 * 免得同一张图上下连着出现两次。
 */
export function htmlContainsImage(imageUrl: string, ...htmlParts: Array<string | null | undefined>): boolean {
  const key = imagePathKey(imageUrl)
  if (!key || key === '/') return false
  return htmlParts.some(html => [...(html ?? '').matchAll(IMAGE_SOURCE)].some(match => imagePathKey(match[2] ?? '') === key))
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
