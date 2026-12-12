import { formatMoneyAmount, isZeroAmount, sumAmounts } from '../../../utils/amount'
import { isCashPayable, isPointsPayable, type Order, type OrderLine } from '../model/order'

type Translate = (key: string, values?: Record<string, unknown>) => string

/** 两种标价代表可选支付方式，不表示现金和积分都已扣除。 */
export function priceOptionsLabel(amount: string | null, points: number | null, t: Translate): string {
  const options: string[] = []
  if (amount !== null) options.push(t('pages.market.card.money', { amount: formatMoneyAmount(amount) }))
  if (points !== null) options.push(t('pages.market.card.points', { points }))
  return options.join(t('pages.market.card.priceSeparator')) || '—'
}

export function orderLineTotalLabel(line: OrderLine, t: Translate): string {
  return priceOptionsLabel(line.unitPriceAmount === null ? null : line.lineTotalAmount,
    line.unitPricePoints === null ? null : line.lineTotalPoints, t)
}

/** 合计展示成交标价（双价订单写成「或」）；实际用什么付清的看 `paymentMethod`，不从双价快照推断。 */
export function orderTotalLabel(order: Order, t: Translate): string {
  const cash = isCashPayable(order)
  const points = isPointsPayable(order)
  if (cash || points) return priceOptionsLabel(cash ? order.totalAmount : null, points ? order.totalPoints : null, t)
  const parts: string[] = []
  if (!isZeroAmount(order.totalAmount)) parts.push(priceOptionsLabel(order.totalAmount, null, t))
  if (order.totalPoints > 0) parts.push(priceOptionsLabel(null, order.totalPoints, t))
  return parts.join(' + ') || '—'
}

/** 订单金额拆分的三行：商品金额、满减、运费。 */
export interface OrderChargeLabels {
  goods: string
  /** 满减；没有、或这张单不用现金付时为 null。 */
  discount: string | null
  /** 这张单还没付、又能用积分付：满减只在用现金付时才有，要写明。 */
  discountCashOnly: boolean
  /** 运费；包邮为 null。 */
  shipping: string | null
}

/**
 * 金额拆分按哪种货币写，与 {@link orderTotalLabel} 同一口径：付清了的按实际付款方式，没付的写能付的那几种。
 * 两种都付不了的老单（只可能是历史脏数据）两种都写。
 */
function chargeCurrencies(order: Order): { cash: boolean; points: boolean } {
  if (order.paymentMethod === 'POINTS') return { cash: false, points: true }
  if (order.paymentMethod !== null) return { cash: true, points: false }
  const cash = isCashPayable(order)
  const points = isPointsPayable(order)
  return cash || points ? { cash, points } : { cash: true, points: true }
}

export interface OrderPriceValue {
  amount: string | null
  points: number | null
  combined?: boolean
}

export function orderLineTotalPrice(line: OrderLine): OrderPriceValue {
  return {
    amount: line.unitPriceAmount === null ? null : line.lineTotalAmount,
    points: line.unitPricePoints === null ? null : line.lineTotalPoints
  }
}

export function orderTotalPrice(order: Order): OrderPriceValue {
  const cash = isCashPayable(order)
  const points = isPointsPayable(order)
  if (cash || points) {
    return {
      amount: cash ? order.totalAmount : null,
      points: points ? order.totalPoints : null
    }
  }
  return {
    amount: !isZeroAmount(order.totalAmount) ? order.totalAmount : null,
    points: order.totalPoints > 0 ? order.totalPoints : null,
    combined: true
  }
}

export interface OrderChargePrices {
  goods: OrderPriceValue
  discount: OrderPriceValue | null
  discountCashOnly: boolean
  shipping: OrderPriceValue | null
}

export function orderChargePrices(order: Order): OrderChargePrices {
  const { cash, points } = chargeCurrencies(order)
  const goodsAmount = sumAmounts(order.lines.map((line) => (line.unitPriceAmount === null ? null : line.lineTotalAmount)))
  const goodsPoints = order.lines.reduce((sum, line) => sum + (line.unitPricePoints === null ? 0 : line.lineTotalPoints), 0)
  const shippingAmount = cash && !isZeroAmount(order.shippingAmount) ? order.shippingAmount : null
  const shippingPoints = points && order.shippingPoints > 0 ? order.shippingPoints : null
  const discounted = cash && !isZeroAmount(order.discountAmount)
  return {
    goods: { amount: cash ? goodsAmount ?? '0' : null, points: points ? goodsPoints : null },
    discount: discounted ? { amount: order.discountAmount, points: null } : null,
    discountCashOnly: discounted && points,
    shipping: shippingAmount === null && shippingPoints === null ? null : { amount: shippingAmount, points: shippingPoints }
  }
}

/** 是否存在运费或满减差额（即「商品总额 ≠ 最终实付/应付」）；包邮且无优惠时无需重复罗列相等的商品金额。 */
export function hasOrderChargeAdjustment(order: Order): boolean {
  const charges = orderChargePrices(order)
  return charges.discount !== null || charges.shipping !== null
}

/** 按支付状态区分金额文案：已付称「实付款」，待付称「应付款」，未付即取消称「订单金额」。 */
export function orderAmountLabelKey(order: Pick<Order, 'paidAt' | 'status'>): string {
  if (order.paidAt) return 'pages.orders.paidAmount'
  if (order.status === 'PENDING_PAYMENT') return 'pages.orders.payableAmount'
  return 'pages.orders.orderAmount'
}

export function orderChargeLabels(order: Order, t: Translate): OrderChargeLabels {
  const { cash, points } = chargeCurrencies(order)
  const goodsAmount = sumAmounts(order.lines.map((line) => (line.unitPriceAmount === null ? null : line.lineTotalAmount)))
  const goodsPoints = order.lines.reduce((sum, line) => sum + (line.unitPricePoints === null ? 0 : line.lineTotalPoints), 0)
  const shippingAmount = cash && !isZeroAmount(order.shippingAmount) ? order.shippingAmount : null
  const shippingPoints = points && order.shippingPoints > 0 ? order.shippingPoints : null
  const discounted = cash && !isZeroAmount(order.discountAmount)
  return {
    goods: priceOptionsLabel(cash ? goodsAmount ?? '0' : null, points ? goodsPoints : null, t),
    discount: discounted ? priceOptionsLabel(order.discountAmount, null, t) : null,
    discountCashOnly: discounted && points,
    shipping: shippingAmount === null && shippingPoints === null ? null : priceOptionsLabel(shippingAmount, shippingPoints, t)
  }
}

/**
 * 运单号的物流查询页（快递100，按单号识别承运商）；没有单号为 null。
 * 单号是买家 / 店主填的自由文本：只当查询参数编码进去，拼不出别的地址。
 */
export function trackingQueryUrl(trackingNo: string | null): string | null {
  const value = trackingNo?.trim()
  return value ? `https://www.kuaidi100.com/chaxun?nu=${encodeURIComponent(value)}` : null
}

export function formatOrderTime(iso: string | null, locale: string): string {
  if (!iso) return '—'
  const time = new Date(iso)
  if (!Number.isFinite(time.getTime())) return '—'
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).format(time)
}
