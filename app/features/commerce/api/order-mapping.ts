import { normalizeId, type ApiId } from '../../../utils/id'
import { normalizeAmount, type ApiAmount } from '../../../utils/amount'
import type { Order, OrderEvent, OrderLine } from '../model/order'

/**
 * 订单线上形态 → 模型的归一化。
 *
 * <p>买家侧（`order.ts`）与商户侧（`merchant-order.ts`）拿到的是后端同一份
 * `OrderView`，映射也必须完全一致——各写一遍迟早分叉成「同一张订单在两个页面
 * 显示不同的金额」。放在这里而不是从 `order.ts` 导出内部函数，是因为它本来就
 * 不属于任何一侧，而是两侧共同依赖的转换层。</p>
 *
 * <p>两件事必须在这一层做掉：id 的 number→string（Long 超过 2^53 丢精度，
 * 曾导致结算页 `===` 永远落空），金额的 number→string（BigDecimal 线上是 JSON
 * number，直接进金额计算会抛 `amount.trim is not a function`）。</p>
 */

type OrderLineApiView = Omit<OrderLine, 'id' | 'productId' | 'skuId' | 'unitPriceAmount' | 'lineTotalAmount'> & {
  id: ApiId
  productId: ApiId | null
  skuId: ApiId | null
  unitPriceAmount: ApiAmount
  lineTotalAmount: ApiAmount
}

export type OrderApiView = Omit<Order,
  'id' | 'buyerUserId' | 'merchantId' | 'lines' | 'totalAmount' | 'shippingAmount' | 'shippingPoints' | 'discountAmount'> & {
  id: ApiId
  buyerUserId: ApiId
  merchantId: ApiId
  totalAmount: ApiAmount
  /** 运费与满减（V90/V91）之前的响应里没有这三项：按 0 处理。 */
  shippingAmount?: ApiAmount
  shippingPoints?: number | null
  discountAmount?: ApiAmount
  lines: OrderLineApiView[]
}

export type OrderEventApiRecord = Omit<OrderEvent, 'actorId'> & { actorId: ApiId | null }

export function mapOrder(view: OrderApiView): Order {
  return {
    ...view,
    id: normalizeId(view.id, 'order id'),
    buyerUserId: normalizeId(view.buyerUserId, 'order buyer id'),
    merchantId: normalizeId(view.merchantId, 'order merchant id'),
    totalAmount: normalizeAmount(view.totalAmount) ?? '0',
    shippingAmount: normalizeAmount(view.shippingAmount) ?? '0',
    shippingPoints: view.shippingPoints ?? 0,
    discountAmount: normalizeAmount(view.discountAmount) ?? '0',
    // shipment 全是字符串与时间戳，没有 id 也没有金额，按原样透传即可
    lines: view.lines.map((line) => ({
      ...line,
      id: normalizeId(line.id, 'order line id'),
      productId: line.productId == null ? null : normalizeId(line.productId, 'order line product id'),
      skuId: line.skuId == null ? null : normalizeId(line.skuId, 'order line sku id'),
      unitPriceAmount: normalizeAmount(line.unitPriceAmount),
      lineTotalAmount: normalizeAmount(line.lineTotalAmount) ?? '0'
    }))
  }
}

export function mapOrderEvent(record: OrderEventApiRecord): OrderEvent {
  return {
    ...record,
    actorId: record.actorId == null ? null : normalizeId(record.actorId, 'order event actor id')
  }
}
