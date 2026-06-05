import type { ApiResult } from './resource-feed'

export interface VideoPlayerDTO {
  provider: 'artplayer'
  sourceUrl: string
  posterUrl: string
  duration: string
  danmakuCount: number
}

export interface VideoAuthorDTO {
  id: string
  nickname: string
  /** 等级数值；交给 LevelBadge 渲染分档配色（1-3 绿 / 4-6 蓝 / 7-9 紫 / 10+ 粉），与用户主页 ProfileHero 一致。 */
  level: number
  bio: string
  avatarUrl: string
  coverUrl: string
  followed: boolean
  /**
   * 作者侧栏统计项（视频数 / 关注 / 粉丝 …）。
   * `key` 是 i18n 锚点（`video.detail.author.stats.{key}`），渲染时优先用本地化文案；
   * 后端临时塞了未知 key 的统计项时，再退回到 `label` 直出。
   */
  stats: Array<{ key?: string; label: string; value: string }>
}

export interface VideoEpisodeDTO {
  id: string
  title: string
  duration: string
  active: boolean
  sourceUrl?: string
}

export interface VideoRecommendationDTO {
  id: string
  title: string
  uploader: string
  views: string
  duration: string
  coverUrl: string
}

export interface VideoCommentDTO {
  id: string
  /** 评论作者 ID（用于跳转到用户主页）。后端无值时为空字符串 */
  userId: string
  author: string
  avatarUrl: string
  content: string
  postedAt: string
  likes: number
  /** 当前登录用户是否已点赞此评论；匿名/未登录时一律 false */
  isLiked: boolean
  /** 子评论（回复）。根评论才有，子评论自身的 children 始终是空数组 */
  children?: VideoCommentDTO[]
  /** 被回复的用户名——子评论用，根评论为 undefined */
  replyToUser?: string
  /** 被回复的用户 id——回复时需要带给后端 */
  replyToUserId?: string
}

export interface VideoDanmakuDTO {
  text: string
  time: number
  color: string
  mode: 0 | 1 | 2
}

export interface VideoDetailDTO {
  id: string
  type: 'VIDEO'
  title: string
  publishedAt: string
  views: string
  likes: string
  description: string
  tags: string[]
  player: VideoPlayerDTO
  author: VideoAuthorDTO
  actions: Array<{ key: string; label: string; icon: string; count?: string }>
  episodes: VideoEpisodeDTO[]
  recommendations: VideoRecommendationDTO[]
  comments: VideoCommentDTO[]
  danmaku: VideoDanmakuDTO[]
  promotionImageUrl: string
}

// ============== Backend DTO shapes (mirroring ResourceDetailDTO) ==============

export interface BackendResourceFile {
  id: number
  resourceId: number
  fileName: string | null
  fileUrl: string | null
  fileSize: number | null
  fileType: string | null
  sortOrder: number | null
  createdAt: string | null
}

export interface BackendResource {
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
  price: number | string | null
  status: number | null
  viewCount: number | null
  likeCount: number | null
  createdAt: string | null
  updatedAt: string | null
}

export interface BackendAuthorInfo {
  id: number | null
  nickname: string | null
  username: string | null
  avatar: string | null
  /** 简介、横幅、等级——后端 ResourceDetailDTO.AuthorInfo 已补，前端原来从 extraAttrs 取（错的）*/
  bio: string | null
  banner: string | null
  level: number | null
  isFollowing: boolean | null
  /** 作者作品 / 关注 / 粉丝 计数——给作者卡片那 3 列统计用 */
  videoCount: number | null
  followingCount: number | null
  followerCount: number | null
}

export interface BackendResourceDetailDTO {
  resource: BackendResource
  files: BackendResourceFile[] | null
  author: BackendAuthorInfo | null
  /** 当前登录用户对资源的交互快照——之前要再调一次 /status 拿，现在合并到 detail 里 */
  liked: boolean | null
  collected: boolean | null
  /** 评论数（之前错用了 danmakuCount） */
  commentCount: number | null
  /** 收藏数（聚合查询）。后端 ResourceDetailDTO.favoriteCount */
  favoriteCount: number | null
}

