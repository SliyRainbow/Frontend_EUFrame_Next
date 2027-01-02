import { normalizeId, type ApiId } from '../../../utils/id'
import { normalizeAmount, type ApiAmount } from '../../../utils/amount'
import type { AfterSale, AfterSaleDetail, AfterSaleEvent, AfterSaleEvidenceView, Refund } from '../model/afterSale'

/**
 * 售后与退款传输 DTO 到领域模型的统一归一化映射（与 `orderMapping.ts` 保持一致的 64 位 ID 与十进制金额字符串化规则）。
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

export type AfterSaleEvidenceApiView = Omit<AfterSaleEvidenceView, 'assetId' | 'mimeType' | 'width' | 'height'> & {
  assetId: ApiId
  mimeType?: string | null
  width?: number | null
  height?: number | null
}

/** refundProgress 在换了状态的记录上为 null（后端也可能省略这个键）；evidences 兼容旧响应省略。 */
export type AfterSaleEventApiView = Omit<AfterSaleEvent, 'actorId' | 'refundProgress' | 'evidences'> & {
  actorId: ApiId | null
  refundProgress?: AfterSaleEvent['refundProgress']
  evidences?: AfterSaleEvidenceApiView[] | null
}

export interface AfterSaleDetailApiView {
  afterSale: AfterSaleApiView
  timeline: AfterSaleEventApiView[]
  refunds: RefundApiView[]
}

export function buildAfterSalePath(basePath: string, afterSaleId: string, action?: string): string {
  const path = `${basePath}/${encodeURIComponent(afterSaleId)}`
  return action ? `${path}/${action}` : path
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

export function mapAfterSaleEvidence(view: AfterSaleEvidenceApiView): AfterSaleEvidenceView {
  return {
    assetId: normalizeId(view.assetId, 'after-sale evidence asset id'),
    url: view.url,
    mimeType: view.mimeType ?? null,
    byteSize: view.byteSize,
    width: view.width ?? null,
    height: view.height ?? null
  }
}

export function mapAfterSaleEvent(view: AfterSaleEventApiView): AfterSaleEvent {
  return {
    ...view,
    actorId: view.actorId == null ? null : normalizeId(view.actorId, 'after-sale event actor id'),
    refundProgress: view.refundProgress ?? null,
    evidences: (view.evidences ?? []).map(mapAfterSaleEvidence)
  }
}

export function mapAfterSaleDetail(view: AfterSaleDetailApiView): AfterSaleDetail {
  return {
    afterSale: mapAfterSale(view.afterSale),
    timeline: view.timeline.map(mapAfterSaleEvent),
    refunds: view.refunds.map(mapRefund)
  }
}
