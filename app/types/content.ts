/**
 * 可进入「更多内容」推荐位的作品类型，也是推荐补齐时的遍历顺序。
 * 类型由数组派生：新增作品类型只改这一处，映射器与补齐逻辑自动跟随，
 * 不会再出现「类型联合、映射器白名单、补齐列表」三处各自漂移的情况。
 * 新增前先确认 article-detail-route 的 DETAIL_ROUTE_BASE 已有对应详情路由。
 */
export const RECOMMENDABLE_CONTENT_TYPES = ['VIDEO', 'MUSIC', 'GALLERY', 'GAME', 'LITERATURE'] as const

export type RecommendableContentType = typeof RECOMMENDABLE_CONTENT_TYPES[number]

export function isRecommendableContentType(value: string | null | undefined): value is RecommendableContentType {
  return !!value && (RECOMMENDABLE_CONTENT_TYPES as readonly string[]).includes(value)
}

export interface ContentRecommendationItem {
  id: string
  type: RecommendableContentType
  title: string
  coverUrl: string
  author: string
  avatarUrl?: string | null
  duration: string
  views: string
}

export interface VideoCardData {
  id: string
  title: string
  coverUrl?: string | null
  uploader: string
  avatarUrl?: string | null
  avatarHue: number
  plays: string
  danmaku: string
  duration: string
  relativeTime: string
  followed: boolean
  thumbHue: number
}

/**
 * 游戏分区卡片数据。比 VisualCardData 多三件东西：
 *   - engine：右上角徽章（Unity / Unreal / Godot / Ren'Py），种类一眼分辨
 *   - summary：标题下一行简介
 *   - tags + views/likes：底部信息条
 * 缺 cover 时按 thumbHue 兜底渐变；缺 engine 时不渲染徽章（不放占位文字）。
 */
export interface GameCardData {
  id: string
  title: string
  summary: string
  author: string
  avatarUrl?: string | null
  coverUrl?: string | null
  ratio: '16:9' | '1:1' | '4:5'
  thumbHue: number
  engine?: string
  tags: string[]
  views: string
  likes: string
  ago: string
}

/**
 * 图库卡片数据。设计参考 DeviantArt：
 *   - 卡片本体 = 一张图（chromeless tile），无白底/无下方标题区
 *   - 标题 / 作者 / 点赞 / 浏览全部走 hover 浮层
 *   - 作者带头像（跟视频卡同款），缺图时按 i-lucide-user 兜底
 *   - tags 留作前端 genre 过滤的语义来源（卡内不再渲染，由分区页 genre 条承担）
 */
export interface GalleryCardData {
  id: string
  title: string
  author: string
  avatarUrl?: string | null
  coverUrl?: string | null
  coverWidth?: number | null
  coverHeight?: number | null
  ratio: '16:9' | '1:1' | '4:5'
  thumbHue: number
  likes: string
  views: string
  ago: string
  tags: string[]
}

/**
 * 文学专属卡（区别于首页/搜索复用的 ReadingCardData）。
 *   - 比 ReadingCardData 多 views / likes，撑起"阅读人数"层级
 *   - summary 在分区页放宽到 2 行——比首页瀑布流的 line-clamp-1 信息更厚
 *   - readingMinutes：估读时长，由 mapper 从字数推算（300 字/分钟），
 *     给"想读 / 已读"层级再补一条决策线索
 *   - 作者带头像（跟视频卡同款），缺图时按 i-lucide-user 兜底
 */
export interface LiteratureBookData {
  id: string
  title: string
  summary: string
  author: string
  avatarUrl?: string | null
  words: string
  views: string
  likes: string
  tags: string[]
  coverUrl?: string | null
  readingMinutes: number
}
