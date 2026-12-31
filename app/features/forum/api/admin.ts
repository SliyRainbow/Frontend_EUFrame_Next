/**
 * 全站论坛管理 API。
 *
 * 日常内容审核与版主任免使用各自的管理权限；版主在所辖板块的操作由 forum-moderation 提供。
 */
import { buildOptions, getDefaultFetcher, unwrap, type SpringPage, type ApiRequestOptions } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import { safeImageUrl } from '../../../utils/safeUrl'
import type { MediaAssetCatalogPage } from '../../media/model/asset'

export type AdminForumTopicStatus = 'PUBLISHED' | 'PENDING' | 'REJECTED' | 'DELETED'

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

export async function fetchAdminForumBoards(options: ApiRequestOptions = {}): Promise<AdminForumBoard[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const boards = await unwrap(
    () => fetcher<ApiBoard[]>('/api/v1/admin/forum/boards', buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.admin.fetchAdminForumBoards'
  )
  return boards.map(mapBoard)
}

export async function createAdminForumBoard(
  payload: BoardUpsertPayload,
  options: ApiRequestOptions = {}
): Promise<string> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const id = await unwrap(
    () => fetcher<ApiId>('/api/v1/admin/forum/boards',
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST', body: payload })),
    'api.admin.createAdminForumBoard'
  )
  return normalizeId(id, 'board id')
}

export async function updateAdminForumBoard(
  boardId: ApiId,
  payload: BoardUpsertPayload,
  options: ApiRequestOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<string>(
      `/api/v1/admin/forum/boards/${encodeURIComponent(normalizeId(boardId, 'board id'))}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'PUT', body: payload })
    ),
    'api.admin.updateAdminForumBoard'
  )
}

// ---------- 版块分类 ----------

export async function fetchAdminForumBoardCategories(
  options: ApiRequestOptions = {}
): Promise<AdminForumBoardCategory[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const rows = await unwrap(
    () => fetcher<ApiBoardCategory[]>('/api/v1/admin/forum/categories', buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.admin.fetchAdminForumBoardCategories'
  )
  return rows.map(row => ({ ...row, id: normalizeId(row.id, 'category id') }))
}

export async function createAdminForumBoardCategory(
  payload: { slug: string, name: string, sort: number },
  options: ApiRequestOptions = {}
): Promise<string> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const id = await unwrap(
    () => fetcher<ApiId>('/api/v1/admin/forum/categories',
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST', body: payload })),
    'api.admin.createAdminForumBoardCategory'
  )
  return normalizeId(id, 'category id')
}

async function categoryAction(
  id: ApiId,
  method: 'PUT' | 'DELETE',
  body: Record<string, unknown> | undefined,
  options: ApiRequestOptions
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<string>(
      `/api/v1/admin/forum/categories/${encodeURIComponent(normalizeId(id, 'category id'))}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method, body })
    ),
    method === 'DELETE'
      ? 'api.admin.deleteAdminForumBoardCategory'
      : 'api.admin.updateAdminForumBoardCategory'
  )
}

export function updateAdminForumBoardCategory(
  id: ApiId,
  payload: { name: string, sort: number },
  options: ApiRequestOptions = {}
) {
  return categoryAction(id, 'PUT', payload, options)
}

export function deleteAdminForumBoardCategory(id: ApiId, options: ApiRequestOptions = {}) {
  return categoryAction(id, 'DELETE', undefined, options)
}

export async function fetchAdminForumTopics(
  request: { status?: AdminForumTopicStatus, boardId?: string, keyword?: string, page?: number, size?: number } = {},
  options: ApiRequestOptions = {}
): Promise<SpringPage<AdminForumTopicItem>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<SpringPage<ApiTopicItem>>('/api/v1/admin/forum/topics', buildOptions({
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

export interface AdminForumTopicEvent {
  id: string
  action: string
  detail: string
  operatorName: string
  createdAt: string
}

export async function fetchAdminForumTopicHistory(
  topicId: ApiId,
  page: number,
  options: ApiRequestOptions = {}
): Promise<SpringPage<AdminForumTopicEvent>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const id = encodeURIComponent(normalizeId(topicId, 'topic id'))
  const result = await unwrap(
    () => fetcher<SpringPage<AdminForumTopicEvent>>(`/api/v1/admin/forum/topics/${id}/history`, buildOptions({
      apiBase: options.apiBase, signal: options.signal, query: { page, size: 12 }
    })),
    'api.admin.fetchAdminForumTopicHistory'
  )
  return { ...result, content: result.content.map(event => ({ ...event, id: normalizeId(event.id, 'event id') })) }
}

export async function reviewAdminForumTopic(
  topicId: ApiId,
  payload: { action: 'approve' | 'reject', reason?: string },
  options: ApiRequestOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<string>(
      `/api/v1/admin/forum/topics/${encodeURIComponent(normalizeId(topicId, 'topic id'))}/review`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST', body: payload })
    ),
    'api.admin.reviewAdminForumTopic'
  )
}

export async function moderateAdminForumTopic(
  topicId: ApiId,
  payload: { pinnedScope?: 'NONE' | 'BOARD' | 'GLOBAL', featured?: boolean, locked?: boolean },
  options: ApiRequestOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<string>(
      `/api/v1/admin/forum/topics/${encodeURIComponent(normalizeId(topicId, 'topic id'))}/moderate`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST', body: payload })
    ),
    'api.admin.moderateAdminForumTopic'
  )
}

