/**
 * 论坛服务：对接 euframe-forum 的版块 / 主题帖 / 回复端点。
 *
 * 后端契约（Result<T> 包裹，id 一律是十进制字符串）：
 *   GET  /api/forum/boards                                   版块列表（含关注状态）
 *   GET  /api/forum/boards/{slug}                            版块详情
 *   PUT  /api/forum/boards/{slug}/follow                     关注版块（幂等）
 *   DELETE /api/forum/boards/{slug}/follow                   取消关注版块（幂等）
 *   GET  /api/forum/topics?board&sort&cursor&size            帖子流（首页含置顶区）
 *   POST /api/forum/topics                                   发帖（type/封面/话题/标签）
 *   GET  /api/forum/topics/{id}                              帖子详情（含 favorited/评分）
 *   POST /api/forum/topics/{id}/favorite                     收藏 toggle
 *   POST /api/forum/topics/{id}/accept/{replyId}             提问帖采纳
 *   GET  /api/forum/topics/{id}/replies?cursor&size&sort&authorOnly  楼层列表
 *   POST /api/forum/topics/{id}/replies                      回帖
 *
 * 本批新增端点：
 *   GET    /api/forum/topics/mine?status&cursor&size           我的帖子（含草稿/待审/被驳回）
 *   GET    /api/forum/topics/favorites?cursor&size             我收藏的帖子
 *   GET    /api/forum/users/{userId}/topics?cursor&size        某作者公开发布的帖子（个人主页）
 *   PUT    /api/forum/topics/{id}                              作者编辑（补丁语义）
 *   POST   /api/forum/topics/{id}/publish                      草稿发布
 *   DELETE /api/forum/topics/{id}                              作者删除（软删）
 *   DELETE /api/forum/topics/{id}/replies/{replyId}            作者删除回复
 *   POST   /api/forum/topics/{id}/score                        帖子加分/扣分 { delta: ±1 }
 *   GET    /api/forum/topics/{id}/replies/{replyId}/children   展开某主楼下的楼中楼
 * 帖子流 sort additionally 支持 hot（热度）与 score（评分）。
 *
 * 分页：cursor 由后端下发、前端原样回传，翻到底 nextCursor 为 null。
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'

export type ForumTopicSort = 'latest-reply' | 'newest' | 'hot' | 'score'

/** 列表栏目筛选（与排序正交），对齐老站论坛首页栏目。following 需登录。 */
export type ForumTopicFilter = 'all' | 'featured' | 'question' | 'solved' | 'poll' | 'following'
export type ForumTopicType = 'DISCUSSION' | 'QUESTION'
export type ForumTopicStatus = 'DRAFT' | 'PUBLISHED' | 'PENDING' | 'REJECTED' | 'HIDDEN' | 'DELETED'
/** asc/desc 按楼层序，hot 按点赞数倒序 */
export type ForumReplySort = 'asc' | 'desc' | 'hot'
export type ForumViewAccess = 'PUBLIC' | 'SIGNIN' | 'REPLY' | 'VIP'
export type ForumPollKind = 'SINGLE' | 'MULTIPLE' | 'PK'

export interface ForumPollOption {
  id: string
  label: string
  voteCount: number
}

export interface ForumPoll {
  id: string
  kind: ForumPollKind
  endAt: string | null
  ended: boolean
  voterCount: number
  options: ForumPollOption[]
  votedOptionIds: string[]
}

export interface ForumAuthor {
  id: string
  displayName: string
  avatarUrl: string
}

export interface ForumLabel {
  id: string
  kind: 'TOPIC' | 'TAG'
  name: string
}

/** 版块阅读门槛（老站 plate 的 allow_view）：不达标的人连帖子都不列出来 */
export type ForumBoardViewAccess = 'PUBLIC' | 'SIGNIN' | 'VIP'
/** 版块发帖门槛（老站 plate 的 add_limit） */
export type ForumBoardPostAccess = 'ALL' | 'SIGNIN' | 'VIP' | 'MODERATOR'

export interface ForumBoard {
  id: string
  slug: string
  name: string
  description: string
  icon: string
  /** 版块分类（老站 plate_cat）；未分类时为空串 */
  categorySlug: string
  categoryName: string
  viewAccess: ForumBoardViewAccess
  postAccess: ForumBoardPostAccess
  topicCount: number
  replyCount: number
  followCount: number
  followed: boolean
  lastActiveAt: string | null
}

