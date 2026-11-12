/**
 * 版主治理服务（前台）。
 *
 * 后端契约（euframe-forum ForumModerationController，对任意登录用户开放，
 * 具体权限由后端按「目标帖子所属版块的版主」判定，无权返回 403）：
 *   GET  /api/forum/moderation/scope                        我管哪些版块（游客得空）
 *   GET  /api/forum/moderation/queue?cursor&size            我管的版块里的待审帖
 *   GET  /api/forum/moderation/boards/{slug}/moderators     版块版主名单（公开）
 *   POST /api/forum/moderation/boards/{slug}/apply          申请当版主 { reason? }
 *   POST /api/forum/moderation/topics/{id}/review           审核 { approve, reason? }
 *   POST /api/forum/moderation/topics/{id}/pin              版内置顶 { value }
 *   POST /api/forum/moderation/topics/{id}/feature          精华 { value }
 *   POST /api/forum/moderation/topics/{id}/lock             锁定 { value }
 *   POST /api/forum/moderation/topics/{id}/hide             隐藏 { reason? }
 *   POST /api/forum/moderation/topics/{id}/restore          恢复
 *   POST /api/forum/moderation/topics/{id}/delete           删除 { reason? }
 *   POST /api/forum/moderation/topics/{id}/move             移动版块 { board }
 *   POST /api/forum/moderation/topics/{id}/accept/{replyId} 代楼主采纳
 *   POST /api/forum/moderation/replies/{id}/highlight       精彩回复 { value }
 *   POST /api/forum/moderation/replies/{id}/delete          删除回复 { reason? }
 *
 * 注意端点不在 /api/admin/** 下——那一段被后端限成 EDITOR，版主进不来。
 * 全站置顶、版块增改、版主任免不在此处：那些只有管理员能做，走 /api/admin/**。
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import type { ForumTopicPage } from './forum'

export interface ForumModeratorScope {
  /** 全站管理员（EDITOR/ADMIN）：不受版块限制，boardSlugs 无意义 */
  siteWide: boolean
  boardSlugs: string[]
}

export interface ForumBoardModerator {
  userId: string
  displayName: string
  avatarUrl: string
  grantedAt: string
}

export interface ForumModerationOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

/** 帖子上可执行的治理动作；与后端端点一一对应。 */
export type ForumTopicModerationAction =
  | { kind: 'review', approve: boolean, reason?: string }
  | { kind: 'pin', value: boolean }
  | { kind: 'feature', value: boolean }
  | { kind: 'lock', value: boolean }
  | { kind: 'hide', reason?: string }
  | { kind: 'restore' }
  | { kind: 'delete', reason?: string }
  | { kind: 'move', board: string }

export function fetchModeratorScope(options: ForumModerationOptions = {}): Promise<ForumModeratorScope> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<ForumModeratorScope>('/api/forum/moderation/scope', buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.forum.fetchModeratorScope'
  )
}

export function fetchBoardModerators(
  boardSlug: string,
  options: ForumModerationOptions = {}
): Promise<ForumBoardModerator[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<ForumBoardModerator[]>(
      `/api/forum/moderation/boards/${encodeURIComponent(boardSlug)}/moderators`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })
    ),
    'api.forum.fetchBoardModerators'
  )
}

/** 返回后端给的结果文案（"已通过"/"已在版内置顶"…），直接用于 toast。 */
export function moderateTopic(
  topicId: ApiId,
  action: ForumTopicModerationAction,
  options: ForumModerationOptions = {}
): Promise<string> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  // normalizeId 只保证非空，不保证是数字：进 URL 前一律编码，避免 id 里的字符拼出别的路径
  const id = encodeURIComponent(normalizeId(topicId, 'topic id'))
  const { path, body } = topicRequest(action)
  return unwrap(
    () => fetcher<string>(`/api/forum/moderation/topics/${id}/${path}`, buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      method: 'POST',
      body
    })),
    'api.forum.moderateTopic'
  )
}

/** 我管的版块里待审的帖子（先到先审）。列表流只查已发布，这是版主唯一看得到待审帖的入口。 */
export function fetchModerationQueue(
  request: { cursor?: string, size?: number } = {},
  options: ForumModerationOptions = {}
): Promise<ForumTopicPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<ForumTopicPage>('/api/forum/moderation/queue', buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: { cursor: request.cursor, size: request.size }
    })),
    'api.forum.fetchModerationQueue'
  )
}

/** 申请成为某版块的版主；重复提交后端幂等，返回的文案直接用于 toast。 */
export function applyForBoardModerator(
  boardSlug: string,
  reason: string | undefined,
  options: ForumModerationOptions = {}
): Promise<string> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<string>(
      `/api/forum/moderation/boards/${encodeURIComponent(boardSlug)}/apply`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST', body: { reason: trimmed(reason) } })
    ),
    'api.forum.applyForBoardModerator'
  )
}

/** 精彩回复标记（老站的"设为精彩"）。 */
export function moderateHighlightReply(
  replyId: ApiId,
  value: boolean,
  options: ForumModerationOptions = {}
): Promise<string> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<string>(
      `/api/forum/moderation/replies/${encodeURIComponent(normalizeId(replyId, 'reply id'))}/highlight`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST', body: { value } })
    ),
    'api.forum.moderateHighlightReply'
  )
}

/** 代替楼主采纳答案。 */
export function moderateAcceptReply(
  topicId: ApiId,
  replyId: ApiId,
  options: ForumModerationOptions = {}
): Promise<string> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<string>(
      `/api/forum/moderation/topics/${encodeURIComponent(normalizeId(topicId, 'topic id'))}`
        + `/accept/${encodeURIComponent(normalizeId(replyId, 'reply id'))}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST', body: {} })
    ),
    'api.forum.moderateAcceptReply'
  )
}

export function moderateDeleteReply(
  replyId: ApiId,
  reason: string | undefined,
  options: ForumModerationOptions = {}
): Promise<string> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<string>(`/api/forum/moderation/replies/${encodeURIComponent(normalizeId(replyId, 'reply id'))}/delete`, buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      method: 'POST',
      body: { reason: trimmed(reason) }
    })),
    'api.forum.moderateDeleteReply'
  )
}

function topicRequest(action: ForumTopicModerationAction): { path: string, body: Record<string, unknown> } {
  switch (action.kind) {
    case 'review':
      return { path: 'review', body: { approve: action.approve, reason: trimmed(action.reason) } }
    case 'pin':
      return { path: 'pin', body: { value: action.value } }
    case 'feature':
      return { path: 'feature', body: { value: action.value } }
    case 'lock':
      return { path: 'lock', body: { value: action.value } }
    case 'hide':
      return { path: 'hide', body: { reason: trimmed(action.reason) } }
    case 'restore':
      // 后端 restore 无请求体，但 POST 统一带空对象，避免 fetch 省略 Content-Type
      return { path: 'restore', body: {} }
    case 'delete':
      return { path: 'delete', body: { reason: trimmed(action.reason) } }
    case 'move':
      return { path: 'move', body: { board: action.board } }
  }
}

function trimmed(value: string | undefined): string | undefined {
  return value?.trim() || undefined
}
