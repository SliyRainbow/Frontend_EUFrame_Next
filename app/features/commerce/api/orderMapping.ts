import { normalizeId, type ApiId } from '../../../utils/id'
import { normalizeAmount, type ApiAmount } from '../../../utils/amount'
import type { Order, OrderEvent, OrderLine } from '../model/order'

/**
 * 买家及商户订单 API 共用的传输映射。
 *
 * 统一规范化标识符和金额，避免大整数精度丢失及不同入口的金额类型差异。
 */

type OrderLineApiView = Omit<OrderLine, 'id' | 'productId' | 'skuId' | 'imageUrl' | 'unitPriceAmount' | 'lineTotalAmount'> & {
  id: ApiId
  productId: ApiId | null
  skuId: ApiId | null
  imageUrl?: string | null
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
    buyerName: view.buyerName ?? null,
    buyerAvatarUrl: view.buyerAvatarUrl ?? null,
    merchantId: normalizeId(view.merchantId, 'order merchant id'),
    totalAmount: normalizeAmount(view.totalAmount) ?? '0',
    shippingAmount: normalizeAmount(view.shippingAmount) ?? '0',
    shippingPoints: view.shippingPoints ?? 0,
    discountAmount: normalizeAmount(view.discountAmount) ?? '0',
    // shipment 全是字符串与时间戳，没有 id 也没有金额，按原样透传即可
    lines: view.lines.map(line => ({
      ...line,
      id: normalizeId(line.id, 'order line id'),
      productId: line.productId == null ? null : normalizeId(line.productId, 'order line product id'),
      skuId: line.skuId == null ? null : normalizeId(line.skuId, 'order line sku id'),
      imageUrl: line.imageUrl ?? null,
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
