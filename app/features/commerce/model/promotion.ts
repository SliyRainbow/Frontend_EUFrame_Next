/**
 * 店铺的运费设置与满减、商品的商品折扣：店主侧表单的校验，以及买家侧展示要用的状态判定。
 *
 * <p>规则与后端同口径（ShippingPolicy、SpendDiscount、ProductDiscount 的构造校验）。前端预检只为早点告诉店主哪里不对，
 * 真正的把关在后端。金额一律是十进制字符串、时间是 ISO-8601；金额比较走精确的十进制，不经浮点。</p>
 *
 * <p>运费、满减、折扣怎么算只在后端（结算报价与下单同一段定价），这里不算任何一张单的钱。</p>
 */
import { compareAmounts } from '../../../utils/amount'

const MONEY = /^\d+(\.\d{1,2})?$/
const INTEGER = /^\d+$/

/** 金额格式对（至多两位小数）、在范围内；min 为 positive 时必须大于 0。 */
function moneyWithin(value: string, min: 'zero' | 'positive', max: string): boolean {
  if (!MONEY.test(value)) return false
  if (min === 'positive' && (compareAmounts(value, '0') ?? 0) <= 0) return false
  return (compareAmounts(value, max) ?? 1) <= 0
}

function integerWithin(value: string, min: number, max: number): boolean {
  if (!INTEGER.test(value)) return false
  const parsed = Number(value)
  return Number.isSafeInteger(parsed) && parsed >= min && parsed <= max
}

// ---------------------------------------------------------------------------
// 运费
// ---------------------------------------------------------------------------

/**
 * 店铺的运费设置：用现金（余额、在线支付）付的单收 feeAmount 元，用积分付的单收 feePoints 积分；
 * 一张单的商品金额（满减之后）达到门槛就免，门槛为 null 表示不设。按单收，不按件；都为 0 即包邮。
 */
export interface ShippingPolicy {
  feeAmount: string
  feePoints: number
  freeOverAmount: string | null
  freeOverPoints: number | null
}

export const SHIPPING_MAX_FEE_AMOUNT = '999.99'
export const SHIPPING_MAX_FEE_POINTS = 1_000_000
export const SHIPPING_MAX_FREE_OVER_AMOUNT = '1000000.00'
export const SHIPPING_MAX_FREE_OVER_POINTS = 100_000_000

/** 表单里的原始输入；门槛留空表示不设。 */
export interface ShippingPolicyForm {
  feeAmount: string
  feePoints: string
  freeOverAmount: string
  freeOverPoints: string
}

export type ShippingPolicyProblem = 'feeAmount' | 'feePoints' | 'freeOverAmount' | 'freeOverPoints'

export function shippingPolicyProblem(form: ShippingPolicyForm): ShippingPolicyProblem | null {
  if (!moneyWithin(form.feeAmount.trim(), 'zero', SHIPPING_MAX_FEE_AMOUNT)) return 'feeAmount'
  if (!integerWithin(form.feePoints.trim(), 0, SHIPPING_MAX_FEE_POINTS)) return 'feePoints'
  const freeOverAmount = form.freeOverAmount.trim()
  if (freeOverAmount && !moneyWithin(freeOverAmount, 'positive', SHIPPING_MAX_FREE_OVER_AMOUNT)) return 'freeOverAmount'
  const freeOverPoints = form.freeOverPoints.trim()
  if (freeOverPoints && !integerWithin(freeOverPoints, 1, SHIPPING_MAX_FREE_OVER_POINTS)) return 'freeOverPoints'
  return null
}

/** 已通过 {@link shippingPolicyProblem} 的表单 → 设置。 */
export function shippingPolicyFromForm(form: ShippingPolicyForm): ShippingPolicy {
  const freeOverAmount = form.freeOverAmount.trim()
  const freeOverPoints = form.freeOverPoints.trim()
  return {
    feeAmount: form.feeAmount.trim(),
    feePoints: Number(form.feePoints.trim()),
    freeOverAmount: freeOverAmount || null,
    freeOverPoints: freeOverPoints ? Number(freeOverPoints) : null
  }
}

export function shippingPolicyToForm(policy: ShippingPolicy): ShippingPolicyForm {
  return {
    feeAmount: policy.feeAmount,
    feePoints: String(policy.feePoints),
    freeOverAmount: policy.freeOverAmount ?? '',
    freeOverPoints: policy.freeOverPoints === null ? '' : String(policy.freeOverPoints)
  }
}

// ---------------------------------------------------------------------------
// 满减与商品折扣共用：活动期
// ---------------------------------------------------------------------------

export type PromotionStatus = 'upcoming' | 'running' | 'ended'

/** 活动在 [开始, 结束) 之内进行；起止为空表示那一头不设限。 */
export function promotionStatus(startsAt: string | null, endsAt: string | null, now: Date): PromotionStatus {
  const time = now.getTime()
  if (startsAt !== null && time < Date.parse(startsAt)) return 'upcoming'
  if (endsAt !== null && time >= Date.parse(endsAt)) return 'ended'
  return 'running'
}

// ---------------------------------------------------------------------------
// 满减
// ---------------------------------------------------------------------------

/** 一档：商品金额满 threshold 元减 discount 元。 */
export interface SpendDiscountTier {
  threshold: string
  discount: string
}

/**
 * 店铺满减：取够得着的最高一档，只减现金（积分付的单不减）；起止为空是长期有效。
 * 后端返回的档位按门槛从低到高。
 */
export interface SpendDiscount {
  tiers: SpendDiscountTier[]
  startsAt: string | null
  endsAt: string | null
}