export interface BackendDanmakuDTO {
  text: string | null
  time: number | null
  color: string | null
  mode: number | null
  userId: number | null
  resourceId: number | null
}

export interface BackendCommentUser {
  id: number | null
  nickname: string | null
  username: string | null
  avatar: string | null
}

export interface BackendComment {
  id: number
  resourceId: number | null
  userId: number | null
  content: string | null
  likeCount: number | null
  createTime: string | null
  parentId: number | null
  replyToUserId: number | null
  user?: BackendCommentUser | null
  replyToUser?: BackendCommentUser | null
  children?: BackendComment[] | null
  isLiked?: boolean | null
}

// ============== Fetcher abstraction (same convention as resource-feed) ==============

export interface VideoDetailFetchOptions {
  baseURL?: string
  headers?: Record<string, string>
  /** 'include' 让 ofetch 把同源 cookie 也带上——cookie 鉴权下必须 */
  credentials?: 'omit' | 'same-origin' | 'include'
}

export type VideoDetailFetcher = <T>(url: string, options?: VideoDetailFetchOptions) => Promise<ApiResult<T>>

function getDefaultFetcher(): VideoDetailFetcher {
  const fetcher = (globalThis as { $fetch?: VideoDetailFetcher }).$fetch
  if (!fetcher) {
    throw new Error('Nuxt $fetch is not available')
  }
  return fetcher
}

function buildOptions(apiBase?: string): VideoDetailFetchOptions {
  // cookie 鉴权统一带 cookie：让浏览器把 euframe_token 自动带到后端
  const opts: VideoDetailFetchOptions = { credentials: 'include' }
  if (apiBase) opts.baseURL = apiBase
  return opts
}

// ============== Backend → frontend mapping helpers ==============

const VIDEO_EXTENSIONS = ['.mp4', '.webm', '.mov', '.m3u8', '.mpd', '.mkv', '.ogv']

function isString(value: unknown): value is string {
  return typeof value === 'string'
}

function pickStringAttr(attrs: Record<string, unknown> | null | undefined, key: string): string | undefined {
  const value = attrs?.[key]
  return isString(value) && value.trim() ? value : undefined
}

function pickNumberAttr(attrs: Record<string, unknown> | null | undefined, key: string): number | undefined {
  const value = attrs?.[key]
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (isString(value) && value.trim() && !Number.isNaN(Number(value))) return Number(value)
  return undefined
}

function formatPublishedDate(value: string | null | undefined): string {
  if (!value) return ''
  const datePart = value.split('T')[0]
  if (!datePart) return value
  return datePart.replace(/-/g, '/')
}

function formatCount(value: number | null | undefined): string {
  const count = value ?? 0
  if (count >= 10000) return `${(count / 10000).toFixed(1)}万`
  return String(count)
}

function formatDanmakuColor(value: string | null | undefined): string {
  if (!value) return '#FFFFFF'
  return value.startsWith('#') ? value : `#${value}`
}

function clampDanmakuMode(value: number | null | undefined): 0 | 1 | 2 {
  if (value === 1) return 1
  if (value === 2) return 2
  return 0
}

function pickPrimaryVideoFile(files: BackendResourceFile[] | null | undefined): BackendResourceFile | undefined {
  if (!files?.length) return undefined
  const sorted = [...files].sort((a, b) => (a.sortOrder ?? Number.MAX_SAFE_INTEGER) - (b.sortOrder ?? Number.MAX_SAFE_INTEGER))
  const byType = sorted.find((file) => (file.fileType ?? '').toLowerCase().startsWith('video'))
  if (byType) return byType
  const byExt = sorted.find((file) => {
    const url = (file.fileUrl ?? '').toLowerCase()
    return VIDEO_EXTENSIONS.some((ext) => url.endsWith(ext))
  })
  return byExt ?? sorted[0]
}

