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
 * 解析作品详情页或分区落地页规范路由，供内容流、搜索、互动与消息通知跨模块无循环复用。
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

/** 解析创作者编辑器路由。 */
export function resolveCreatorEditRoute(work: Pick<CreatorWorkRouteSource, 'id'>): string | null {
  const id = String(work.id).trim()
  return id ? `/creator/${encodeURIComponent(id)}` : null
}

/** 解析创作者中心作品点击目标路由：无待处理修订稿的已发布作品进入公开详情页，其余进入编辑器。 */
export function resolveCreatorWorkRoute(work: CreatorWorkRouteSource): string | null {
  const status = work.status.trim().toUpperCase()
  if (status === 'PUBLISHED' && !work.revisionStatus) return resolveArticleDetailRoute(work.type, work.id)
  return resolveCreatorEditRoute(work)
}
