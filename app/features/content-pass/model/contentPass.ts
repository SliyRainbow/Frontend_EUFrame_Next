/** 高级通行证及套餐；新兑换只开通或续期，旧购买的分级与变更类型仍可读取。 */
import type { WalletPaymentMethod, WalletPriced } from '../../wallet-pay/model/walletPrice'

/** 通行证放开的最高分级；顺序即高低。 */
export type PassRating = 'TEEN' | 'ADULT'

/** 当前这张通行证最近一次是怎么来的。 */
export type PassMethod = 'LEGACY_VIP' | 'ADMIN_GRANT' | 'PURCHASE'

/** 一次购买对通行证做了什么。 */
export type PassChange = 'GRANT' | 'EXTEND' | 'UPGRADE'

/** 这一档为什么不能买。 */
export type UnavailableReason
  = | 'ALREADY_PERMANENT'
    | 'HIGHER_RATING_HELD'
    | 'PERMANENT_LOWER_HELD'
    | 'RENEWAL_LIMIT'
    | 'UNDER_AGE'
    | 'PLAN_RETIRED'

/** 自己的通行证（未撤销的那一张，可能已到期）。 */
export interface MyPass {
  name?: string
  rating: PassRating
  method: PassMethod
  grantedAt: string
  /** null 为永久 */
  expiresAt: string | null
  active: boolean
}

/** 一档在卖的套餐，与买下它的结果。能买时 change 有值，不能买时 unavailableReason 有值。 */
export interface PassPlanOffer extends WalletPriced {
  id: string
  name: string
  description: string | null
  rating: PassRating
  /** 一次购买得到的天数，null 为永久 */
  durationDays: number | null
  /** 成人档位：购买时要声明已满 18 周岁 */
  ageAttestationRequired: boolean
  change: PassChange | null
  /** 当前通行证到期时刻，空为永久或没有当前通行证 */
  currentExpiresAt?: string | null
  /** 买完之后的到期时刻，null 为永久（只在能买时有意义） */
  resultingExpiresAt: string | null
  /** 升级后反而比现在那张更早到期：购买时要明确同意 */
  shortensCurrent: boolean
  unavailableReason: UnavailableReason | null
}

export interface PassOverview {
  pass: MyPass | null
  plans: PassPlanOffer[]
}

export interface PassPurchaseReceipt {
  purchaseNo: string
  planId: string
  rating: PassRating
  change: PassChange
  paymentMethod: WalletPaymentMethod
  paidPoints: number | null
  paidAmount: string | null
  /** 买完之后的到期时刻，null 为永久 */
  expiresAt: string | null
}

/** 套餐卡片上的动作：开通、续期、升级，或不能买。 */
export type PlanAction = 'buy' | 'renew' | 'upgrade' | 'unavailable'

export function planActionOf(offer: PassPlanOffer): PlanAction {
  switch (offer.change) {
    case 'GRANT': return 'buy'
    case 'EXTEND': return 'renew'
    case 'UPGRADE': return 'upgrade'
    default: return 'unavailable'
  }
}