export type ForumImageScope = 'SELF' | 'TOPIC'

export async function fetchAdminForumTopicImages(
  topicId: ApiId,
  query: { scope: ForumImageScope, keyword?: string, cursor?: string, size?: number },
  options: ApiRequestOptions = {}
): Promise<MediaAssetCatalogPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(() => fetcher<MediaAssetCatalogPage>(
    `/api/v1/admin/forum/topics/${encodeURIComponent(normalizeId(topicId, 'topic id'))}/media`,
    buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: {
        scope: query.scope,
        keyword: query.keyword?.trim() || undefined,
        cursor: query.cursor,
        size: query.size ?? 30
      }
    })
  ), 'api.content.listMediaAssets')
  return {
    items: page.items.map(asset => ({ ...asset, id: normalizeId(asset.id, 'media id') })),
    ...(page.nextCursor ? { nextCursor: page.nextCursor } : {})
  }
}

export interface AdminForumTopicRevisionPayload {
  title: string
  content: string
  coverImage?: string
  viewAccess?: 'PUBLIC' | 'SIGNIN' | 'REPLY' | 'VIP'
  topic?: string
  tags?: string[]
  note: string
}

async function topicAction(
  topicId: ApiId,
  action: 'withdraw' | 'restore' | 'delete',
  reason: string | undefined,
  options: ApiRequestOptions
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<string>(
      `/api/v1/admin/forum/topics/${encodeURIComponent(normalizeId(topicId, 'topic id'))}/${action}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST', body: action === 'restore' ? {} : { reason } })
    ),
    'api.admin.topicAction'
  )
}

export function takeDownAdminForumTopic(topicId: ApiId, reason: string, options: ApiRequestOptions = {}) {
  return topicAction(topicId, 'withdraw', reason, options)
}

export async function reviseAdminForumTopic(
  topicId: ApiId,
  payload: AdminForumTopicRevisionPayload,
  options: ApiRequestOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<string>(
      `/api/v1/admin/forum/topics/${encodeURIComponent(normalizeId(topicId, 'topic id'))}/revise`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST', body: payload })
    ),
    'api.admin.topicAction'
  )
}

export function restoreAdminForumTopic(topicId: ApiId, options: ApiRequestOptions = {}) {
  return topicAction(topicId, 'restore', undefined, options)
}

export function deleteAdminForumTopic(topicId: ApiId, reason?: string, options: ApiRequestOptions = {}) {
  return topicAction(topicId, 'delete', reason, options)
}

// ---------- 回帖巡检与治理 ----------

export type AdminForumReplyStatus = 'PUBLISHED' | 'DELETED'

export interface AdminForumReplyItem {
  id: string
  topicId: string
  topicTitle: string
  boardSlug: string
  boardName: string
  authorId: string
  authorName: string
  authorAvatarUrl: string
  parentReplyId: string | null
  floorNo: number | null
  parentFloorNo: number | null
  parentAuthorName: string | null
  parentExcerpt: string | null
  parentDeleted: boolean
  replyToAuthorName: string | null
  content: string
  imageUrls: string[]
  status: AdminForumReplyStatus
  reactionCount: number
  childCount: number
  highlighted: boolean
  accepted: boolean
  createdAt: string
  deletedBy: string | null
  deletedByName: string | null
  deletedAt: string | null
  deleteReason: string | null
}

export interface AdminForumReplyQuery {
  status?: AdminForumReplyStatus
  topicId?: ApiId
  userId?: ApiId
  keyword?: string
  page?: number
  size?: number
}

type RawAdminForumReplyItem = Omit<
  AdminForumReplyItem,
  'id' | 'topicId' | 'authorId' | 'parentReplyId' | 'deletedBy'
> & {
  id: ApiId
  topicId: ApiId
  authorId: ApiId
  parentReplyId: ApiId | null
  deletedBy: ApiId | null
}

function mapAdminReply(raw: RawAdminForumReplyItem): AdminForumReplyItem {
  return {
    ...raw,
    id: normalizeId(raw.id, 'reply id'),
    topicId: normalizeId(raw.topicId, 'topic id'),
    authorId: normalizeId(raw.authorId, 'author id'),
    parentReplyId: raw.parentReplyId == null ? null : normalizeId(raw.parentReplyId, 'parent reply id'),
    deletedBy: raw.deletedBy == null ? null : normalizeId(raw.deletedBy, 'deletedBy id'),
    imageUrls: Array.isArray(raw.imageUrls) ? raw.imageUrls : []
  }
}

export async function fetchAdminForumReplies(
  query: AdminForumReplyQuery = {},
  options: ApiRequestOptions = {}
): Promise<SpringPage<AdminForumReplyItem>> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<SpringPage<RawAdminForumReplyItem>>('/api/v1/admin/forum/replies', buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: {
        status: query.status,
        topicId: query.topicId == null || query.topicId === '' ? undefined : normalizeId(query.topicId, 'topic id'),
        userId: query.userId == null || query.userId === '' ? undefined : normalizeId(query.userId, 'user id'),
        keyword: query.keyword?.trim() || undefined,
        page: query.page,
        size: query.size
      }
    })),
    'api.admin.fetchAdminForumReplies'
  )
  return {
    ...page,
    content: (page.content ?? []).map(mapAdminReply)
  }
}

export async function highlightAdminForumReply(
  replyId: ApiId,
  highlighted: boolean,
  options: ApiRequestOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<string>(
      `/api/v1/admin/forum/replies/${encodeURIComponent(normalizeId(replyId, 'reply id'))}/highlight`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST', body: { highlighted } })
    ),
    'api.admin.highlightAdminForumReply'
  )
}

export async function deleteAdminForumReply(
  replyId: ApiId,
  reason?: string,
  options: ApiRequestOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<string>(
      `/api/v1/admin/forum/replies/${encodeURIComponent(normalizeId(replyId, 'reply id'))}/delete`,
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
  options: ApiRequestOptions = {}
): Promise<AdminForumModerator[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const rows = await unwrap(
    () => fetcher<AdminForumModerator[]>(
      `/api/v1/admin/forum/boards/${encodeURIComponent(normalizeId(boardId, 'board id'))}/moderators`,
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
  options: ApiRequestOptions
): Promise<string> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const normalizedBoardId = normalizeId(boardId, 'board id')
  const normalizedUserId = normalizeId(userId, 'user id')
  return unwrap(
    () => fetcher<string>(
      `/api/v1/admin/forum/boards/${encodeURIComponent(normalizedBoardId)}/${path}`,
      buildOptions({
        apiBase: options.apiBase, signal: options.signal,
        method: 'POST',
        body: { userId: normalizedUserId }
      })
    ),
    'api.admin.moderatorAction'
  )
}

export function grantAdminForumModerator(boardId: ApiId, userId: ApiId, options: ApiRequestOptions = {}) {
  return moderatorAction(boardId, userId, 'moderators', options)
}

export function revokeAdminForumModerator(boardId: ApiId, userId: ApiId, options: ApiRequestOptions = {}) {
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
  options: ApiRequestOptions = {}
): Promise<AdminForumModeratorApplication[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const rows = await unwrap(
    () => fetcher<ApiApplication[]>('/api/v1/admin/forum/moderators/applications',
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
  options: ApiRequestOptions = {}
): Promise<string> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<string>(
      `/api/v1/admin/forum/moderators/applications/${encodeURIComponent(normalizeId(id, 'application id'))}/${decision}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST', body: { note } })
    ),
    'api.admin.handleAdminForumModeratorApplication'
  )
}

