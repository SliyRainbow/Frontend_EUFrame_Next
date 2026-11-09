import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import { mapContentFeedItem, type ApiFeedItem } from '../../content/api/content-feed'
import type { ViewHistoryEntry, ViewHistoryPage } from '../model/recommendation'

/**
 * 自己的浏览历史。整组接口要求登录；路径里没有用户 id——别人的历史没有任何读法。
 *
 *   PUT    /api/view-history/{articleId}   -> { recorded }   详情页停留满几秒后上报，重复上报只刷新时间
 *   GET    /api/view-history?cursor&size   -> { entries, nextCursor, hasMore }
 *   DELETE /api/view-history/{articleId}   删一条
 *   DELETE /api/view-history               -> { removed }    清空
 */
const BASE_PATH = '/api/view-history'

interface ApiViewHistoryPage {
  entries: Array<{ viewedAt: string; content: ApiFeedItem | null }> | null
  nextCursor: string | null
  hasMore: boolean
}

export interface ViewHistoryRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

function articlePath(articleId: ApiId): string {
  return `${BASE_PATH}/${encodeURIComponent(normalizeId(articleId, 'article id'))}`
}

/** @returns 是否记下了（关掉了历史记录、或作品看不到时为 false） */
export async function recordArticleView(articleId: ApiId, options: ViewHistoryRequestOptions = {}): Promise<boolean> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(
    () => fetcher<{ recorded: boolean }>(articlePath(articleId), buildOptions({
      apiBase: options.apiBase, method: 'PUT', signal: options.signal
    })),
    'api.recommendation.recordArticleView',
    // 看够时长后自动上报，不是他的操作：失败不打扰他
    { silent: true }
  )
  return Boolean(result?.recorded)
}

export async function fetchViewHistory(
  request: { cursor?: string | null, size?: number } = {},
  options: ViewHistoryRequestOptions = {}
): Promise<ViewHistoryPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<ApiViewHistoryPage>(BASE_PATH, buildOptions({
      apiBase: options.apiBase,
      query: { cursor: request.cursor ?? undefined, size: request.size },
      signal: options.signal
    })),
    'api.recommendation.fetchViewHistory'
  )
  return {
    entries: (page?.entries ?? [])
      .filter((entry): entry is { viewedAt: string; content: ApiFeedItem } => Boolean(entry?.content))
      .map((entry): ViewHistoryEntry => ({ viewedAt: entry.viewedAt, content: mapContentFeedItem(entry.content) })),
    nextCursor: page?.nextCursor ?? null,
    hasMore: Boolean(page?.hasMore)
  }
}

export async function removeViewHistoryEntry(articleId: ApiId, options: ViewHistoryRequestOptions = {}): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<null>(articlePath(articleId), buildOptions({ apiBase: options.apiBase, method: 'DELETE', signal: options.signal })),
    'api.recommendation.removeViewHistoryEntry'
  )
}

/** @returns 删掉了几条 */
export async function clearViewHistory(options: ViewHistoryRequestOptions = {}): Promise<number> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(
    () => fetcher<{ removed: number }>(BASE_PATH, buildOptions({ apiBase: options.apiBase, method: 'DELETE', signal: options.signal })),
    'api.recommendation.clearViewHistory'
  )
  return Math.max(0, Number(result?.removed) || 0)
}
