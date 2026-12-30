/**
 * 论坛板块、主题和回复的 API 与传输模型。
 *
 * 标识符统一为十进制字符串，游标由服务端生成并原样回传；业务状态和权限由后端校验。
 */
import { buildOptions, getDefaultFetcher, unwrap, type Fetcher, requestResource, type ResourceRequest } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'

export type ForumTopicSort = 'latest-reply' | 'newest' | 'hot' | 'score'

/** 列表栏目筛选（与排序正交），对齐老站论坛首页栏目。following 需登录。 */
export type ForumTopicFilter = 'all' | 'featured' | 'question' | 'solved' | 'poll' | 'following'
export type ForumTopicType = 'DISCUSSION' | 'QUESTION'
export type ForumTopicStatus = 'DRAFT' | 'PUBLISHED' | 'PENDING' | 'REJECTED' | 'DELETED'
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
  level?: number | null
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
  /** 帖子保存的门槛，独立于当前访客看到的版块门槛。 */
  topicViewAccess?: ForumViewAccess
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
  version?: number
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
  /** 最近一次编辑时间 */
  editedAt?: string | null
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
  subject?: string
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
  poll?: { kind: ForumPollKind, durationDays?: number, keepDeadline?: boolean, options: string[] }
  version?: number
}

export async function fetchForumBoards(options: ForumServiceOptions = {}): Promise<ForumBoard[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<ForumBoard[]>('/api/v1/forum/boards', buildOptions({ apiBase: options.apiBase, signal: options.signal })),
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
      `/api/v1/forum/boards/${encodeURIComponent(slug)}/follow`,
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
    () => fetcher<ForumTopicPage>('/api/v1/forum/topics', buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: {
        board: request.board || undefined,
        subject: request.subject ? normalizeId(request.subject, 'subject id') : undefined,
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
      `/api/v1/forum/topics/${encodeURIComponent(normalizeId(id, 'topic id'))}`,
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
    () => fetcher<ForumTopicDetail>('/api/v1/forum/topics', buildOptions({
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
      `/api/v1/forum/topics/${encodeURIComponent(normalizeId(id, 'topic id'))}`,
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
      `/api/v1/forum/topics/${encodeURIComponent(normalizeId(id, 'topic id'))}/publish`,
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
      `/api/v1/forum/topics/${encodeURIComponent(normalizeId(id, 'topic id'))}`,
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
      `/api/v1/forum/topics/${encodeURIComponent(normalizeId(topicId, 'topic id'))}`
        + `/replies/${encodeURIComponent(normalizeId(replyId, 'reply id'))}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'DELETE' })
    ),
    'api.forum.deleteForumReply'
  )
}

export async function editForumReply(
  topicId: ApiId,
  replyId: ApiId,
  content: string,
  options: ForumServiceOptions = {}
): Promise<ForumReply> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<ForumReply>(
      `/api/v1/forum/topics/${encodeURIComponent(normalizeId(topicId, 'topic id'))}`
        + `/replies/${encodeURIComponent(normalizeId(replyId, 'reply id'))}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'PATCH', body: { content } })
    ),
    'api.forum.editForumReply'
  )
}

export async function fetchMyForumTopics(
  request: { status?: ForumTopicStatus, cursor?: string, size?: number } = {},
  options: ForumServiceOptions = {}
): Promise<ForumTopicPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<ForumTopicPage>('/api/v1/forum/topics/mine', buildOptions({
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
    () => fetcher<ForumTopicPage>('/api/v1/forum/topics/favorites', buildOptions({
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
      `/api/v1/forum/users/${encodeURIComponent(normalizeId(userId, 'user id'))}/topics`,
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
      `/api/v1/forum/topics/${encodeURIComponent(normalizeId(id, 'topic id'))}/score`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST', body: { delta } })
    ),
    'api.forum.rateForumTopic'
  )
}

export function setForumTopicFavorite(topicId: ApiId, active: boolean, options: ResourceRequest = {}): Promise<{ active: boolean; count: number }> {
  return requestResource(`/api/v1/me/favorites/topics/${encodeURIComponent(normalizeId(topicId, 'topic id'))}`,
    { ...options, method: active ? 'PUT' : 'DELETE' }, 'api.forum.toggleForumTopicFavorite')
}

export async function acceptForumReply(
  topicId: ApiId,
  replyId: ApiId,
  options: ForumServiceOptions = {}
): Promise<void> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  await unwrap(
    () => fetcher<boolean>(
      `/api/v1/forum/topics/${encodeURIComponent(normalizeId(topicId, 'topic id'))}`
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
      `/api/v1/forum/topics/${encodeURIComponent(normalizeId(topicId, 'topic id'))}/poll/votes`,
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
      `/api/v1/forum/topics/${encodeURIComponent(normalizeId(topicId, 'topic id'))}/related`,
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
      `/api/v1/forum/topics/${encodeURIComponent(normalizeId(topicId, 'topic id'))}/replies`,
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
      `/api/v1/forum/topics/${encodeURIComponent(normalizeId(topicId, 'topic id'))}`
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
      `/api/v1/forum/topics/${encodeURIComponent(normalizeId(topicId, 'topic id'))}/replies`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: 'POST', body: payload })
    ),
    'api.forum.createForumReply'
  )
}

export async function setForumReplyReaction(
  topicId: ApiId,
  replyId: ApiId,
  active: boolean,
  options: ForumServiceOptions = {}
): Promise<ForumToggleStatus> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<ForumToggleStatus>(
      `/api/v1/forum/topics/${encodeURIComponent(normalizeId(topicId, 'topic id'))}`
        + `/replies/${encodeURIComponent(normalizeId(replyId, 'reply id'))}/reactions/like`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal, method: active ? 'PUT' : 'DELETE' })
    ),
    'api.forum.setForumReplyReaction'
  )
}
