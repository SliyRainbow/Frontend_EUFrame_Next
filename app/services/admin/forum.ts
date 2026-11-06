/**
 * 管理后台论坛服务。
 *
 * 后端契约（euframe-admin AdminForumController，/api/admin/forum/**，EDITOR 起步）：
 *   GET  /boards                       -> Result<Board[]>
 *   POST /boards                       -> Result<number>          创建版块
 *   POST /boards/{id}/update           -> Result<string>
 *   GET  /board-categories             -> Result<BoardCategory[]>
 *   POST /board-categories             -> Result<number>          创建分类
 *   POST /board-categories/{id}/update -> Result<string>
 *   POST /board-categories/{id}/delete -> Result<string>          版块外键 ON DELETE SET NULL
 *   GET  /topics?status&boardId&keyword&page&size -> Result<PageResult<TopicItem>>
 *   POST /topics/{id}/review           -> Result<string>          body: { action: approve|reject, reason }
 *   POST /topics/{id}/moderate         -> Result<string>          body: { pinnedScope?, featured?, locked? }
 *   POST /topics/{id}/hide|restore|delete -> Result<string>
 *   POST /replies/{id}/delete          -> Result<string>
 *
 * 版主任免与申请收件箱（AdminForumModeratorController，/api/admin/forum/**，仅管理员）：
 *   GET  /boards/{id}/moderators              -> Result<ModeratorEntry[]>
 *   POST /boards/{id}/moderators              -> Result<string>   body: { userId }
 *   POST /boards/{id}/moderators/remove       -> Result<string>   body: { userId }
 *   GET  /moderator-applications?status       -> Result<ApplicationEntry[]>
 *   POST /moderator-applications/{id}/approve -> Result<string>   body: { note? }
 *   POST /moderator-applications/{id}/reject  -> Result<string>   body: { note? }
 * 版主自己行使的治理动作在前台端点 /api/forum/moderation/**（见 services/forum/moderation.ts）。
 */
import { buildOptions, getDefaultFetcher, unwrap, type SpringPage } from '../http'
import type { AdminServiceOptions } from './types'
import { normalizeId, type ApiId } from '../../utils/id'
import { safeImageUrl } from '../../utils/safe-url'

export type AdminForumTopicStatus = 'PUBLISHED' | 'PENDING' | 'REJECTED' | 'HIDDEN' | 'DELETED'

export type AdminForumViewAccess = 'PUBLIC' | 'SIGNIN' | 'VIP'
export type AdminForumPostAccess = 'ALL' | 'SIGNIN' | 'VIP' | 'MODERATOR'

export interface AdminForumBoard {
  id: string
  slug: string
  name: string
  description: string
  icon: string
  sort: number
  status: 'ACTIVE' | 'HIDDEN'
  /** 所属分类；未分类时为 null */
  categoryId: string | null
  categoryName: string
  viewAccess: AdminForumViewAccess
  postAccess: AdminForumPostAccess
  topicCount: number
  replyCount: number
  followCount: number
  lastActiveAt: string | null
}

export interface AdminForumBoardCategory {
  id: string
  slug: string
  name: string
  sort: number
  /** 该分类下的版块数；删除分类不会连带删版块（外键 ON DELETE SET NULL） */
  boardCount: number
}

export interface AdminForumTopicItem {
  id: string
  title: string
  coverImage: string
  boardSlug: string
  boardName: string
  authorId: string
  authorName: string
  type: 'DISCUSSION' | 'QUESTION'
  status: AdminForumTopicStatus
  pinnedScope: 'NONE' | 'BOARD' | 'GLOBAL'
  featured: boolean
  locked: boolean
  viewCount: number
  replyCount: number
  createdAt: string
  lastReplyAt: string
}

export interface BoardUpsertPayload {
  slug?: string
  name: string
  description?: string
  icon?: string
  sort: number
  status?: 'ACTIVE' | 'HIDDEN'
  /** null 表示移出分类；缺省不改（后端按补丁语义处理为"未分类"） */
  categoryId?: string | null
  viewAccess?: AdminForumViewAccess
  postAccess?: AdminForumPostAccess
}

type ApiBoard = Omit<AdminForumBoard, 'id' | 'categoryId'> & { id: ApiId, categoryId: ApiId | null }
type ApiBoardCategory = Omit<AdminForumBoardCategory, 'id'> & { id: ApiId }
type ApiTopicItem = Omit<AdminForumTopicItem, 'id' | 'authorId'> & { id: ApiId, authorId: ApiId }
function mapBoard(value: ApiBoard): AdminForumBoard {
  return {
    ...value,
    id: normalizeId(value.id, 'board id'),
    categoryId: value.categoryId === null ? null : normalizeId(value.categoryId, 'category id')
  }
}

