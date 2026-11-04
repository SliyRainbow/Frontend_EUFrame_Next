/**
 * 内容通行证：放开更高内容分级的浏览权限，在用户中心用钱包（积分或余额）购买。
 *
 * <p>每一档套餐买下会怎样（新开、续期、升级，或不能买以及为什么）由后端按当前通行证算好，
 * 页面照着写按钮与说明，不自己推演规则。标价与付款方式与装扮共用，见 features/system-shop。</p>
 */
import type { WalletPaymentMethod, WalletPriced } from '../../system-shop/model/wallet-price'

/** 通行证放开的最高分级；顺序即高低。 */
export type PassRating = 'TEEN' | 'MATURE' | 'ADULT'

/** 当前这张通行证最近一次是怎么来的。 */
export type PassMethod = 'LEGACY_VIP' | 'ADMIN_GRANT' | 'PURCHASE'

/** 一次购买对通行证做了什么。 */
export type PassChange = 'GRANT' | 'EXTEND' | 'UPGRADE'

/** 这一档为什么不能买。 */
export type UnavailableReason =
  | 'ALREADY_PERMANENT'
  | 'HIGHER_RATING_HELD'
  | 'PERMANENT_LOWER_HELD'
  | 'RENEWAL_LIMIT'
  | 'UNDER_AGE'

export const PASS_RATINGS: readonly PassRating[] = ['TEEN', 'MATURE', 'ADULT']

/** 自己的通行证（未撤销的那一张，可能已到期）。 */
export interface MyPass {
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
  /** 成人指导及以上：购买时要声明已满 18 周岁 */
  ageAttestationRequired: boolean
  change: PassChange | null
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
