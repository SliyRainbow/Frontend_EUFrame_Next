/**
 * 商户工作台的身份模型：我的店，以及它现在能不能经营、能不能履约。
 *
 * 一家店只由店主一个账号管理，进得了后台就什么都能管，所以没有角色；据此收起操作的只有两个标记，
 * 规则都在后端，前端不按 status 自己推：
 * - `active` 管「能不能经营」：改商品、回复评价、改店铺资料；
 * - `canFulfilOrders` 管「能不能履约」：发货、答复售后、改退货地址。
 * 被平台暂停的店不能经营，但买家已付款的单照样要发、售后照样要答复；关闭的店两样都不能。
 */

/** 店铺状态，与后端 MerchantStatus 同名同义。 */
export type MerchantStatus = 'ACTIVE' | 'SUSPENDED' | 'CLOSED'

export interface MerchantWorkspace {
  /** 站内 id 一律是字符串：Long 超过 2^53 后 JSON number 会丢精度。 */
  merchantId: string
  displayName: string
  summary: string | null
  /** 店铺自己设的头像；null 表示没设（店铺设置页据此决定要不要给「恢复默认」）。 */
  logoUrl: string | null
  /** 生效的店铺头像：自己设的，否则店主的个人头像；都没有时为 null。 */
  avatarUrl: string | null
  status: MerchantStatus
  tierCode: string
  /** 店铺是否可经营：被暂停或关闭的店改商品、回复评价、改店铺资料都会被后端拒绝。 */
  active: boolean
  /** 店铺是否还能履约：经营中与被暂停的店为 true（已付款的单要发、售后要答复），关闭的店为 false。 */
  canFulfilOrders: boolean
  /** 当前站点是否启用商品上架及图文修改审核。 */
  requireProductReview?: boolean
}

export interface ShopProfileInput {
  displayName: string
  summary?: string | null
  logoUrl?: string | null
}

/** 店铺名称长度上限，与后端 Merchant.DISPLAY_NAME_MAX_LENGTH 一致。 */
export const SHOP_DISPLAY_NAME_MAX_LENGTH = 80
/** 店铺简介长度上限，与后端 Merchant.SUMMARY_MAX_LENGTH 一致。 */
export const SHOP_SUMMARY_MAX_LENGTH = 300
