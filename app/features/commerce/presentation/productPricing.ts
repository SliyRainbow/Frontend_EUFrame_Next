import type { ProductSku } from '../model/product'
import { compareAmounts, multiplyAmount, subtractAmounts } from '../../../utils/amount'

/** 展示金额仅对服务端单价求和、求差，不在前端重新应用折扣规则。 */
export function productPricing(sku: ProductSku | null, quantity: number, discounted: boolean) {
  const amount = sku?.acceptsMoney && sku.priceAmount !== null ? multiplyAmount(sku.priceAmount, quantity) : null
  const points = sku?.acceptsPoints && sku.pricePoints !== null ? sku.pricePoints * quantity : null
  const regularAmount = sku?.acceptsMoney && sku.regularPriceAmount != null ? multiplyAmount(sku.regularPriceAmount, quantity) : null
  const regularPoints = sku?.acceptsPoints && sku.regularPricePoints != null ? sku.regularPricePoints * quantity : null
  const markedAmount = sku?.acceptsMoney && sku.originalAmount !== null ? multiplyAmount(sku.originalAmount, quantity) : null
  const comparisonAmount = discounted ? regularAmount : markedAmount
  const originalAmount = amount !== null && comparisonAmount !== null && (compareAmounts(comparisonAmount, amount) ?? 0) > 0
    ? comparisonAmount
    : null
  const originalPoints = discounted && points !== null && regularPoints !== null && regularPoints > points ? regularPoints : null
  return {
    amount, points, regularAmount, regularPoints, originalAmount, originalPoints,
    savedAmount: discounted && amount !== null && originalAmount !== null ? subtractAmounts(originalAmount, amount) : null,
    savedPoints: points !== null && originalPoints !== null ? originalPoints - points : null
  }
}
