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
  summary?: string
  editorRecommendation?: string
  coverUrl?: string | null
  uploader: string
  avatarUrl?: string | null
  avatarHue: number
  plays: string
  likes?: string
  danmaku: string
  duration: string
  relativeTime: string
  followed: boolean
  thumbHue: number
  tags: string[]
}

/** 游戏作品卡片的展示字段，包括摘要、引擎、标签和互动统计。 */
export interface GameCardData {
  id: string
  title: string
  summary: string
  editorRecommendation?: string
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
 *   - 标题 / 作者 / 点赞 / 浏览使用图内浮层，手机常显简短资料
 *   - 作者带头像（跟视频卡同款），缺图时按 i-lucide-user 兜底
 *   - 简介和标签在桌面悬浮显示，手机通过详情入口展开；标签独立跳转到搜索
 */
export interface GalleryCardData {
  id: string
  title: string
  summary?: string
  editorRecommendation?: string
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

/** 文学作品卡片展示字段；阅读时长采用后端预览值，未知时不显示。 */
export interface LiteratureBookData {
  id: string
  title: string
  summary: string
  editorRecommendation?: string
  author: string
  avatarUrl?: string | null
  words: string
  views: string
  likes: string
  tags: string[]
  coverUrl?: string | null
  readingMinutes: number
}