function buildPlayer(resource: BackendResource, files: BackendResourceFile[] | null | undefined, danmakuCount: number): VideoPlayerDTO {
  const primary = pickPrimaryVideoFile(files)
  return {
    provider: 'artplayer',
    sourceUrl: primary?.fileUrl ?? pickStringAttr(resource.extraAttrs, 'sourceUrl') ?? '',
    posterUrl: resource.coverUrl ?? pickStringAttr(resource.extraAttrs, 'posterUrl') ?? '',
    duration: pickStringAttr(resource.extraAttrs, 'duration') ?? '00:00',
    danmakuCount
  }
}

function buildAuthor(author: BackendAuthorInfo | null | undefined, resource: BackendResource): VideoAuthorDTO {
  const id = author?.id ?? resource.authorId ?? 0
  const nickname = author?.nickname?.trim() || author?.username?.trim() || '未知用户'
  // 字段全部从 author 取——后端已补 bio/banner/level/videoCount/followingCount/followerCount。
  // 之前从 extraAttrs 取的旧路径删掉，避免"明明有数据但前端读不到"的二次 bug。
  return {
    id: String(id),
    nickname,
    level: author?.level ?? 1,
    bio: author?.bio?.trim() || '该用户还没有填写简介~',
    avatarUrl: author?.avatar ?? '',
    coverUrl: author?.banner ?? '',
    followed: Boolean(author?.isFollowing),
    stats: [
      { key: 'videos', label: '视频', value: formatCount(author?.videoCount ?? 0) },
      { key: 'following', label: '关注', value: formatCount(author?.followingCount ?? 0) },
      { key: 'followers', label: '粉丝', value: formatCount(author?.followerCount ?? 0) }
    ]
  }
}

function buildActions(resource: BackendResource, commentCount: number, favoriteCount: number): VideoDetailDTO['actions'] {
  const likeCount = resource.likeCount ?? 0
  return [
    { key: 'like', label: '点赞', icon: 'i-lucide-thumbs-up', count: formatCount(likeCount), countable: true },
    { key: 'favorite', label: '收藏', icon: 'i-lucide-star', count: formatCount(favoriteCount), countable: true },
    { key: 'comment', label: '评论', icon: 'i-lucide-message-square', count: formatCount(commentCount), countable: true },
    { key: 'download', label: '下载', icon: 'i-lucide-download' },
    { key: 'share', label: '分享', icon: 'i-lucide-share-2' }
  ]
}

function buildEpisodes(files: BackendResourceFile[] | null | undefined): VideoEpisodeDTO[] {
  if (!files?.length) return []
  const videoFiles = [...files]
    .filter((file) => Boolean(file.fileUrl))
    .sort((a, b) => (a.sortOrder ?? Number.MAX_SAFE_INTEGER) - (b.sortOrder ?? Number.MAX_SAFE_INTEGER))
  if (videoFiles.length < 2) return []
  return videoFiles.map((file, index) => ({
    id: String(file.id),
    title: file.fileName ?? `第 ${index + 1} 集`,
    duration: '',
    active: index === 0,
    sourceUrl: file.fileUrl ?? undefined
  }))
}

export function buildComment(comment: BackendComment): VideoCommentDTO {
  const user = comment.user
  const replyToUser = comment.replyToUser
  const createdAt = comment.createTime ?? ''
  const dto: VideoCommentDTO = {
    id: String(comment.id),
    userId: user?.id != null ? String(user.id) : '',
    author: user?.nickname?.trim() || user?.username?.trim() || '匿名用户',
    avatarUrl: user?.avatar ?? '',
    content: comment.content ?? '',
    postedAt: createdAt ? createdAt.replace('T', ' ').slice(0, 16) : '',
    likes: comment.likeCount ?? 0,
    isLiked: Boolean(comment.isLiked),
    children: (comment.children ?? []).map(buildComment)
  }
  if (replyToUser) {
    dto.replyToUser = replyToUser.nickname?.trim() || replyToUser.username?.trim() || '匿名用户'
    if (replyToUser.id != null) dto.replyToUserId = String(replyToUser.id)
  }
  return dto
}