function mapTopic(value: ApiTopicItem): AdminForumTopicItem {
  return {
    ...value,
    id: normalizeId(value.id, 'topic id'),
    authorId: normalizeId(value.authorId, 'author id'),
    // 封面是用户内容，和站内其它图片走同一道 URL 白名单
    coverImage: safeImageUrl(value.coverImage)
  }
}

export async function fetchAdminForumBoards(options: AdminServiceOptions = {}): Promise<AdminForumBoard[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const boards = await unwrap(
    () => fetcher<ApiBoard[]>('/api/admin/forum/boards', buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.admin.fetchAdminForumBoards'
  )
  return boards.map(mapBoard)
}

export async function createAdminForumBoard(
  payload: BoardUpsertPayload,
  options: AdminServiceOptions = {}
): Promise<string> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const id = await unwrap(
    () => fetcher<ApiId>('/api/admin/forum/boards',
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST', body: payload })),
    'api.admin.createAdminForumBoard'
  )
  return normalizeId(id, 'board id')
}

export async function updateAdminForumBoard(
  boardId: ApiId,
  payload: BoardUpsertPayload,
  options: AdminServiceOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<string>(
      `/api/admin/forum/boards/${encodeURIComponent(normalizeId(boardId, 'board id'))}/update`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST', body: payload })
    ),
    'api.admin.updateAdminForumBoard'
  )
}

// ---------- 版块分类 ----------

export async function fetchAdminForumBoardCategories(
  options: AdminServiceOptions = {}
): Promise<AdminForumBoardCategory[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const rows = await unwrap(
    () => fetcher<ApiBoardCategory[]>('/api/admin/forum/board-categories', buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.admin.fetchAdminForumBoardCategories'
  )
  return rows.map(row => ({ ...row, id: normalizeId(row.id, 'category id') }))
}

export async function createAdminForumBoardCategory(
  payload: { slug: string, name: string, sort: number },
  options: AdminServiceOptions = {}
): Promise<string> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const id = await unwrap(
    () => fetcher<ApiId>('/api/admin/forum/board-categories',
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST', body: payload })),
    'api.admin.createAdminForumBoardCategory'
  )
  return normalizeId(id, 'category id')
}

async function categoryAction(
  id: ApiId,
  action: 'update' | 'delete',
  body: Record<string, unknown>,
  options: AdminServiceOptions
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<string>(
      `/api/admin/forum/board-categories/${encodeURIComponent(normalizeId(id, 'category id'))}/${action}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST', body })
    ),
    action === 'delete' ? '分类删除失败' : '分类更新失败'
  )
}

export function updateAdminForumBoardCategory(
  id: ApiId,
  payload: { name: string, sort: number },
  options: AdminServiceOptions = {}
) {
  return categoryAction(id, 'update', payload, options)
}

export function deleteAdminForumBoardCategory(id: ApiId, options: AdminServiceOptions = {}) {
  return categoryAction(id, 'delete', {}, options)
}

export async function fetchAdminForumTopics(
  request: { status?: AdminForumTopicStatus, boardId?: string, keyword?: string, page?: number, size?: number } = {},
  options: AdminServiceOptions = {}
): Promise<SpringPage<AdminForumTopicItem>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<SpringPage<ApiTopicItem>>('/api/admin/forum/topics', buildOptions({
      apiBase: options.apiBase, signal: options.signal,
      query: {
        status: request.status,
        boardId: request.boardId,
        keyword: request.keyword,
        page: request.page,
        size: request.size
      }
    })),
    'api.admin.fetchAdminForumTopics'
  )
  return { ...page, content: page.content.map(mapTopic) }
}

export async function reviewAdminForumTopic(
  topicId: ApiId,
  payload: { action: 'approve' | 'reject', reason?: string },
  options: AdminServiceOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<string>(
      `/api/admin/forum/topics/${encodeURIComponent(normalizeId(topicId, 'topic id'))}/review`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST', body: payload })
    ),
    'api.admin.reviewAdminForumTopic'
  )
}

export async function moderateAdminForumTopic(
  topicId: ApiId,
  payload: { pinnedScope?: 'NONE' | 'BOARD' | 'GLOBAL', featured?: boolean, locked?: boolean },
  options: AdminServiceOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<string>(
      `/api/admin/forum/topics/${encodeURIComponent(normalizeId(topicId, 'topic id'))}/moderate`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST', body: payload })
    ),
    'api.admin.moderateAdminForumTopic'
  )
}

async function topicAction(
  topicId: ApiId,
  action: 'hide' | 'restore' | 'delete',
  reason: string | undefined,
  options: AdminServiceOptions
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<string>(
      `/api/admin/forum/topics/${encodeURIComponent(normalizeId(topicId, 'topic id'))}/${action}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST', body: action === 'restore' ? {} : { reason } })
    ),
    'api.admin.topicAction'
  )
}

