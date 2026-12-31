import { requestNoContent, buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import { mapContentFeedItem, type ApiFeedItem } from '../../content/api/feed'
import {
  VIEW_HISTORY_MAX_KEYWORD_LENGTH,
  type ViewHistoryEntry,
  type ViewHistoryPage,
  type ViewHistoryQuery
} from '../model/recommendation'

/**
 * 自己的浏览历史。整组接口要求登录；路径里没有用户 id——别人的历史没有任何读法。
 *
 *   PUT    /api/v1/me/history/{articleId}                     -> { recorded }   详情页停留满几秒后上报，重复上报只刷新时间
 *   GET    /api/v1/me/history?cursor&size&type&keyword        -> { entries, nextCursor, hasMore, hasStoredEntries }
 *   DELETE /api/v1/me/history/{articleId}                     删一条
 *   DELETE /api/v1/me/history                                 -> { removed }    清空
 */
const BASE_PATH = '/api/v1/me/history'

interface ApiViewHistoryPage {
  entries: Array<{ viewedAt: string, content: ApiFeedItem | null }> | null
  nextCursor: string | null
  hasMore: boolean
  hasStoredEntries?: boolean
}

export interface ViewHistoryRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

function articlePath(articleId: ApiId): string {
  return `${BASE_PATH}/${encodeURIComponent(normalizeId(articleId, 'article id'))}`
}

function normalizeHistoryType(type: ViewHistoryQuery['type']): string | undefined {
  const normalized = type?.trim().toUpperCase()
  if (!normalized || normalized === 'ALL') return undefined
  return normalized
}

function normalizeHistoryKeyword(keyword: ViewHistoryQuery['keyword']): string | undefined {
  const normalized = keyword?.trim().slice(0, VIEW_HISTORY_MAX_KEYWORD_LENGTH)
  return normalized || undefined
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
  request: ViewHistoryQuery = {},
  options: ViewHistoryRequestOptions = {}
): Promise<ViewHistoryPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<ApiViewHistoryPage>(BASE_PATH, buildOptions({
      apiBase: options.apiBase,
      query: {
        cursor: request.cursor ?? undefined,
        size: request.size,
        type: normalizeHistoryType(request.type),
        keyword: normalizeHistoryKeyword(request.keyword)
      },
      signal: options.signal
    })),
    'api.recommendation.fetchViewHistory'
  )
  return {
    entries: (page?.entries ?? [])
      .filter((entry): entry is { viewedAt: string, content: ApiFeedItem } => Boolean(entry?.content))
      .map((entry): ViewHistoryEntry => ({ viewedAt: entry.viewedAt, content: mapContentFeedItem(entry.content) })),
    nextCursor: page?.nextCursor ?? null,
    hasMore: Boolean(page?.hasMore),
    hasStoredEntries: page?.hasStoredEntries ?? Boolean(page?.entries?.length || page?.hasMore)
  }
}

export async function removeViewHistoryEntry(articleId: ApiId, options: ViewHistoryRequestOptions = {}): Promise<void> {
  await requestNoContent(articlePath(articleId), { ...options, method: 'DELETE' }, 'api.recommendation.removeViewHistoryEntry')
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
