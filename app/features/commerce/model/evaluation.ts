/**
 * 商品评价的前端模型。
 *
 * <p>代码里叫 evaluation 而不是 review / rating：review 在本站是「上架审核」，
 * rating 是「内容分级」，两个词都被占了（与后端 V60 的命名说明一致）。界面上仍然叫「评价」。</p>
 *
 * <p>取值与后端一一对应：筛选值是后端枚举的小写形式，情感分档（好/中/差）由后端按星数算好下发，
 * 前端<strong>不</strong>自己判断几星算好评——分档规则只该在一处定义。</p>
 */

/** 后端 EvaluationSentiment：4–5 星好评、3 星中评、1–2 星差评。 */
export type EvaluationSentiment = 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE'

/** 商品页的筛选；与后端 EvaluationFilter 一一对应。 */
export type EvaluationFilter = 'all' | 'with_images' | 'positive' | 'neutral' | 'negative'

/** 商户后台的筛选：「待回复」是商户的日常待办。 */
export type EvaluationReplyFilter = 'all' | 'replied' | 'unreplied'

/** 平台处置台的筛选。 */
export type EvaluationVisibility = 'all' | 'visible' | 'hidden'

/** 平台处置台的重点巡检分档：全部、1–2 星差评、带晒图评价。 */
export type EvaluationModerationFocus = 'all' | 'negative' | 'with_images'

/** 屏蔽评价时的常用预设理由键。 */
export const EVALUATION_HIDE_REASON_PRESETS = [
  'advertising',
  'abuse',
  'astroturfing',
  'inappropriateImage',
  'offTopic'
] as const

export type EvaluationHideReasonPreset = typeof EVALUATION_HIDE_REASON_PRESETS[number]

/** 输入上限，与后端 ProductEvaluation / EvaluationImages 的常量及列宽一致。前端限制只是即时反馈。 */
export const EVALUATION_CONTENT_MAX_LENGTH = 500
export const EVALUATION_REPLY_MAX_LENGTH = 500
export const EVALUATION_HIDE_REASON_MAX_LENGTH = 200
/** 九宫格：与后端 EvaluationImages.MAX_IMAGES 一致。 */
export const EVALUATION_MAX_IMAGES = 9

export interface EvaluationAuthor {
  userId: string
  displayName: string
  avatar: string | null
}

export interface EvaluationReply {
  content: string
  repliedAt: string
}

/**
 * 公开可见的一条评价（商品页与商户后台是同一份）。
 *
 * <p>{@code author} 为 null 有三种情况：匿名评价与系统默认好评（服务端根本不下发作者），
 * 或作者账号已不存在。默认好评由 {@code systemDefault} 单独标出，其余两种都显示为「匿名买家」。</p>
 */
export interface PublicEvaluation {
  id: string
  productId: string
  /** 商户后台标注"评的是哪件"；商品页上为 null。 */
  productTitle: string | null
  score: number
  sentiment: EvaluationSentiment
  /** 只打星未写字时为 null。 */
  content: string | null
  imageUrls: string[]
  anonymous: boolean
  /** 系统默认好评（买家逾期未评，由系统记下）：没有文字，不当作买家的话来呈现。 */
  systemDefault: boolean
  author: EvaluationAuthor | null
  /** 所购规格；从旧站导入的评价没有订单行，为 null。 */
  skuName: string | null
  createdAt: string
  reply: EvaluationReply | null
}

/** 买家在自己订单上看到的评价：多了挂在哪条订单行、是否被屏蔽及理由。 */
export interface MyEvaluation {
  id: string
  orderLineId: string
  score: number
  content: string | null
  imageUrls: string[]
  anonymous: boolean
  systemDefault: boolean
  createdAt: string
  reply: EvaluationReply | null
  hidden: boolean
  hiddenReason: string | null
}

/** 商品页顶部的汇总。{@code averageScore} 为 null 表示"暂无评价"，不是 0 分。 */
export interface EvaluationSummary {
  total: number
  averageScore: number | null
  positive: number
  neutral: number
  negative: number
  withImages: number
  /** 其中系统默认好评的条数（已计入 total 与 positive），界面据此注明"含 N 条默认好评"。 */
  systemDefaults: number
  /** 1–5 星各几条，五个键都在。 */
  countByScore: Record<1 | 2 | 3 | 4 | 5, number>
}

/** 平台处置台看到的一条评价：总是带出作者（匿名只对公众匿名）。 */
export interface ModerationEvaluation {
  id: string
  productId: string
  productTitle: string | null
  productCoverUrl?: string | null
  orderLineId: string | null
  authorUserId: string
  authorName: string | null
  authorAvatar: string | null
  anonymous: boolean
  systemDefault: boolean
  score: number
  content: string | null
  imageUrls: string[]
  skuName: string | null
  createdAt: string
  replyContent: string | null
  repliedAt: string | null
  hiddenBy: string | null
  hiddenByName?: string | null
  hiddenReason: string | null
  hiddenAt: string | null
}

/** 买家提交的评价表单。 */
export interface EvaluationInput {
  score: number
  content: string | null
  imageUrls: string[]
  anonymous: boolean
}

/**
 * 好评率（整数百分比）；没有评价时为 null。
 *
 * <p>这里只做除法：「好评」的计数是后端按分档规则算好的，前端不重新数星星。</p>
 */
export function positiveRate(summary: EvaluationSummary): number | null {
  if (summary.total <= 0) return null
  return Math.round((summary.positive / summary.total) * 100)
}