function buildDanmaku(item: BackendDanmakuDTO): VideoDanmakuDTO {
  return {
    text: item.text ?? '',
    time: typeof item.time === 'number' && Number.isFinite(item.time) ? item.time : 0,
    color: formatDanmakuColor(item.color),
    mode: clampDanmakuMode(item.mode)
  }
}

export function mapBackendToVideoDetail(
  payload: BackendResourceDetailDTO,
  extras: { danmaku?: VideoDanmakuDTO[]; comments?: VideoCommentDTO[]; recommendations?: VideoRecommendationDTO[] } = {}
): VideoDetailDTO {
  const resource = payload.resource
  const danmaku = extras.danmaku ?? []
  const comments = extras.comments ?? []
  const recommendations = extras.recommendations ?? []
  return {
    id: String(resource.id),
    type: 'VIDEO',
    title: resource.title ?? '未命名视频',
    publishedAt: formatPublishedDate(resource.createdAt),
    views: formatCount(resource.viewCount),
    likes: formatCount(resource.likeCount),
    // 详情页"简介"对齐 resource.content（TEXT 长正文）。
    // resource.summary 是后端预留的"一句话短摘要"字段（VARCHAR(255)，列表卡片用），
    // 当前产品没有"短摘要 vs 长正文"的区分功能，且 WP 迁移期 summary 普遍被填成
    // title 文本——若沿用 summary || content 的回退会让详情页错显标题。
    // 未来上线列表页短预览时，单独再加一个 summary 字段映射，与本字段并列存在。
    description: (resource.content ?? '').trim() || '暂无简介',
    tags: resource.tags?.length ? resource.tags : ['VIDEO'],
    player: buildPlayer(resource, payload.files, danmaku.length),
    author: buildAuthor(payload.author, resource),
    // 评论数取后端 ResourceDetailDTO.commentCount（真实评论计数），
    // 之前误传了 danmaku.length——视频弹幕越多评论数越虚高，是个老 bug。
    actions: buildActions(resource, payload.commentCount ?? 0, payload.favoriteCount ?? 0),
    episodes: buildEpisodes(payload.files),
    recommendations,
    comments,
    danmaku,
    promotionImageUrl: pickStringAttr(resource.extraAttrs, 'promotionImageUrl') ?? ''
  }
}

// ============== Networked fetchers ==============

export interface FetchVideoDetailOptions {
  apiBase?: string
  authToken?: string
  fetcher?: VideoDetailFetcher
}

function buildAuthHeaders(token?: string): Record<string, string> | undefined {
  if (!token) return undefined
  return { Authorization: token.startsWith('Bearer ') ? token : `Bearer ${token}` }
}

async function unwrap<T>(promise: Promise<ApiResult<T>>, fallbackMessage: string): Promise<T> {
  const result = await promise
  if (result.code !== 200) {
    throw new Error(result.message || fallbackMessage)
  }
  return result.data
}

export async function fetchBackendVideoDetail(
  id: string,
  options: FetchVideoDetailOptions = {}
): Promise<BackendResourceDetailDTO> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const headers = buildAuthHeaders(options.authToken)
  const opts: VideoDetailFetchOptions = { ...buildOptions(options.apiBase), ...(headers ? { headers } : {}) }
  return unwrap(fetcher<BackendResourceDetailDTO>(`/api/content/resources/${encodeURIComponent(id)}`, opts), '视频详情加载失败')
}

export async function fetchVideoDanmaku(
  id: string,
  options: FetchVideoDetailOptions = {}
): Promise<VideoDanmakuDTO[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const list = await unwrap(
    fetcher<BackendDanmakuDTO[]>(`/api/content/resources/${encodeURIComponent(id)}/danmaku`, buildOptions(options.apiBase)),
    '弹幕加载失败'
  )
  return (list ?? []).map(buildDanmaku)
}

