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
  id: number
  authorId: number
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
    fetcher<SpringPage<AdminContentItem>>(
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
  )
}

export async function fetchAdminPendingContent(
  query: Omit<AdminContentListQuery, 'status'> = {},
  options: AdminServiceOptions = {}
): Promise<SpringPage<AdminContentItem>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    fetcher<SpringPage<AdminContentItem>>(
      '/api/admin/content/pending',
      buildOptions({
        apiBase: options.apiBase,
        query: { page: query.page, size: query.size }
      })
    ),
    '待审内容加载失败'
  )
}

export async function reviewAdminContent(
  id: number,
  payload: AdminReviewPayload,
  options: AdminServiceOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    fetcher<string>(
      `/api/admin/content/${id}/review`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: payload })
    ),
    '内容审核失败'
  )
}
