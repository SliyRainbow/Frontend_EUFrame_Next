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
  authorUsername: string
  authorNickname: string | null
  title: string
  summary: string | null
  coverAssetId: string | null
  coverUrl: string | null
  type: 'VIDEO' | 'MUSIC' | 'LITERATURE' | 'GALLERY' | 'GAME'
  status: AdminContentStatus
  viewCount: number
  likeCount: number
  createdAt: string
  updatedAt: string
  rejectionReason: string | null
}

type AdminContentApiItem = Omit<AdminContentItem, 'id' | 'authorId' | 'coverAssetId'> & {
  id: ApiId
  authorId: ApiId
  coverAssetId: ApiId | null
}

function mapAdminContentItem(value: AdminContentApiItem): AdminContentItem {
  return {
    ...value,
    id: normalizeId(value.id, 'content id'),
    authorId: normalizeId(value.authorId, 'content author id'),
    coverAssetId: value.coverAssetId == null ? null : normalizeId(value.coverAssetId, 'cover asset id')
  }
}

function mapAdminContentPage(page: SpringPage<AdminContentApiItem>): SpringPage<AdminContentItem> {
  return { ...page, content: (page.content ?? []).map(mapAdminContentItem) }
}

export interface AdminContentListQuery {
  status?: AdminContentStatus
  /** 标题模糊搜索；空串等于不筛选 */
  keyword?: string
  /** 1-indexed */
  page?: number
  size?: number
}

export type AdminReviewAction = 'approve' | 'reject'

export interface AdminReviewPayload {
  action: AdminReviewAction
  version: number
  reasonCode?: string
  reason?: string
  note?: string
}

export interface AdminReviewMedia {
  id: string
  role: string
  originalFilename: string | null
  mediaKind: string
  mimeType: string
  byteSize: number
  sha256: string
  status: string
  durationMs: number | null
  previewUrl: string
  caption: string | null
  editable: boolean
}
export interface AdminReviewEvent { id: string; reviewerId: string; reviewerName: string | null; action: string; fromStatus: string; toStatus: string; reasonCode: string | null; reason: string | null; internalNote: string | null; createdAt: string }
export interface AdminReviewDetail {
  id: string; authorId: string; authorUsername: string; authorNickname: string | null; authorSubmissionCount: number;
  authorRejectedCount: number; title: string; summary: string | null; bodyHtml: string; type: AdminContentItem['type'];
  status: AdminContentStatus; visibility: string; contentRating: string; version: number; createdAt: string; updatedAt: string;
  rejectionReason: string | null; coverAssetId: string | null; coverUrl: string | null;
  tags: string[]; media: AdminReviewMedia[]; history: AdminReviewEvent[]; riskFlags: string[]
}

type AdminReviewDetailApi = Omit<AdminReviewDetail, 'id' | 'authorId' | 'coverAssetId' | 'media' | 'history'> & {
  id: ApiId; authorId: ApiId; coverAssetId: ApiId | null; media: Array<Omit<AdminReviewMedia, 'id'> & { id: ApiId }>;
  history: Array<Omit<AdminReviewEvent, 'id' | 'reviewerId'> & { id: ApiId; reviewerId: ApiId }>
}

export async function fetchAdminReviewDetail(id: ApiId, options: AdminServiceOptions = {}): Promise<AdminReviewDetail> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const detail = await unwrap(fetcher<AdminReviewDetailApi>(
    `/api/admin/content/${encodeURIComponent(normalizeId(id, 'content id'))}/review-detail`,
    buildOptions({ apiBase: options.apiBase })
  ), '稿件审核详情加载失败')
  return { ...detail, id: normalizeId(detail.id, 'content id'), authorId: normalizeId(detail.authorId, 'author id'),
    coverAssetId: detail.coverAssetId == null ? null : normalizeId(detail.coverAssetId, 'cover asset id'),
    media: detail.media.map(item => ({ ...item, id: normalizeId(item.id, 'media id') })),
    history: detail.history.map(item => ({ ...item, id: normalizeId(item.id, 'review id'), reviewerId: normalizeId(item.reviewerId, 'reviewer id') })) }
}

export interface AdminReviewRevisionPayload {
  title: string
  summary?: string
  bodyHtml?: string
  coverAssetId?: string | null
  tags: string[]
  attachments: AdminReviewAttachmentPayload[]
  mediaReplacements: AdminReviewMediaReplacementPayload[]
  note: string
  version: number
}

export interface AdminReviewAttachmentPayload {
  assetId: string
  role: 'ATTACHMENT' | 'SOURCE' | 'DOWNLOAD' | 'PROMOTION'
  caption?: string
}

export interface AdminReviewMediaReplacementPayload {
  oldAssetId: string
  newAssetId: string
}

export async function reviseAdminContent(
  id: ApiId,
  payload: AdminReviewRevisionPayload,
  options: AdminServiceOptions = {}
): Promise<number> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    fetcher<number>(
      `/api/admin/content/${encodeURIComponent(normalizeId(id, 'content id'))}/revision`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: payload })
    ),
    '稿件修订保存失败'
  )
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
          keyword: query.keyword,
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
