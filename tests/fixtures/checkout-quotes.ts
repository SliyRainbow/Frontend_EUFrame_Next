import { sumAmounts } from '../../app/utils/amount'
import {
  groupPayability,
  lineAmount,
  linePoints,
  type CheckoutGroup,
  type OrderQuote
} from '../../app/features/commerce/model/checkout'

/**
 * 后端结算报价的测试替身：照后端的算法由行算出商品小计，运费、满减、包邮门槛由用例给——
 * 前端不算这些，只照报价写，所以替身也不替后端发明规则。
 */
export function quoteForGroup(group: CheckoutGroup, overrides: Partial<OrderQuote> = {}): OrderQuote {
  const payability = groupPayability(group)
  const goodsAmount = sumAmounts(group.lines.map(lineAmount)) ?? '0'
  const goodsPoints = group.lines.reduce((sum, line) => sum + (linePoints(line) ?? 0), 0)
  const discountAmount = overrides.discountAmount ?? '0'
  const shippingAmount = overrides.shippingAmount ?? '0'
  const shippingPoints = overrides.shippingPoints ?? 0
  return {
    merchantId: group.merchantId,
    cashPayable: payability.cash,
    pointsPayable: payability.points,
    goodsAmount,
    goodsPoints,
    discountAmount,
    shippingAmount,
    shippingPoints,
    totalAmount: sumAmounts([goodsAmount, shippingAmount, `-${discountAmount}`]) ?? '0',
    totalPoints: goodsPoints + shippingPoints,
    freeShippingOverAmount: null,
    freeShippingOverPoints: null,
    lines: group.lines.map((line) => ({
      skuId: line.skuId, unitAmount: line.unitAmount, unitPoints: line.unitPoints, quantity: line.quantity
    })),
    ...overrides
  }
}

/** 每组一张单、都不收运费不减。 */
export function quotesForGroups(groups: CheckoutGroup[]): OrderQuote[] {
  return groups.map((group) => quoteForGroup(group))
}
