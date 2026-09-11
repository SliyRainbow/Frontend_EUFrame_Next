export type ArticleDetailRouteFallback = 'none' | 'channel'

export interface CreatorWorkRouteSource {
  id: string | number
  type: string
  status: string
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

/** Resolve a creator work without exposing review-only or archived content. */
export function resolveCreatorWorkRoute(work: CreatorWorkRouteSource): string | null {
  const status = work.status.trim().toUpperCase()
  if (status === 'DRAFT' || status === 'REJECTED') {
    const id = String(work.id).trim()
    return id ? `/creator/${encodeURIComponent(id)}` : null
  }
  if (status !== 'PUBLISHED') return null
  return resolveArticleDetailRoute(work.type, work.id)
}