export async function fetchVideoComments(
  id: string,
  options: FetchVideoDetailOptions = {}
): Promise<VideoCommentDTO[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const headers = buildAuthHeaders(options.authToken)
  const opts: VideoDetailFetchOptions = { ...buildOptions(options.apiBase), ...(headers ? { headers } : {}) }
  const list = await unwrap(
    fetcher<BackendComment[]>(`/api/content/resources/${encodeURIComponent(id)}/comments`, opts),
    '评论加载失败'
  )
  return (list ?? []).map(buildComment)
}

/**
 * 拉取视频在看人数（REST 快照）。
 * 后端契约：GET /api/content/resources/{id}/stats -> { watching: number }
 * 用于 SSR / 首次渲染场景，WebSocket 连上后再以推送数据覆盖。
 */
export async function fetchVideoStats(
  id: string,
  options: FetchVideoDetailOptions = {}
): Promise<{ watching: number }> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const data = await unwrap(
    fetcher<{ watching?: number }>(`/api/content/resources/${encodeURIComponent(id)}/stats`, buildOptions(options.apiBase)),
    '在看人数加载失败'
  )
  const watching = typeof data?.watching === 'number' && Number.isFinite(data.watching)
    ? Math.max(0, Math.floor(data.watching))
    : 0
  return { watching }
}

/**
 * 拉取视频详情聚合数据：基础详情 + 弹幕历史 + 评论。
 * 任一辅助接口失败都不会阻塞主详情返回。
 */
export async function fetchVideoDetail(id: string, options: FetchVideoDetailOptions = {}): Promise<VideoDetailDTO> {
  const detail = await fetchBackendVideoDetail(id, options)
  const [danmaku, comments] = await Promise.all([
    fetchVideoDanmaku(id, options).catch(() => [] as VideoDanmakuDTO[]),
    fetchVideoComments(id, options).catch(() => [] as VideoCommentDTO[])
  ])
  return mapBackendToVideoDetail(detail, { danmaku, comments })
}

// ============== Empty / Prototype fallback ==============

/**
 * 默认空详情：所有列表均为空、所有文本为占位字符串、actions 计数为 0。
 * 用作 SSR/loading 阶段的初始结构占位，避免 prototype 假数据被误当成真实内容。
 */
export function createEmptyVideoDetail(id: string): VideoDetailDTO {
  return {
    id,
    type: 'VIDEO',
    title: '',
    publishedAt: '',
    // 未加载完时 views/likes 留空字符串，详情页头部条用 v-if 过滤掉，
    // 避免 "刷新一瞬间显示 0 浏览 / 0 点赞" 的虚假数字。
    views: '',
    likes: '',
    description: '',
    tags: [],
    player: {
      provider: 'artplayer',
      sourceUrl: '',
      posterUrl: '',
      duration: '00:00',
      danmakuCount: 0
    },
    author: {
      id: '',
      nickname: '',
      level: 1,
      bio: '',
      avatarUrl: '',
      coverUrl: '',
      followed: false,
      stats: []
    },
    // 操作栏空态：count 字段省略，配合 ResourceActionRail 的 loading + countable
    // 渲染骨架条占位；下载/分享非计数动作天然不显示数字。
    actions: [
      { key: 'like', label: '点赞', icon: 'i-lucide-thumbs-up', countable: true },
      { key: 'favorite', label: '收藏', icon: 'i-lucide-star', countable: true },
      { key: 'comment', label: '评论', icon: 'i-lucide-message-square', countable: true },
      { key: 'download', label: '下载', icon: 'i-lucide-download' },
      { key: 'share', label: '分享', icon: 'i-lucide-share-2' }
    ],
    episodes: [],
    recommendations: [],
    comments: [],
    danmaku: [],
    promotionImageUrl: ''
  }
}