// ---------- 话题与标签治理 ----------

export type AdminForumTagKind = 'TOPIC' | 'TAG'
export type AdminForumTagFilter = 'TOPIC' | 'TAG' | 'UNUSED'

export interface AdminForumTagItem {
  id: string
  kind: AdminForumTagKind
  name: string
  pinned: boolean
  usageCount: number
  publishedCount: number
  createdAt: string
}

export interface AdminForumTagPage {
  items: AdminForumTagItem[]
  page: number
  totalPages: number
  totalElements: number
}

export interface AdminForumTagMergeResult {
  sourceId: string
  sourceName: string
  target: AdminForumTagItem
  affectedTopics: number
}

export interface AdminForumTagPurgeResult {
  deletedCount: number
}

type ApiForumTagItem = Omit<AdminForumTagItem, 'id'> & { id: ApiId }
type ApiForumTagMergeResult = Omit<AdminForumTagMergeResult, 'sourceId' | 'target'> & {
  sourceId: ApiId
  target: ApiForumTagItem
}

function mapForumTag(raw: ApiForumTagItem): AdminForumTagItem {
  return {
    id: normalizeId(raw.id, 'forum tag id'),
    kind: raw.kind === 'TAG' ? 'TAG' : 'TOPIC',
    name: String(raw.name ?? ''),
    pinned: Boolean(raw.pinned),
    usageCount: Number(raw.usageCount ?? 0),
    publishedCount: Number(raw.publishedCount ?? 0),
    createdAt: String(raw.createdAt ?? '')
  }
}

