import { buildOptions, getDefaultFetcher, unwrap, type Fetcher, type SpringPage } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'

export const CREATOR_CONTENT_TYPES = ['VIDEO', 'MUSIC', 'LITERATURE', 'GALLERY', 'GAME'] as const
export type CreatorContentType = (typeof CREATOR_CONTENT_TYPES)[number]

export const CREATOR_WORK_STATUSES = ['DRAFT', 'IN_REVIEW', 'REJECTED', 'PUBLISHED', 'ARCHIVED'] as const
export type CreatorWorkStatus = (typeof CREATOR_WORK_STATUSES)[number]
export type CreatorWorksSort = 'UPDATED' | 'VIEWS' | 'LIKES'

export interface CreatorWorkItem {
  id: string
  type: CreatorContentType
  status: CreatorWorkStatus
  title: string
  summary: string | null
  /** 作品有效封面地址；未配置封面且无子项回退图时为 null */
  coverUrl: string | null
  updatedAt: string
  createdAt: string
  views: number
  likes: number
  comments: number
  favorites: number
  /** 作品当前的版本号：直接在列表里删除时带上 */
  version: number
  /** 已发布作品修订稿的状态，没有修订稿时为 null */
  revisionStatus: CreatorRevisionStatus | null
}

export type CreatorRevisionStatus = 'DRAFT' | 'IN_REVIEW' | 'REJECTED'

export type CreatorStatusCounts = Record<CreatorWorkStatus, number>
export type CreatorPublishedByType = Record<CreatorContentType, number>

export interface CreatorMetricTotals {
  totalViews: number
  totalLikes: number
  totalComments: number
  totalFavorites: number
  totalWorks: number
}

export interface CreatorDashboard {
  statusCounts: CreatorStatusCounts
  publishedByType: CreatorPublishedByType
  totals: CreatorMetricTotals
  pendingItems: CreatorWorkItem[]
  recentItems: CreatorWorkItem[]
  topItems: CreatorWorkItem[]
  generatedAt: string
}

interface ApiCreatorWorkItem extends Omit<CreatorWorkItem, 'id' | 'coverUrl'> {
  id: ApiId
  coverUrl?: string | null
}

interface ApiCreatorDashboard extends Omit<CreatorDashboard, 'pendingItems' | 'recentItems' | 'topItems'> {
  pendingItems: ApiCreatorWorkItem[]
  recentItems: ApiCreatorWorkItem[]
  topItems: ApiCreatorWorkItem[]
}

export const CREATOR_WORKS_BATCH_LIMIT = 50
export const CREATOR_WORKS_KEYWORD_MAX_LENGTH = 100

export interface CreatorWorksQuery {
  type?: CreatorContentType
  status?: CreatorWorkStatus
  sort?: CreatorWorksSort
  keyword?: string
  /** 1-indexed */
  page?: number
  size?: number
}

export interface CreatorWorkBatchTargetItem {
  id: string
  expectedVersion: number
}

export interface CreatorWorkBatchFailure {
  id: string
  status: number
  reason: string
}

export interface CreatorWorkBatchResult {
  succeeded: string[]
  failed: CreatorWorkBatchFailure[]
}

interface ApiCreatorWorkBatchFailure {
  id: ApiId
  status: number
  reason: string
}

interface ApiCreatorWorkBatchResult {
  succeeded?: ApiId[]
  failed?: ApiCreatorWorkBatchFailure[]
}

export interface CreatorDashboardOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

function mapWorkItem(item: ApiCreatorWorkItem): CreatorWorkItem {
  return {
    ...item,
    id: normalizeId(item.id, 'creator work id'),
    coverUrl: item.coverUrl ?? null,
    version: item.version ?? 0,
    revisionStatus: item.revisionStatus ?? null
  }
}

function mapBatchResult(payload: ApiCreatorWorkBatchResult): CreatorWorkBatchResult {
  return {
    succeeded: (payload.succeeded ?? []).map(id => normalizeId(id, 'creator work id')),
    failed: (payload.failed ?? []).map(item => ({
      id: normalizeId(item.id, 'creator work id'),
      status: item.status,
      reason: item.reason
    }))
  }
}

export function mapCreatorDashboard(payload: ApiCreatorDashboard): CreatorDashboard {
  return {
    ...payload,
    pendingItems: (payload.pendingItems ?? []).map(mapWorkItem),
    recentItems: (payload.recentItems ?? []).map(mapWorkItem),
    topItems: (payload.topItems ?? []).map(mapWorkItem)
  }
}

export async function fetchCreatorDashboard(options: CreatorDashboardOptions = {}): Promise<CreatorDashboard> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const response = await unwrap(
    () => fetcher<ApiCreatorDashboard>(
      '/api/v1/content/creator/dashboard',
      buildOptions({ apiBase: options.apiBase, signal: options.signal })
    ),
    'Creator dashboard could not be loaded'
  )
  return mapCreatorDashboard(response)
}

export async function fetchCreatorWorks(
  query: CreatorWorksQuery = {},
  options: CreatorDashboardOptions = {}
): Promise<SpringPage<CreatorWorkItem>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const trimmedKeyword = query.keyword?.trim().slice(0, CREATOR_WORKS_KEYWORD_MAX_LENGTH)
  const response = await unwrap(
    () => fetcher<SpringPage<ApiCreatorWorkItem>>(
      '/api/v1/content/creator/works',
      buildOptions({
        apiBase: options.apiBase,
        signal: options.signal,
        query: {
          type: query.type,
          status: query.status,
          sort: query.sort ?? 'UPDATED',
          ...(trimmedKeyword ? { keyword: trimmedKeyword } : {}),
          page: query.page ?? 1,
          size: query.size ?? 20
        }
      })
    ),
    'Creator works could not be loaded'
  )

  return { ...response, content: (response.content ?? []).map(mapWorkItem) }
}

export async function batchDeleteCreatorWorks(
  items: readonly CreatorWorkBatchTargetItem[],
  options: CreatorDashboardOptions = {}
): Promise<CreatorWorkBatchResult> {
  if (!items.length) return { succeeded: [], failed: [] }
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const response = await unwrap(
    () => fetcher<ApiCreatorWorkBatchResult>(
      '/api/v1/content/creator/works/batch/delete',
      buildOptions({
        apiBase: options.apiBase,
        signal: options.signal,
        method: 'POST',
        body: { items: items.slice(0, CREATOR_WORKS_BATCH_LIMIT) }
      })
    ),
    'api.content.batchDeleteCreatorWorks'
  )
  return mapBatchResult(response)
}

export async function batchUpdateCreatorWorksStatus(
  status: CreatorWorkStatus,
  items: readonly CreatorWorkBatchTargetItem[],
  options: CreatorDashboardOptions = {}
): Promise<CreatorWorkBatchResult> {
  if (!items.length) return { succeeded: [], failed: [] }
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const response = await unwrap(
    () => fetcher<ApiCreatorWorkBatchResult>(
      '/api/v1/content/creator/works/batch/status',
      buildOptions({
        apiBase: options.apiBase,
        signal: options.signal,
        method: 'POST',
        body: { status, items: items.slice(0, CREATOR_WORKS_BATCH_LIMIT) }
      })
    ),
    'api.content.batchUpdateCreatorWorksStatus'
  )
  return mapBatchResult(response)
}