export interface ForumTopicSummary {
  id: string
  boardSlug: string
  boardName: string
  type: ForumTopicType
  status: ForumTopicStatus
  solved: boolean
  title: string
  excerpt: string
  coverImage: string
  author: ForumAuthor
  labels: ForumLabel[]
  pinnedScope: 'NONE' | 'BOARD' | 'GLOBAL'
  featured: boolean
  locked: boolean
  viewCount: number
  replyCount: number
  favoriteCount: number
  /** 帖子评分总分（老站的加分/扣分，可为负） */
  scoreTotal: number
  lastReplyAt: string
  createdAt: string
}

export interface ForumTopicDetail {
  id: string
  boardSlug: string
  boardName: string
  type: ForumTopicType
  solved: boolean
  acceptedReplyId: string | null
  status: ForumTopicStatus
  title: string
  contentHtml: string
  coverImage: string
  viewAccess: ForumViewAccess
  /** 帖子级阅读门槛是否已满足；false 时 contentHtml 为空 */
  accessible: boolean
  author: ForumAuthor
  labels: ForumLabel[]
  poll: ForumPoll | null
  pinnedScope: 'NONE' | 'BOARD' | 'GLOBAL'
  featured: boolean
  locked: boolean
  viewCount: number
  replyCount: number
  favoriteCount: number
  favorited: boolean
  scoreTotal: number
  /** 我给这帖打的净分，未登录或没打过是 0 */
  myScore: number
  createdAt: string
  /** 楼主账号已被封禁 */
  authorBanned: boolean
  /**
   * 封禁作者的帖子对普通读者屏蔽：title / contentHtml / coverImage 为空串，labels 为空，poll 为 null，
   * 也不再接受评分、收藏与投票（后端 403）。版主与管理员照常看原文，此时只有 authorBanned 为 true。
   */
  contentMasked: boolean
}

export interface ForumTopicPage {
  pinned: ForumTopicSummary[]
  items: ForumTopicSummary[]
  nextCursor: string | null
  hasMore: boolean
}

export interface ForumReply {
  id: string
  floorNo: number | null
  author: ForumAuthor
  contentHtml: string
  replyToUserId: string | null
  replyToUserName: string | null
  accepted: boolean
  likeCount: number
  liked: boolean
  /** 版主标记的精彩回复；帖子顶部单独成块 */
  highlighted: boolean
  /** 楼中楼总数；children 只带前几条，超出部分按需展开 */
  childCount: number
  createdAt: string
  children: ForumReply[]
  /** 回复者账号已被封禁 */
  authorBanned: boolean
  /** 封禁作者的楼层对普通读者屏蔽：楼层照留，contentHtml 为空串；版主与管理员照常看原文 */
  contentMasked: boolean
}

export interface ForumReplyPage {
  items: ForumReply[]
  /** 本帖的精彩回复，只在第一页下发 */
  highlighted: ForumReply[]
  nextCursor: string | null
  hasMore: boolean
}

/** 某个主楼下楼中楼的分页结果。 */
export interface ForumReplyChildPage {
  items: ForumReply[]
  nextCursor: string | null
  hasMore: boolean
}

export interface ForumToggleStatus {
  active: boolean
  count: number
}

export interface ForumFollowStatus {
  followed: boolean
  count: number
}

export interface ForumServiceOptions {
  apiBase?: string
  fetcher?: Fetcher
  /** 读接口用：useAsyncData dedupe:'cancel' 切换维度时中断在途请求 */
  signal?: AbortSignal
}

export interface ForumTopicListRequest {
  board?: string
  sort?: ForumTopicSort
  filter?: ForumTopicFilter
  cursor?: string
  size?: number
}

export interface CreateForumTopicPayload {
  board: string
  title: string
  content: string
  type: ForumTopicType
  coverImage?: string
  topic?: string
  tags?: string[]
  viewAccess?: ForumViewAccess
  poll?: { kind: ForumPollKind, durationDays?: number, options: string[] }
  /** true 存为草稿（仅创作者中心可见），false/缺省按先审后发判定发布 */
  draft?: boolean
}

/** 作者编辑载荷（补丁语义：缺省字段不变；话题/标签整体重设；board/type/poll 仅草稿可改）。 */
export interface UpdateForumTopicPayload {
  board?: string
  title?: string
  content?: string
  type?: ForumTopicType
  coverImage?: string
  topic?: string
  tags?: string[]
  viewAccess?: ForumViewAccess
  poll?: { kind: ForumPollKind, durationDays?: number, options: string[] }
}

export async function fetchForumBoards(options: ForumServiceOptions = {}): Promise<ForumBoard[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<ForumBoard[]>('/api/forum/boards', buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.forum.fetchForumBoards'
  )
}

/**
 * 按意图设置版块关注：follow 为 true 关注、false 取消，重复调用结果不变。
 * 没有翻转：页面上的关注状态稍一过时（在另一个标签页里取关过），翻转就会翻错方向。
 */
