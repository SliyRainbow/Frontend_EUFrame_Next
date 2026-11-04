import { formatMoneyAmount, compareAmounts } from '../../../utils/amount'
import { sortTiers, tenthsFromRate, type ShippingPolicy, type SpendDiscount } from '../model/promotion'

type Translate = (key: string, values?: Record<string, unknown>) => string

/** 优惠里的金额写得口语些：整数不带小数（「满 100 减 10」），有零头才写出来（「满 99.5」）。 */
export function compactMoney(amount: string): string {
  return formatMoneyAmount(amount).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1')
}

/** 限时折扣的角标：中文写「限时 8.5 折」，英文写「15% off」——同一个折扣的两种说法。 */
export function flashSaleLabel(rate: string, t: Translate): string {
  return t('pages.market.flashSale.badge', {
    tenths: tenthsFromRate(rate),
    percent: Math.round((1 - Number(rate)) * 100)
  })
}

/** 满减的几档，从低到高：「满 100 减 10 · 满 200 减 30」。 */
export function spendDiscountTiersLabel(discount: SpendDiscount, t: Translate): string {
  return sortTiers(discount.tiers)
    .map((tier) => t('pages.market.offers.tier', {
      threshold: compactMoney(tier.threshold),
      discount: compactMoney(tier.discount)
    }))
    .join(' · ')
}

/**
 * 商品页的运费一句话，按这件商品能用的付法写——只收现金的商品不提积分运费；
 * 对这件商品不收运费就写「包邮」。
 */
export function shippingOfferLabel(
  policy: ShippingPolicy,
  accepts: { cash: boolean; points: boolean },
  t: Translate
): string {
  const cashFee = accepts.cash && (compareAmounts(policy.feeAmount, '0') ?? 0) > 0
  const pointsFee = accepts.points && policy.feePoints > 0
  if (!cashFee && !pointsFee) return t('pages.market.offers.freeShipping')
  const fees: string[] = []
  if (cashFee) fees.push(t('pages.market.card.money', { amount: compactMoney(policy.feeAmount) }))
  if (pointsFee) fees.push(t('pages.market.card.points', { points: policy.feePoints }))
  const parts = [t('pages.market.offers.shippingFee', { fee: fees.join(t('pages.market.card.priceSeparator')) })]
  if (cashFee && policy.freeOverAmount !== null) {
    parts.push(t('pages.market.offers.freeOverAmount', { amount: compactMoney(policy.freeOverAmount) }))
  }
  if (pointsFee && policy.freeOverPoints !== null) {
    parts.push(t('pages.market.offers.freeOverPoints', { points: policy.freeOverPoints }))
  }
  return parts.join(t('pages.market.offers.separator'))
}

export interface CountdownParts {
  days: number
  hours: number
  minutes: number
  seconds: number
}

/** 离结束还剩多久；已经结束（或时间非法）为 null。 */
export function countdownParts(endsAt: string, now: number): CountdownParts | null {
  const remaining = Date.parse(endsAt) - now
  if (!Number.isFinite(remaining) || remaining <= 0) return null
  const totalSeconds = Math.floor(remaining / 1000)
  return {
    days: Math.floor(totalSeconds / 86_400),
    hours: Math.floor((totalSeconds % 86_400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60
  }
}

/** 「2 天 03:04:05」；不足一天只写时分秒。 */
export function countdownLabel(parts: CountdownParts, t: Translate): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  const clock = `${pad(parts.hours)}:${pad(parts.minutes)}:${pad(parts.seconds)}`
  return parts.days > 0 ? `${t('pages.market.flashSale.days', { count: parts.days })} ${clock}` : clock
}
