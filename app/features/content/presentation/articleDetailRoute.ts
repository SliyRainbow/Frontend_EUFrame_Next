export type ArticleDetailRouteFallback = 'none' | 'channel'

export interface CreatorWorkRouteSource {
  id: string | number
  type: string
  status: string
  /** 已发布作品修订稿的状态，没有修订稿时为空 */
  revisionStatus?: string | null
}

const DETAIL_ROUTE_BASE: Readonly<Record<string, string>> = {
  VIDEO: '/video',
  MUSIC: '/music',
  LITERATURE: '/literature',
  GAME: '/games',
  GALLERY: '/gallery'
}

const CHANNEL_ROUTE: Readonly<Record<string, string>> = {
  VIDEO: '/video',
  MUSIC: '/music',
  GAME: '/games',
  GALLERY: '/gallery',
  LITERATURE: '/literature',
  POST: '/community',
  PRODUCT: '/market'
}

/**
 * Resolve the canonical destination for a content card/comment.
 * Only implemented content types have detail pages. Other types are deliberately kept
 * off those routes and may optionally fall back to their channel landing page.
 */
export function resolveArticleDetailRoute(
  type: string | null | undefined,
  id: string | number | null | undefined,
  fallback: ArticleDetailRouteFallback = 'none'
): string | null {
  const normalizedType = type?.trim().toUpperCase() ?? ''
  const detailBase = DETAIL_ROUTE_BASE[normalizedType]
  if (detailBase && id !== null && id !== undefined && String(id).trim()) {
    return `${detailBase}/${encodeURIComponent(String(id))}`
  }
  return fallback === 'channel' ? CHANNEL_ROUTE[normalizedType] ?? null : null
}

/** 作品的编辑器：任何状态的作品都能改（已发布的作品改的是修订稿） */
export function resolveCreatorEditRoute(work: Pick<CreatorWorkRouteSource, 'id'>): string | null {
  const id = String(work.id).trim()
  return id ? `/creator/${encodeURIComponent(id)}` : null
}

/**
 * 创作中心里点一个作品去哪：已发布、没有待处理修订稿的去作品页看效果，其余（草稿、审核中、被退回、有修订稿）进编辑器。
 */
export function resolveCreatorWorkRoute(work: CreatorWorkRouteSource): string | null {
  const status = work.status.trim().toUpperCase()
  if (status === 'PUBLISHED' && !work.revisionStatus) return resolveArticleDetailRoute(work.type, work.id)
  return resolveCreatorEditRoute(work)
}