export function createVideoDetailPrototype(id: string): VideoDetailDTO {
  return {
    id,
    type: 'VIDEO',
    title: '【马图记忆独家/教程】入门级教学：乌妈教你画小马！',
    publishedAt: '2025/9/6',
    views: '528',
    likes: '22',
    description: '【马图记忆独家/教程】入门级教学：乌妈教你画小马！本页为视频内页原型，播放器区域预留 Artplayer 与弹幕能力。',
    tags: ['VIDEO', '绘画教程', '小马', '入门教学'],
    player: {
      provider: 'artplayer',
      sourceUrl: '/prototype/video-detail/demo.mp4',
      posterUrl: '/prototype/video-detail/poster.svg',
      duration: '05:24',
      danmakuCount: 1
    },
    author: {
      id: 'exist',
      nickname: 'Exist',
      level: 1,
      bio: '该用户还没有填写简介~',
      avatarUrl: '/prototype/video-detail/author-avatar.svg',
      coverUrl: '/prototype/video-detail/author-cover.svg',
      followed: false,
      stats: [
        { label: '视频', value: '558' },
        { label: '关注', value: '0' },
        { label: '粉丝', value: '2.8k' }
      ]
    },
    actions: [
      { key: 'like', label: '点赞', icon: 'i-lucide-thumbs-up', count: '22' },
      { key: 'favorite', label: '收藏', icon: 'i-lucide-star', count: '5' },
      { key: 'comment', label: '评论', icon: 'i-lucide-message-square', count: '1' },
      { key: 'download', label: '下载', icon: 'i-lucide-download' },
      { key: 'share', label: '分享', icon: 'i-lucide-share-2' }
    ],
    episodes: [
      { id: 'ep-1', title: '头的画法', duration: '12:45', active: true },
      { id: 'ep-2', title: '身体画法', duration: '12:45', active: false },
      { id: 'ep-3', title: '鬃毛画法', duration: '12:45', active: false },
      { id: 'ep-4', title: '翅膀画法', duration: '12:45', active: false },
      { id: 'ep-5', title: '其他细节和补充', duration: '12:45', active: false }
    ],
    recommendations: [
      { id: 'rec-1', title: '【自制同人】凝彩全主剧阵：织色火焰', uploader: '用户1', views: '135 浏览', duration: '03:30', coverUrl: '/prototype/video-detail/recommendation-1.svg' },
      { id: 'rec-2', title: '当小马遇上口袋妖怪', uploader: '用户16', views: '163 浏览', duration: '04:12', coverUrl: '/prototype/video-detail/recommendation-2.svg' },
      { id: 'rec-3', title: '让瑞瑞开始吧', uploader: '用户', views: '230 浏览', duration: '02:48', coverUrl: '/prototype/video-detail/recommendation-3.svg' },
      { id: 'rec-4', title: 'Fluttershy 的秘密森林', uploader: '用户3', views: '275 浏览', duration: '05:20', coverUrl: '/prototype/video-detail/recommendation-4.svg' },
      { id: 'rec-5', title: '20 Percent Cooler! 经典片段', uploader: '用户9', views: '308 浏览', duration: '01:56', coverUrl: '/prototype/video-detail/recommendation-5.svg' }
    ],
    comments: [
      {
        id: 'comment-1',
        userId: '',
        author: 'User_JessDoodaa',
        avatarUrl: '/prototype/video-detail/comment-avatar.svg',
        content: '弓弓弓弓了 弓弓弓弓',
        postedAt: '03/19 18:25',
        likes: 0,
        isLiked: false,
        children: []
      }
    ],
    danmaku: [
      { text: '弓弓弓弓了 弓弓弓弓', time: 5, color: '#FFFFFF', mode: 0 }
    ],
    promotionImageUrl: '/prototype/video-detail/promotion.svg'
  }
}

export async function fetchVideoDetailPrototype(id: string): Promise<VideoDetailDTO> {
  return createVideoDetailPrototype(id)
}
