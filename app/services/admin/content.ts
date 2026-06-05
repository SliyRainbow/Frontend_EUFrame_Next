/**
 * 管理后台内容审核服务。
 *
 * 后端契约（euframe-admin AdminContentController）：
 *   GET  /api/admin/content/list?status&page&size -> Result<SpringPage<Resource>>
 *   GET  /api/admin/content/pending?page&size     -> Result<SpringPage<Resource>>
 *   POST /api/admin/content/{id}/review           -> Result<string>  body: { action, reason }
 *
 * 状态常量沿用 AdminContentService 公开值：
 *   0 = PENDING（待审）
 *   1 = PUBLISHED（已发布）
 *   2 = REJECTED（驳回）
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher, type SpringPage } from '../http'
import type { AdminServiceOptions } from './dashboard'

/**
 * 审核态枚举。直接用数字字面量，避免 0/1/2 散落在 UI 里。
 */
export const ADMIN_CONTENT_STATUS = {
  PENDING: 0,
  PUBLISHED: 1,
  REJECTED: 2
} as const
export type AdminContentStatus =
  (typeof ADMIN_CONTENT_STATUS)[keyof typeof ADMIN_CONTENT_STATUS]

/**
 * 资源行视图。直接对应 content.entity.Resource —— 后端目前未单独建管理端 DTO，
 * 这里把可能为 null 的字段标成 nullable，避免前端到处补 ?? ''。
 */
export interface AdminResource {
  id: number
  authorId: number | null
  title: string | null
  content: string | null
  summary: string | null
  coverUrl: string | null
  type: string | null
  rating: string | null
  topicId: number | null
  tags: string[] | null
  extraAttrs: Record<string, unknown> | null
  /** BigDecimal -> string */
  price: string | null
  status: AdminContentStatus
  viewCount: number | null
  likeCount: number | null
  createdAt: string
  updatedAt: string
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
): Promise<SpringPage<AdminResource>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    fetcher<SpringPage<AdminResource>>(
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
): Promise<SpringPage<AdminResource>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    fetcher<SpringPage<AdminResource>>(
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