export function hideAdminForumTopic(topicId: ApiId, reason?: string, options: AdminServiceOptions = {}) {
  return topicAction(topicId, 'hide', reason, options)
}

export function restoreAdminForumTopic(topicId: ApiId, options: AdminServiceOptions = {}) {
  return topicAction(topicId, 'restore', undefined, options)
}

export function deleteAdminForumTopic(topicId: ApiId, reason?: string, options: AdminServiceOptions = {}) {
  return topicAction(topicId, 'delete', reason, options)
}

export async function deleteAdminForumReply(
  replyId: ApiId,
  reason?: string,
  options: AdminServiceOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<string>(
      `/api/admin/forum/replies/${encodeURIComponent(normalizeId(replyId, 'reply id'))}/delete`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST', body: { reason } })
    ),
    'api.admin.deleteAdminForumReply'
  )
}


// ---------- 版主任免 ----------

export interface AdminForumModerator {
  userId: string
  displayName: string
  avatarUrl: string
  grantedAt: string
}

export async function fetchAdminForumModerators(
  boardId: ApiId,
  options: AdminServiceOptions = {}
): Promise<AdminForumModerator[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const rows = await unwrap(
    () => fetcher<AdminForumModerator[]>(
      `/api/admin/forum/boards/${encodeURIComponent(normalizeId(boardId, 'board id'))}/moderators`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })
    ),
    'api.admin.fetchAdminForumModerators'
  )
  return rows.map(row => ({ ...row, avatarUrl: safeImageUrl(row.avatarUrl) }))
}

/** 返回后端文案（"已任命为版主" / "该用户已是本版块版主"）。 */
function moderatorAction(
  boardId: ApiId,
  userId: ApiId,
  path: 'moderators' | 'moderators/remove',
  options: AdminServiceOptions
): Promise<string> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const normalizedBoardId = normalizeId(boardId, 'board id')
  const normalizedUserId = normalizeId(userId, 'user id')
  return unwrap(
    () => fetcher<string>(
      `/api/admin/forum/boards/${encodeURIComponent(normalizedBoardId)}/${path}`,
      buildOptions({
        apiBase: options.apiBase, signal: options.signal,
        method: 'POST',
        body: { userId: normalizedUserId }
      })
    ),
    'api.admin.moderatorAction'
  )
}

export function grantAdminForumModerator(boardId: ApiId, userId: ApiId, options: AdminServiceOptions = {}) {
  return moderatorAction(boardId, userId, 'moderators', options)
}

export function revokeAdminForumModerator(boardId: ApiId, userId: ApiId, options: AdminServiceOptions = {}) {
  return moderatorAction(boardId, userId, 'moderators/remove', options)
}

// ---------- 版主申请收件箱 ----------

export type AdminForumApplicationStatus = 'PENDING' | 'APPROVED' | 'REJECTED'

export interface AdminForumModeratorApplication {
  id: string
  boardId: string
  boardName: string
  userId: string
  displayName: string
  avatarUrl: string
  reason: string
  status: AdminForumApplicationStatus
  createdAt: string
}

type ApiApplication = Omit<AdminForumModeratorApplication, 'id' | 'boardId' | 'userId'>
  & { id: ApiId, boardId: ApiId, userId: ApiId }

export async function fetchAdminForumModeratorApplications(
  status: AdminForumApplicationStatus | undefined,
  options: AdminServiceOptions = {}
): Promise<AdminForumModeratorApplication[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const rows = await unwrap(
    () => fetcher<ApiApplication[]>('/api/admin/forum/moderator-applications',
      buildOptions({ apiBase: options.apiBase, signal: options.signal, query: { status } })),
    'api.admin.fetchAdminForumModeratorApplications'
  )
  return rows.map(row => ({
    ...row,
    id: normalizeId(row.id, 'application id'),
    boardId: normalizeId(row.boardId, 'board id'),
    userId: normalizeId(row.userId, 'user id'),
    avatarUrl: safeImageUrl(row.avatarUrl)
  }))
}

/** 返回后端文案（"已批准并授予版主权限" / "已驳回申请"）。 */
export function handleAdminForumModeratorApplication(
  id: ApiId,
  decision: 'approve' | 'reject',
  note: string | undefined,
  options: AdminServiceOptions = {}
): Promise<string> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<string>(
      `/api/admin/forum/moderator-applications/${encodeURIComponent(normalizeId(id, 'application id'))}/${decision}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST', body: { note } })
    ),
    'api.admin.handleAdminForumModeratorApplication'
  )
}
