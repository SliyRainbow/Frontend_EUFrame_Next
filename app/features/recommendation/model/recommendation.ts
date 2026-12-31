import type { ContentFeedItem } from '../../content/model/feed'
import type { ContentTagRef } from '../../content/model/tag'

/**
 * 推荐理由那一路（与服务端 RecallChannel 同名）：关注的人发布的、兴趣标签、看过同一部的人也在看（协同过滤）、
 * 和他看过的作品标题相近（多半是同一系列）、近期热门、新发布。
 */
export const RECOMMENDATION_REASON_CHANNELS = ['FOLLOWING', 'INTEREST', 'SIMILAR', 'TITLE', 'TRENDING', 'FRESH', 'DISCOVERY'] as const
export type RecommendationReasonChannel = typeof RECOMMENDATION_REASON_CHANNELS[number]

export function isRecommendationReasonChannel(value: unknown): value is RecommendationReasonChannel {
  return typeof value === 'string' && (RECOMMENDATION_REASON_CHANNELS as readonly string[]).includes(value)
}

/**
 * 个性化推荐里一张卡片的推荐理由。subject 是佐证的名字：兴趣一路是标签名，相似、标题相近两路是他看过的那部作品的标题；
 * 其余几路不需要，或者佐证他现在已经看不到了，为 null——那时换一句不带名字的说法。
 */
export interface RecommendationReason {
  channel: RecommendationReasonChannel
  subject: string | null
}

/** 个性化推荐里的卡片：内容卡片的数据，外加推荐理由（热度排序、认不出的理由没有这一项）。 */
export interface RecommendationTracking {
  batchId: string
  type?: string
  category?: string
}

export type RecommendedFeedItem = ContentFeedItem & {
  recommendationReason?: RecommendationReason
  recommendationTracking?: RecommendationTracking
}

/** 后台「推荐效果」里一个推荐理由的曝光与点击（都按人去重）；clickRate 在没有曝光时为 null。 */
export interface ReasonMetrics {
  reason: RecommendationReasonChannel
  impressions: number
  clicks: number
  clickRate: number | null
}

export interface DailyReasonMetrics extends ReasonMetrics {
  /** 业务时区的日期，YYYY-MM-DD */
  date: string
}

/** totals：这段时间按理由的合计，每个理由一行、顺序固定；days：每天每个理由一行，没有数据的不列。 */
export interface HomeFeedMetrics {
  from: string
  to: string
  totals: ReasonMetrics[]
  days: DailyReasonMetrics[]
}

/** 浏览历史里的一条：最近一次什么时候看的，看的是哪部作品（与首页信息流同一套卡片）。 */
export const VIEW_HISTORY_MEDIA_TYPES = ['VIDEO', 'MUSIC', 'LITERATURE', 'GALLERY', 'GAME'] as const
export type ViewHistoryMediaType = typeof VIEW_HISTORY_MEDIA_TYPES[number]
export const VIEW_HISTORY_MAX_KEYWORD_LENGTH = 100

export interface ViewHistoryQuery {
  cursor?: string | null
  size?: number
  type?: ViewHistoryMediaType | 'ALL' | null
  keyword?: string | null
}

export interface ViewHistoryEntry {
  viewedAt: string
  content: ContentFeedItem
}

export interface ViewHistoryPage {
  hasStoredEntries: boolean
  entries: ViewHistoryEntry[]
  nextCursor: string | null
  hasMore: boolean
}

/**
 * 推荐的隐私开关。
 * - historyEnabled：是否记录新的浏览历史（关掉不删已有的，清空是另一个动作）
 * - personalizedEnabled：是否按兴趣推荐；关闭后与游客一样使用完整可见目录的加权轮换
 */
export interface RecommendationPrivacySetting {
  historyEnabled: boolean
  personalizedEnabled: boolean
}

/** 在详情页停留（页面可见）满这么久才算看过：点开就走的不记，免得历史和兴趣被误触带偏。 */
export const VIEW_DWELL_MS = 5_000

/** 他最多选这么多个兴趣（服务端同一个上限，超出的部分忽略）。 */
export const MAX_DECLARED_INTERESTS = 30

/** 兴趣引导里可以选的一个兴趣（规范标签）；selected 表示他已经选了。 */
export interface InterestOption extends ContentTagRef {
  selected: boolean
}

/**
 * 兴趣概览：
 * - options：后台配置的可选兴趣，按展示顺序
 * - declared：他选过的全部兴趣，包括后来不在选项里的（好让他能删掉）
 * - onboardingPending：首页该不该弹兴趣引导（还没答过、有可选的、开着个性化推荐）
 */
export interface InterestOverview {
  options: InterestOption[]
  declared: ContentTagRef[]
  onboardingPending: boolean
}

/**
 * 画像里的一个兴趣标签：推荐真正依据的那些。
 * weight 是相对权重（最强的为 1）；declared = 他自己选的，inferred = 从浏览、点赞、收藏里推出来的，两者可以同时成立。
 */
export interface InterestProfileTag extends ContentTagRef {
  weight: number
  declared: boolean
  inferred: boolean
}

/** personalized 为 false：他关掉了个性化推荐，服务端不推断兴趣，tags 为空。 */
export interface InterestProfile {
  personalized: boolean
  tags: InterestProfileTag[]
}

/**
 * 「不感兴趣」能对着说的东西：这部作品、它的作者、它的某个标签。
 * 作者与标签带上名字，撤销、提示时不必再查一次。
 */
export type NotInterestedTarget
  = | { kind: 'article', id: string }
    | { kind: 'author', id: string, name: string }
    | { kind: 'tag', id: string, name: string }

/** 一张推荐卡片的「不感兴趣」菜单：作者是他本人时为 null；标签只给与他兴趣对上的，最多三个。 */
export interface NotInterestedOptions {
  articleId: string
  author: { id: string, name: string } | null
  tags: ContentTagRef[]
}

export interface DismissedArticle {
  dismissedAt: string
  content: ContentFeedItem
}

export interface DismissedArticlePage {
  items: DismissedArticle[]
  /** 从 1 开始 */
  page: number
  totalPages: number
  totalElements: number
}

export interface MutedAuthor {
  id: string
  name: string
  avatarUrl: string | null
  mutedAt: string
}

export interface MutedTag extends ContentTagRef {
  mutedAt: string
}