export async function setForumBoardFollowing(
  slug: string,
  follow: boolean,
  options: ForumServiceOptions = {}
): Promise<ForumFollowStatus> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<ForumFollowStatus>(
      `/api/forum/boards/${encodeURIComponent(slug)}/follow`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: follow ? 'PUT' : 'DELETE' })
    ),
    follow ? 'api.forum.followForumBoard' : 'api.forum.unfollowForumBoard'
  )
}

export async function fetchForumTopics(
  request: ForumTopicListRequest = {},
  options: ForumServiceOptions = {}
): Promise<ForumTopicPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<ForumTopicPage>('/api/forum/topics', buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: {
        board: request.board || undefined,
        sort: request.sort,
        filter: request.filter && request.filter !== 'all' ? request.filter : undefined,
        cursor: request.cursor,
        size: request.size
      }
    })),
    'api.forum.fetchForumTopics'
  )
}

export async function fetchForumTopic(
  id: ApiId,
  options: ForumServiceOptions = {}
): Promise<ForumTopicDetail> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<ForumTopicDetail>(
      `/api/forum/topics/${encodeURIComponent(normalizeId(id, 'topic id'))}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })
    ),
    'api.forum.fetchForumTopic'
  )
}

export async function createForumTopic(
  payload: CreateForumTopicPayload,
  options: ForumServiceOptions = {}
): Promise<ForumTopicDetail> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<ForumTopicDetail>('/api/forum/topics', buildOptions({
      apiBase: options.apiBase, signal: options.signal,
      method: 'POST',
      body: payload
    })),
    'api.forum.createForumTopic'
  )
}

export async function updateForumTopic(
  id: ApiId,
  payload: UpdateForumTopicPayload,
  options: ForumServiceOptions = {}
): Promise<ForumTopicDetail> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<ForumTopicDetail>(
      `/api/forum/topics/${encodeURIComponent(normalizeId(id, 'topic id'))}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'PUT', body: payload })
    ),
    'api.forum.updateForumTopic'
  )
}

export async function publishForumTopic(
  id: ApiId,
  options: ForumServiceOptions = {}
): Promise<ForumTopicDetail> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<ForumTopicDetail>(
      `/api/forum/topics/${encodeURIComponent(normalizeId(id, 'topic id'))}/publish`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST' })
    ),
    'api.forum.publishForumTopic'
  )
}

export async function deleteForumTopic(
  id: ApiId,
  options: ForumServiceOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<boolean>(
      `/api/forum/topics/${encodeURIComponent(normalizeId(id, 'topic id'))}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'DELETE' })
    ),
    'api.forum.deleteForumTopic'
  )
}

export async function deleteForumReply(
  topicId: ApiId,
  replyId: ApiId,
  options: ForumServiceOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<boolean>(
      `/api/forum/topics/${encodeURIComponent(normalizeId(topicId, 'topic id'))}`
        + `/replies/${encodeURIComponent(normalizeId(replyId, 'reply id'))}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'DELETE' })
    ),
    'api.forum.deleteForumReply'
  )
}

export async function fetchMyForumTopics(
  request: { status?: ForumTopicStatus, cursor?: string, size?: number } = {},
  options: ForumServiceOptions = {}
): Promise<ForumTopicPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<ForumTopicPage>('/api/forum/topics/mine', buildOptions({
      apiBase: options.apiBase, signal: options.signal,
      query: { status: request.status, cursor: request.cursor, size: request.size }
    })),
    'api.forum.fetchMyForumTopics'
  )
}

/**
 * 我收藏的帖子，按收藏时间倒序。
 *
 * <p>只能查自己——后端从登录态取 userId，不接受 userId 参数。
 * 帖子收藏是私有数据，别人主页上看不到。</p>
 */
export async function fetchMyFavoriteForumTopics(
  request: { cursor?: string, size?: number } = {},
  options: ForumServiceOptions = {}
): Promise<ForumTopicPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<ForumTopicPage>('/api/forum/topics/favorites', buildOptions({
      apiBase: options.apiBase, signal: options.signal,
      query: { cursor: request.cursor, size: request.size }
    })),
    'api.forum.fetchMyFavoriteForumTopics'
  )
}

export async function fetchUserForumTopics(
  userId: ApiId,
  request: { cursor?: string, size?: number } = {},
  options: ForumServiceOptions = {}
): Promise<ForumTopicPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<ForumTopicPage>(
      `/api/forum/users/${encodeURIComponent(normalizeId(userId, 'user id'))}/topics`,
      buildOptions({
        apiBase: options.apiBase, signal: options.signal,
        query: { cursor: request.cursor, size: request.size }
      })
    ),
    'api.forum.fetchUserForumTopics'
  )
}

