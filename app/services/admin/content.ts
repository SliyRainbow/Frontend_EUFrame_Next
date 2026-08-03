/**
 * 管理后台内容审核服务。
 *
 * 后端契约（euframe-admin AdminContentController）：
 *   GET  /api/admin/content/list?status&page&size -> Result<SpringPage<ContentAdministrationView.Item>>
 *   GET  /api/admin/content/pending?page&size     -> Result<SpringPage<ContentAdministrationView.Item>>
 *   POST /api/admin/content/{id}/review           -> Result<string>  body: { action, reason }
 *
 * 状态值与后端 content.article.status 一致。
 */
import { buildOptions, getDefaultFetcher, unwrap, type SpringPage } from '../http'
import type { AdminServiceOptions } from './types'
import { normalizeId, type ApiId } from '../../utils/id'

/**
 * 审核态枚举。直接用数字字面量，避免 0/1/2 散落在 UI 里。
 */
export const ADMIN_CONTENT_STATUS = {
  PENDING: 'IN_REVIEW',
  PUBLISHED: 'PUBLISHED',
  REJECTED: 'REJECTED'
} as const
export type AdminContentStatus =
  (typeof ADMIN_CONTENT_STATUS)[keyof typeof ADMIN_CONTENT_STATUS]

/**
 * 正式内容后台行视图，对应 ContentAdministrationView.Item。
 */
export interface AdminContentItem {
  id: string
  authorId: string
  title: string
  summary: string | null
  type: 'VIDEO' | 'MUSIC' | 'LITERATURE' | 'GALLERY' | 'GAME'
  status: AdminContentStatus
  viewCount: number
  likeCount: number
  createdAt: string
  updatedAt: string
  rejectionReason: string | null
}

type AdminContentApiItem = Omit<AdminContentItem, 'id' | 'authorId'> & {
  id: ApiId
  authorId: ApiId
}

function mapAdminContentItem(value: AdminContentApiItem): AdminContentItem {
  return {
    ...value,
    id: normalizeId(value.id, 'content id'),
    authorId: normalizeId(value.authorId, 'content author id')
  }
}

function mapAdminContentPage(page: SpringPage<AdminContentApiItem>): SpringPage<AdminContentItem> {
  return { ...page, content: (page.content ?? []).map(mapAdminContentItem) }
}

export interface AdminContentListQuery {
  status?: AdminContentStatus
  /** 1-indexed */
  page?: number
  size?: number
}

export type AdminReviewAction = 'approve' | 'reject'

export interface AdminReviewPayload {
  action: AdminReviewAction
  reason?: string
}

export async function fetchAdminContentList(
  query: AdminContentListQuery = {},
  options: AdminServiceOptions = {}
): Promise<SpringPage<AdminContentItem>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    fetcher<SpringPage<AdminContentApiItem>>(
      '/api/admin/content/list',
      buildOptions({
        apiBase: options.apiBase,
        query: {
          status: query.status,
          page: query.page,
          size: query.size
        }
      })
    ),
    '内容列表加载失败'
  ).then(mapAdminContentPage)
}

export async function fetchAdminPendingContent(
  query: Omit<AdminContentListQuery, 'status'> = {},
  options: AdminServiceOptions = {}
): Promise<SpringPage<AdminContentItem>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    fetcher<SpringPage<AdminContentApiItem>>(
      '/api/admin/content/pending',
      buildOptions({
        apiBase: options.apiBase,
        query: { page: query.page, size: query.size }
      })
    ),
    '待审内容加载失败'
  ).then(mapAdminContentPage)
}

export async function reviewAdminContent(
  id: ApiId,
  payload: AdminReviewPayload,
  options: AdminServiceOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    fetcher<string>(
      `/api/admin/content/${encodeURIComponent(normalizeId(id, 'content id'))}/review`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: payload })
    ),
    '内容审核失败'
  )
}