export async function fetchAdminForumTags(
  request: { filter?: AdminForumTagFilter, keyword?: string, page?: number, size?: number } = {},
  options: ApiRequestOptions = {}
): Promise<AdminForumTagPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const trimmed = request.keyword?.trim()
  const raw = await unwrap(
    () => fetcher<SpringPage<ApiForumTagItem>>('/api/v1/admin/forum/tags', buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: {
        filter: request.filter ?? 'TOPIC',
        keyword: trimmed || undefined,
        page: request.page ?? 1,
        size: request.size ?? 20
      }
    })),
    'api.admin.fetchAdminForumTags'
  )
  return {
    items: (raw.content ?? []).map(mapForumTag),
    page: (raw.number ?? 0) + 1,
    totalPages: Number(raw.totalPages ?? 0),
    totalElements: Number(raw.totalElements ?? 0)
  }
}

export async function createAdminForumTag(
  payload: { kind?: AdminForumTagKind, name: string, pinned?: boolean },
  options: ApiRequestOptions = {}
): Promise<AdminForumTagItem> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const created = await unwrap(
    () => fetcher<ApiForumTagItem>('/api/v1/admin/forum/tags', buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      method: 'POST',
      body: {
        kind: payload.kind ?? 'TOPIC',
        name: payload.name,
        pinned: Boolean(payload.pinned)
      }
    })),
    'api.admin.createAdminForumTag'
  )
  return mapForumTag(created)
}

export async function renameAdminForumTag(
  tagId: ApiId,
  name: string,
  options: ApiRequestOptions = {}
): Promise<AdminForumTagItem> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const updated = await unwrap(
    () => fetcher<ApiForumTagItem>(
      `/api/v1/admin/forum/tags/${encodeURIComponent(normalizeId(tagId, 'forum tag id'))}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'PUT', body: { name } })
    ),
    'api.admin.renameAdminForumTag'
  )
  return mapForumTag(updated)
}

export async function pinAdminForumTag(
  tagId: ApiId,
  pinned: boolean,
  options: ApiRequestOptions = {}
): Promise<AdminForumTagItem> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const updated = await unwrap(
    () => fetcher<ApiForumTagItem>(
      `/api/v1/admin/forum/tags/${encodeURIComponent(normalizeId(tagId, 'forum tag id'))}/pin`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'PUT', body: { pinned } })
    ),
    'api.admin.pinAdminForumTag'
  )
  return mapForumTag(updated)
}

export async function mergeAdminForumTag(
  sourceTagId: ApiId,
  targetTagId: ApiId,
  options: ApiRequestOptions = {}
): Promise<AdminForumTagMergeResult> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(
    () => fetcher<ApiForumTagMergeResult>(
      `/api/v1/admin/forum/tags/${encodeURIComponent(normalizeId(sourceTagId, 'source tag id'))}/merge`,
      buildOptions({
        apiBase: options.apiBase,
        signal: options.signal,
        method: 'POST',
        body: { targetTagId: normalizeId(targetTagId, 'target tag id') }
      })
    ),
    'api.admin.mergeAdminForumTag'
  )
  return {
    sourceId: normalizeId(result.sourceId, 'source tag id'),
    sourceName: String(result.sourceName ?? ''),
    target: mapForumTag(result.target),
    affectedTopics: Number(result.affectedTopics ?? 0)
  }
}

export async function deleteAdminForumTag(
  tagId: ApiId,
  options: ApiRequestOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<void>(
      `/api/v1/admin/forum/tags/${encodeURIComponent(normalizeId(tagId, 'forum tag id'))}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'DELETE' })
    ),
    'api.admin.deleteAdminForumTag'
  )
}

export async function purgeUnusedAdminForumTags(
  options: ApiRequestOptions = {}
): Promise<AdminForumTagPurgeResult> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(
    () => fetcher<AdminForumTagPurgeResult>('/api/v1/admin/forum/tags/unused', buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      method: 'DELETE'
    })),
    'api.admin.purgeUnusedAdminForumTags'
  )
  return { deletedCount: Number(result.deletedCount ?? 0) }
}