export const SPEND_DISCOUNT_MAX_TIERS = 5
export const SPEND_DISCOUNT_MAX_THRESHOLD = '1000000.00'

export type SpendDiscountProblem
  = | 'tiers'
    | 'threshold'
    | 'discount'
    | 'discountTooLarge'
    | 'duplicateThreshold'
    | 'notIncreasing'
    | 'window'
    | 'alreadyOver'

/** 按门槛从低到高。 */
export function sortTiers(tiers: SpendDiscountTier[]): SpendDiscountTier[] {
  return [...tiers].sort((a, b) => compareAmounts(a.threshold, b.threshold) ?? 0)
}

/**
 * 1–5 档；门槛与减额都大于 0、至多两位小数，减的少于门槛；同一门槛只能一档；
 * 门槛越高减得越多（否则买得多反而减得少）；结束晚于开始、且在将来。
 */
export function spendDiscountProblem(discount: SpendDiscount, now: Date): SpendDiscountProblem | null {
  const tiers = discount.tiers.map(tier => ({ threshold: tier.threshold.trim(), discount: tier.discount.trim() }))
  if (tiers.length === 0 || tiers.length > SPEND_DISCOUNT_MAX_TIERS) return 'tiers'
  for (const tier of tiers) {
    if (!moneyWithin(tier.threshold, 'positive', SPEND_DISCOUNT_MAX_THRESHOLD)) return 'threshold'
    if (!moneyWithin(tier.discount, 'positive', SPEND_DISCOUNT_MAX_THRESHOLD)) return 'discount'
    if ((compareAmounts(tier.discount, tier.threshold) ?? 1) >= 0) return 'discountTooLarge'
  }
  const sorted = sortTiers(tiers)
  for (let index = 1; index < sorted.length; index++) {
    const lower = sorted[index - 1]!
    const higher = sorted[index]!
    if (compareAmounts(lower.threshold, higher.threshold) === 0) return 'duplicateThreshold'
    if ((compareAmounts(higher.discount, lower.discount) ?? 0) <= 0) return 'notIncreasing'
  }
  if (discount.startsAt !== null && discount.endsAt !== null
    && Date.parse(discount.endsAt) <= Date.parse(discount.startsAt)) return 'window'
  if (discount.endsAt !== null && Date.parse(discount.endsAt) <= now.getTime()) return 'alreadyOver'
  return null
}

// ---------------------------------------------------------------------------
// 商品折扣
// ---------------------------------------------------------------------------

/**
 * 商品折扣：在 [startsAt, endsAt) 之内（endsAt 为空表示长期），这件商品所有规格的现金价与积分价都乘 rate（0.85 即 8.5 折），
 * 折前价成为划线价。店主编辑商品看到的仍是原价。
 */
export interface ProductDiscount {
  productId: string
  name: string | null
  rate: string
  startsAt: string
  endsAt: string | null
}

/** 店面上此刻生效的商品折扣（价格已按它算好）。 */
export interface ActiveProductDiscount {
  name: string | null
  rate: string
  endsAt: string | null
}

/** 有结束时间的活动最长 31 天，长期活动不设结束时间。 */
export const PRODUCT_DISCOUNT_MAX_DAYS = 31
export const PRODUCT_DISCOUNT_NAME_MAX_LENGTH = 60

/**
 * 店主按「几折」输入（8.5 即 8.5 折），后端存折扣率（0.85）。
 * 只认 1 到 9.9 折、至多一位小数——恰好是后端的 0.10–0.99、至多两位小数。非法输入返回 null。
 */
export function rateFromTenths(input: string): string | null {
  const match = /^([1-9])(?:\.(\d))?$/.exec(input.trim())
  if (!match) return null
  return `0.${match[1]}${match[2] ?? '0'}`
}

/** 折扣率写成「几折」：0.85 → 8.5，0.80 → 8，0.1 → 1。 */
export function tenthsFromRate(rate: string): string {
  const match = /^0\.(\d)(\d)?\d*$/.exec(rate.trim())
  if (!match) return rate
  return match[2] && match[2] !== '0' ? `${match[1]}.${match[2]}` : match[1]!
}

export type ProductDiscountProblem = 'name' | 'rate' | 'window' | 'tooLong' | 'alreadyOver'

export interface ProductDiscountForm {
  name: string
  /** 几折，如 8.5。 */
  tenths: string
  startsAt: string | null
  endsAt: string | null
}

export function productDiscountProblem(form: ProductDiscountForm, now: Date): ProductDiscountProblem | null {
  if (form.name.trim().length > PRODUCT_DISCOUNT_NAME_MAX_LENGTH) return 'name'
  if (rateFromTenths(form.tenths) === null) return 'rate'
  if (form.startsAt === null) return 'window'
  const starts = Date.parse(form.startsAt)
  if (!Number.isFinite(starts)) return 'window'
  if (form.endsAt === null) return null
  const ends = Date.parse(form.endsAt)
  if (!Number.isFinite(starts) || !Number.isFinite(ends) || ends <= starts) return 'window'
  if (ends - starts > PRODUCT_DISCOUNT_MAX_DAYS * 24 * 60 * 60 * 1000) return 'tooLong'
  if (ends <= now.getTime()) return 'alreadyOver'
  return null
}

// ---------------------------------------------------------------------------
// 店面：一家店的收费与优惠
// ---------------------------------------------------------------------------

/** 商品页展示的店铺优惠：运费设置与此刻在进行的满减（没有为 null）。 */
export interface ShopOffers {
  shipping: ShippingPolicy
  spendDiscount: SpendDiscount | null
}
