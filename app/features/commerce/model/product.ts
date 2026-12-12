/**
 * 商品的前端模型。
 *
 * <p>取值与后端 `ProductStatus` 一一对应；数据库的 CHECK 约束也是同一套，
 * 三处必须同时改，否则会出现界面显示不出来、或写入被数据库拒绝。</p>
 *
 * <p>商户只卖实物：站内装扮今后放进单独的系统商城、内容通行证在用户中心购买，都不是商户商品，
 * 所以商品没有「形态」与「发放类型」，规格也没有发放参数。</p>
 */
export type ProductStatus = 'DRAFT' | 'IN_REVIEW' | 'LISTED' | 'REJECTED' | 'DELISTED' | 'SUSPENDED'

/**
 * 输入长度上限，与后端 `ProductListing` / `ProductSku` 的常量及数据库列宽一致。
 *
 * 前端限制只是即时反馈，真正的把关在后端——绕过界面直接调接口时，
 * 领域值对象仍会以可翻译的业务错误拒绝超长值。
 */
export const PRODUCT_TITLE_MAX_LENGTH = 120
export const PRODUCT_SUBTITLE_MAX_LENGTH = 200
export const PRODUCT_DESCRIPTION_MAX_LENGTH = 300_000
export const PRODUCT_COVER_URL_MAX_LENGTH = 500
export const PRODUCT_VIDEO_URL_MAX_LENGTH = 500
export const SKU_CODE_MAX_LENGTH = 64
export const SKU_NAME_MAX_LENGTH = 80
/** 规格图 URL 上限，与封面同列宽；规格图可空（没图的规格回退到商品封面展示）。 */
export const SKU_IMAGE_URL_MAX_LENGTH = 500
/** 图册与参数的上限，与后端 `ProductMedia` 的常量一致。 */
export const PRODUCT_MAX_IMAGES = 20
export const PRODUCT_MAX_ATTRIBUTES = 30
export const PRODUCT_MAX_SKUS = 50
export const PRODUCT_ATTRIBUTE_NAME_MAX_LENGTH = 40
export const PRODUCT_ATTRIBUTE_VALUE_MAX_LENGTH = 200

/**
 * 商品参数表的一行（材质、尺寸、工艺……）。
 *
 * <p>刻意是有序数组而不是 `Record<string, string>`：参数的排列顺序是商户排的，
 * 对象键序在 JSON 往返后没有保证，而买家看到的"材质在尺寸前面"正是商户的编排。
 * 同名参数由后端去重（保留首行）。</p>
 */
export interface ProductAttribute {
  name: string
  value: string
}

export interface ProductSku {
  id: string
  skuCode: string | null
  displayName: string
  /** 规格图：买家选规格时展示的图；为 null 时详情页回退到商品封面。 */
  imageUrl: string | null
  /** 现金价；为 null 表示不支持现金购买。 */
  priceAmount: string | null
  /** 积分价；为 null 表示不支持积分购买。 */
  pricePoints: number | null
  originalAmount: string | null
  /** 服务端提供的活动前单价，用于展示真实优惠金额。 */
  regularPriceAmount: string | null
  regularPricePoints: number | null
  /** 为 null 表示不限量——只有早先建的规格会这样，新建规格与调库存都必须给数量。 */
  stockQuantity: number | null
  position: number
  active: boolean
  /**
   * 后端算好下发，不要在前端用 `priceAmount !== null` 再判一次——
   * 支付方式的判定规则只该有一处，各页面各判一遍必然分叉。
   */
  acceptsMoney: boolean
  acceptsPoints: boolean
}

export interface Product {
  id: string
  merchantId: string
  categoryId: string | null
  title: string
  subtitle: string | null
  /** 经服务端净化的商品详情 HTML。 */
  description: string | null
  coverUrl: string | null
  /** 商品主图介绍视频地址；未配置时为 null。 */
  videoUrl: string | null
  /** 商品图册，顺序即展示顺序；首图通常与 `coverUrl` 同一张。 */
  imageUrls: string[]
  /** 商品参数表。 */
  attributes: ProductAttribute[]
  status: ProductStatus
  /** 驳回或强制下架的理由；商户可见。 */
  reviewNote: string | null
  reviewedAt: string | null
  listedAt: string | null
  skus: ProductSku[]
}

/** 后台视角比商户视角多一个处置人——后端刻意分了两个投影。 */
export interface AdminProduct extends Product {
  reviewerUserId: string | null
}

/** 商户能否从当前状态自行发起上架。SUSPENDED 不在其中：平台处置只能由管理员解除。 */
export function merchantMayList(status: ProductStatus): boolean {
  return status === 'DRAFT' || status === 'REJECTED' || status === 'DELISTED'
}

/** 商户能否编辑：审核中与已被平台下架时不可改。 */
export function merchantMayEdit(status: ProductStatus): boolean {
  return status !== 'IN_REVIEW' && status !== 'SUSPENDED'
}

/** 商户能否物理删除商品：仅限草稿、已下架与审核驳回状态；在售须先下架，平台强制下架不可删。 */
export function merchantMayDelete(status: ProductStatus): boolean {
  return status === 'DRAFT' || status === 'DELISTED' || status === 'REJECTED'
}

/** 该状态是否由平台处置产生——这类状态一定带着理由，界面要把理由显著展示出来。 */
export function isPlatformDecision(status: ProductStatus): boolean {
  return status === 'REJECTED' || status === 'SUSPENDED'
}