/** 帖子评分状态：总分 + 我的净分。 */
export interface ForumScoreState {
  total: number
  mine: number
}

/**
 * 给帖子加分 / 扣分。delta 只能是 +1 或 -1；每人对同一帖累计 ±5，
 * 超额、给自己的帖子评分都由后端拒绝并给出文案。
 */
export async function rateForumTopic(
  id: ApiId,
  delta: 1 | -1,
  options: ForumServiceOptions = {}
): Promise<ForumScoreState> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<ForumScoreState>(
      `/api/forum/topics/${encodeURIComponent(normalizeId(id, 'topic id'))}/score`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST', body: { delta } })
    ),
    'api.forum.rateForumTopic'
  )
}

export async function toggleForumTopicFavorite(
  id: ApiId,
  options: ForumServiceOptions = {}
): Promise<ForumToggleStatus> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<ForumToggleStatus>(
      `/api/forum/topics/${encodeURIComponent(normalizeId(id, 'topic id'))}/favorite`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST' })
    ),
    'api.forum.toggleForumTopicFavorite'
  )
}

export async function acceptForumReply(
  topicId: ApiId,
  replyId: ApiId,
  options: ForumServiceOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<boolean>(
      `/api/forum/topics/${encodeURIComponent(normalizeId(topicId, 'topic id'))}`
        + `/accept/${encodeURIComponent(normalizeId(replyId, 'reply id'))}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST' })
    ),
    'api.forum.acceptForumReply'
  )
}

export async function voteForumPoll(
  topicId: ApiId,
  optionIds: string[],
  options: ForumServiceOptions = {}
): Promise<ForumPoll> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<ForumPoll>(
      `/api/forum/topics/${encodeURIComponent(normalizeId(topicId, 'topic id'))}/poll/votes`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST', body: { optionIds } })
    ),
    'api.forum.voteForumPoll'
  )
}

export async function fetchRelatedForumTopics(
  topicId: ApiId,
  size = 5,
  options: ForumServiceOptions = {}
): Promise<ForumTopicSummary[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<ForumTopicSummary[]>(
      `/api/forum/topics/${encodeURIComponent(normalizeId(topicId, 'topic id'))}/related`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, query: { size } })
    ),
    'api.forum.fetchRelatedForumTopics'
  )
}

export async function fetchForumReplies(
  topicId: ApiId,
  request: { cursor?: string, size?: number, sort?: ForumReplySort, authorOnly?: boolean } = {},
  options: ForumServiceOptions = {}
): Promise<ForumReplyPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<ForumReplyPage>(
      `/api/forum/topics/${encodeURIComponent(normalizeId(topicId, 'topic id'))}/replies`,
      buildOptions({
        apiBase: options.apiBase,
        signal: options.signal,
        query: {
          cursor: request.cursor,
          size: request.size,
          sort: request.sort,
          authorOnly: request.authorOnly ? true : undefined
        }
      })
    ),
    'api.forum.fetchForumReplies'
  )
}

/** 展开某个主楼下的楼中楼（首屏只带前几条，其余按需翻页）。 */
export async function fetchForumReplyChildren(
  topicId: ApiId,
  replyId: ApiId,
  request: { cursor?: string, size?: number } = {},
  options: ForumServiceOptions = {}
): Promise<ForumReplyChildPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<ForumReplyChildPage>(
      `/api/forum/topics/${encodeURIComponent(normalizeId(topicId, 'topic id'))}`
        + `/replies/${encodeURIComponent(normalizeId(replyId, 'reply id'))}/children`,
      buildOptions({
        apiBase: options.apiBase, signal: options.signal,
        query: { cursor: request.cursor, size: request.size }
      })
    ),
    'api.forum.fetchForumReplyChildren'
  )
}

export async function createForumReply(
  topicId: ApiId,
  payload: { content: string, parentReplyId?: string, replyToUserId?: string },
  options: ForumServiceOptions = {}
): Promise<ForumReply> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<ForumReply>(
      `/api/forum/topics/${encodeURIComponent(normalizeId(topicId, 'topic id'))}/replies`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST', body: payload })
    ),
    'api.forum.createForumReply'
  )
}

export async function toggleForumReplyReaction(
  topicId: ApiId,
  replyId: ApiId,
  options: ForumServiceOptions = {}
): Promise<ForumToggleStatus> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<ForumToggleStatus>(
      `/api/forum/topics/${encodeURIComponent(normalizeId(topicId, 'topic id'))}`
        + `/replies/${encodeURIComponent(normalizeId(replyId, 'reply id'))}/reaction`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST' })
    ),
    'api.forum.toggleForumReplyReaction'
  )
}
