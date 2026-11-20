/**
 * 促销与运费在店面上怎么写。
 *
 * 钉住：金额写得口语（整数不带 .00）；满减从低到高；运费按这件商品能用的付法写（只收现金的不提积分运费），
 * 对这件商品不收运费就写包邮；倒计时到点为 null（由页面提示刷新，而不是前端改价）。
 */
import {
  compactMoney,
  countdownLabel,
  countdownParts,
  productDiscountLabel,
  shippingOfferLabel,
  spendDiscountTiersLabel
} from '../../app/features/commerce/presentation/promotion'

const t = (key: string, values: Record<string, unknown> = {}) => {
  const templates: Record<string, string> = {
    'pages.market.card.money': '¥{amount}',
    'pages.market.card.points': '{points} 积分',
    'pages.market.card.priceSeparator': ' 或 ',
    'pages.market.productDiscount.badge': '限时 {tenths} 折',
    'pages.market.productDiscount.ongoingBadge': '{tenths} 折',
    'pages.market.productDiscount.days': '{count} 天',
    'pages.market.offers.tier': '满 {threshold} 减 {discount}',
    'pages.market.offers.freeShipping': '包邮',
    'pages.market.offers.shippingFee': '运费 {fee}',
    'pages.market.offers.freeOverAmount': '满 ¥{amount} 包邮',
    'pages.market.offers.freeOverPoints': '满 {points} 积分包邮',
    'pages.market.offers.separator': '，'
  }
  return (templates[key] ?? key).replace(/\{(\w+)\}/g, (_, name: string) => String(values[name]))
}

const POLICY = { feeAmount: '8.00', feePoints: 80, freeOverAmount: '99.00', freeOverPoints: 1000 }

describe('promotion presentation', () => {
  it('writes amounts the way people say them', () => {
    expect(compactMoney('100.00')).toBe('100')
    expect(compactMoney('99.50')).toBe('99.5')
    expect(compactMoney('0.05')).toBe('0.05')
  })

  it('labels a flash sale by its rate and lists spend-and-save tiers from low to high', () => {
    expect(productDiscountLabel({ rate: '0.85', endsAt: '2026-10-27T08:00:00Z' }, t)).toBe('限时 8.5 折')
    expect(productDiscountLabel({ rate: '0.5', endsAt: null }, t)).toBe('5 折')
    expect(spendDiscountTiersLabel({
      tiers: [{ threshold: '200.00', discount: '30.00' }, { threshold: '100.00', discount: '10.00' }],
      startsAt: null,
      endsAt: null
    }, t)).toBe('满 100 减 10 · 满 200 减 30')
  })

  it('describes shipping for the ways this product can be paid', () => {
    expect(shippingOfferLabel(POLICY, { cash: true, points: true }, t)).toBe('运费 ¥8 或 80 积分，满 ¥99 包邮，满 1000 积分包邮')
    // 只收现金的商品不提积分运费
    expect(shippingOfferLabel(POLICY, { cash: true, points: false }, t)).toBe('运费 ¥8，满 ¥99 包邮')
    // 店铺只设了积分运费：只收现金的这件商品就是包邮
    expect(shippingOfferLabel({ ...POLICY, feeAmount: '0' }, { cash: true, points: false }, t)).toBe('包邮')
    expect(shippingOfferLabel({ feeAmount: '0', feePoints: 0, freeOverAmount: null, freeOverPoints: null },
      { cash: true, points: true }, t)).toBe('包邮')
  })

  it('counts down to the end and stops at it', () => {
    const end = '2026-10-22T11:04:05Z'
    const parts = countdownParts(end, Date.parse('2026-10-20T08:00:00Z'))
    expect(parts).toEqual({ days: 2, hours: 3, minutes: 4, seconds: 5 })
    expect(countdownLabel(parts!, t)).toBe('2 天 03:04:05')
    expect(countdownLabel({ days: 0, hours: 0, minutes: 9, seconds: 7 }, t)).toBe('00:09:07')
    expect(countdownParts(end, Date.parse(end))).toBeNull()
  })
})
