export type ArticleDetailRouteFallback = 'none' | 'channel'

const DETAIL_ROUTE_BASE: Readonly<Record<string, string>> = {
  VIDEO: '/video',
  MUSIC: '/music'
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
 * Only VIDEO and MUSIC have detail pages. Other types are deliberately kept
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
