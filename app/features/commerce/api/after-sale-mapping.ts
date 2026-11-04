import { normalizeId, type ApiId } from '../../../utils/id'
import { normalizeAmount, type ApiAmount } from '../../../utils/amount'
import type { AfterSale, AfterSaleDetail, AfterSaleEvent, Refund } from '../model/after-sale'

/**
 * 售后与退款的线上形态 → 模型的归一化。
 *
 * <p>买家、店主、平台三侧拿到的是后端同一份 `AfterSaleView` / `RefundView` / `AfterSaleDetail`，
 * 映射也必须完全一致（与 `order-mapping.ts` 同理）：id 的 number→string（Long 超过 2^53 丢精度），
 * 金额的 number→string（BigDecimal 线上是 JSON number）。</p>
 */

export type AfterSaleApiView = Omit<AfterSale, 'id' | 'orderId' | 'buyerUserId' | 'merchantId' | 'refundAmount'> & {
  id: ApiId
  orderId: ApiId
  buyerUserId: ApiId
  merchantId: ApiId
  refundAmount: ApiAmount
}

export type RefundApiView = Omit<Refund, 'id' | 'orderId' | 'afterSaleId' | 'amount'> & {
  id: ApiId
  orderId: ApiId
  afterSaleId: ApiId | null
  amount: ApiAmount
}

/** refundProgress 在换了状态的记录上为 null（后端也可能省略这个键）。 */
export type AfterSaleEventApiView = Omit<AfterSaleEvent, 'actorId' | 'refundProgress'> & {
  actorId: ApiId | null
  refundProgress?: AfterSaleEvent['refundProgress']
}

export interface AfterSaleDetailApiView {
  afterSale: AfterSaleApiView
  timeline: AfterSaleEventApiView[]
  refunds: RefundApiView[]
}

export function mapAfterSale(view: AfterSaleApiView): AfterSale {
  return {
    ...view,
    id: normalizeId(view.id, 'after-sale id'),
    orderId: normalizeId(view.orderId, 'after-sale order id'),
    buyerUserId: normalizeId(view.buyerUserId, 'after-sale buyer id'),
    merchantId: normalizeId(view.merchantId, 'after-sale merchant id'),
    refundAmount: normalizeAmount(view.refundAmount)
  }
}

export function mapRefund(view: RefundApiView): Refund {
  return {
    ...view,
    id: normalizeId(view.id, 'refund id'),
    orderId: normalizeId(view.orderId, 'refund order id'),
    afterSaleId: view.afterSaleId == null ? null : normalizeId(view.afterSaleId, 'refund after-sale id'),
    amount: normalizeAmount(view.amount)
  }
}

export function mapAfterSaleEvent(view: AfterSaleEventApiView): AfterSaleEvent {
  return {
    ...view,
    actorId: view.actorId == null ? null : normalizeId(view.actorId, 'after-sale event actor id'),
    refundProgress: view.refundProgress ?? null
  }
}

export function mapAfterSaleDetail(view: AfterSaleDetailApiView): AfterSaleDetail {
  return {
    afterSale: mapAfterSale(view.afterSale),
    timeline: view.timeline.map(mapAfterSaleEvent),
    refunds: view.refunds.map(mapRefund)
  }
}
