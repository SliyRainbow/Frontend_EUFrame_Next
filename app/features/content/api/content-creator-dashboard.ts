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
  updatedAt: string
  createdAt: string
  views: number
  likes: number
  comments: number
  favorites: number
}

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

interface ApiCreatorWorkItem extends Omit<CreatorWorkItem, 'id'> {
  id: ApiId
}

interface ApiCreatorDashboard extends Omit<CreatorDashboard, 'pendingItems' | 'recentItems' | 'topItems'> {
  pendingItems: ApiCreatorWorkItem[]
  recentItems: ApiCreatorWorkItem[]
  topItems: ApiCreatorWorkItem[]
}

export interface CreatorWorksQuery {
  type?: CreatorContentType
  status?: CreatorWorkStatus
  sort?: CreatorWorksSort
  /** 1-indexed */
  page?: number
  size?: number
}

export interface CreatorDashboardOptions {
  apiBase?: string
  fetcher?: Fetcher
}

function mapWorkItem(item: ApiCreatorWorkItem): CreatorWorkItem {
  return { ...item, id: normalizeId(item.id, 'creator work id') }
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
    fetcher<ApiCreatorDashboard>(
      '/api/content/creator/dashboard',
      buildOptions({ apiBase: options.apiBase })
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
  const response = await unwrap(
    fetcher<SpringPage<ApiCreatorWorkItem>>(
      '/api/content/creator/works',
      buildOptions({
        apiBase: options.apiBase,
        query: {
          type: query.type,
          status: query.status,
          sort: query.sort ?? 'UPDATED',
          page: query.page ?? 1,
          size: query.size ?? 20
        }
      })
    ),
    'Creator works could not be loaded'
  )

  return { ...response, content: (response.content ?? []).map(mapWorkItem) }
}
