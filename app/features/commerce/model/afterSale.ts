import type { Order, OrderActor, PaymentMethod } from './order'

/**
 * 售后与退款的视图模型：买家、店主、平台拿到的是后端同一份 `AfterSaleView` / `RefundView`。
 *
 * <p>取值与后端 `AfterSaleType` / `AfterSaleStatus` / `RefundStatus` 一一对应。状态机只在后端执行，
 * 这里的判定函数只回答「按钮该不该亮」——各页面各判一遍必然与后端分叉，所以只许写在这一处；
 * 后端仍是最终裁判（不满足时回 409）。</p>
 *
 * <p>id 一律字符串（Long 可能超出 2^53），金额是十进制字符串，展示直接用。</p>
 */

/** 仅退款：没发货、或发了货但不必寄回；退货退款：买家先寄回，店主确认收到后退款。两种都是整单退。 */
export type AfterSaleType = 'REFUND_ONLY' | 'RETURN_AND_REFUND'

/**
 * REQUESTED 等店主答复（48 小时不答复视为同意）→ 仅退款进 REFUNDING，退货退款进 AWAITING_RETURN
 * → 买家寄回 RETURN_SHIPPED → 店主确认收到（10 天不确认视为收到）→ REFUNDING → REFUNDED。
 * 店主拒绝 REJECTED → 买家 7 天内可申请平台介入 ESCALATED → 平台支持（同店主同意）或驳回 CLOSED。
 * 退款开始之前买家都能撤回 WITHDRAWN（已寄出退货的除外）。REFUNDED / WITHDRAWN / CLOSED 是终态。
 */
export type AfterSaleStatus
  = | 'REQUESTED'
    | 'REJECTED'
    | 'ESCALATED'
    | 'AWAITING_RETURN'
    | 'RETURN_SHIPPED'
    | 'REFUNDING'
    | 'REFUNDED'
    | 'WITHDRAWN'
    | 'CLOSED'

/**
 * 一笔退款的执行状态。积分、余额在站内一步退完；现金要调支付通道：
 * PROCESSING 处理中、SUCCEEDED 已退回、FAILED 没退成（钱没动，可重退）、UNKNOWN 结果不明（只能人工核对，绝不自动重试）。
 */
export type RefundStatus = 'PROCESSING' | 'SUCCEEDED' | 'FAILED' | 'UNKNOWN'

/**
 * 退款中途的一步（售后单一直是退款中）：RETRIED 平台重新发起了退款，FAILED 这一笔没退成（钱没动），
 * UNKNOWN 结果不明（等平台到通道核对）。与后端 `RefundProgress` 一一对应。
 */
export type RefundProgress = 'RETRIED' | 'FAILED' | 'UNKNOWN'

export interface AfterSale {
  id: string
  orderId: string
  orderNo: string
  /** 下单的买家（与订单视图一致）。 */
  buyerUserId: string
  merchantId: string
  /** 店铺展示名；查不到时为 null，展示层兜底。 */
  merchantName: string | null
  type: AfterSaleType
  status: AfterSaleStatus
  reason: string
  /** 店主拒绝的原因、平台驳回的理由，或系统关闭的说明。 */
  resolutionNote: string | null
  /** 当前这一步的期限（店主答复、买家申请介入、买家寄回、店主确认收货）；不等人处理时为 null。 */
  dueAt: string | null
  /**
   * 退货寄给谁、电话、寄到哪（一行完整地址）：同意退货退款时店铺退货地址的快照，
   * 店铺事后改地址不影响它。仅退款、还没同意、或店铺没设地址而直接退款时为 null。
   */
  returnReceiverName: string | null
  returnReceiverPhone: string | null
  returnReceiverAddress: string | null
  returnCarrier: string | null
  returnTrackingNo: string | null
  returnShippedAt: string | null
  /** 订单是怎么付的：退款原路退回。 */
  paymentMethod: PaymentMethod
  /** 整单要退回的钱（余额或现金付的单）；积分付的单为 null。 */
  refundAmount: string | null
  /** 整单要退回的积分（积分付的单）；其余为 0。 */
  refundPoints: number
  createdAt: string
  closedAt: string | null
}

/** 售后时间线某一步附带的私有凭证图片元数据（与后端 `AfterSaleEvidenceView` 一致）。 */
export interface AfterSaleEvidenceView {
  assetId: string
  url: string
  mimeType: string | null
  byteSize: number
  width: number | null
  height: number | null
}

/**
 * 售后的一步。from 为 null 是申请本身；退款中途的进展不换状态（from 与 to 都是退款中），
 * 由 refundProgress 说明是哪种进展，换了状态的记录它为 null。
 */
export interface AfterSaleEvent {
  from: AfterSaleStatus | null
  to: AfterSaleStatus
  actor: OrderActor
  actorId: string | null
  note: string | null
  refundProgress: RefundProgress | null
  createdAt: string
  /** 该步骤附带的私有凭证图片，按上传顺序排列；无凭证时为空列表。 */
  evidences?: AfterSaleEvidenceView[]
}

export interface Refund {
  id: string
  refundNo: string
  orderId: string
  orderNo: string
  /** 售后单；退回没能入账的现金时为 null。 */
  afterSaleId: string | null
  /** 退的是哪一笔现金收款（发给通道的单号）；积分、余额退款为 null。 */
  payNo: string | null
  /** 那笔收款的通道流水号：到通道后台核对就查它。 */
  channelTradeNo: string | null
  method: PaymentMethod
  /** 退回的钱；积分退款为 null。 */
  amount: string | null
  /** 退回的积分；余额与现金退款为 null。 */
  points: number | null
  status: RefundStatus
  /** 没退成或结果不明的原因（通道的说明）。 */
  failureReason: string | null
  createdAt: string
  finishedAt: string | null
}

/** 售后详情：售后本身、每一步的留痕（先发生的在前）、发起过的退款（新的在前）。 */
export interface AfterSaleDetail {
  afterSale: AfterSale
  timeline: AfterSaleEvent[]
  refunds: Refund[]
}

/** 原因、拒绝理由、驳回理由的长度上限，与后端 `AfterSale.TEXT_MAX_LENGTH` 一致。 */
export const AFTER_SALE_TEXT_MAX_LENGTH = 500
/** 单次售后操作（申请、申诉、拒绝）最多附带的私有凭证图片数量，与后端 `AfterSaleEvidenceMediaPort.MAX_EVIDENCE_PER_EVENT` 一致。 */
export const AFTER_SALE_MAX_EVIDENCE_IMAGES = 6
/** 单张售后凭证图片的大小上限（15 MB），与后端 `AfterSaleEvidenceMediaPort.MAX_IMAGE_BYTES` 一致。 */
export const AFTER_SALE_EVIDENCE_MAX_BYTES = 15 * 1024 * 1024
/** 允许作为售后凭证上传的图片 MIME 类型，与后端 `AfterSaleEvidenceMediaPort.ALLOWED_MIME_TYPES` 一致。 */
export const AFTER_SALE_EVIDENCE_ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
/** 寄回退货的承运商与运单号长度上限，与后端一致。 */
export const RETURN_CARRIER_MAX_LENGTH = 40
export const RETURN_TRACKING_NO_MAX_LENGTH = 60
/** 确认收货之后还能申请售后的天数，与后端 `AfterSale.AFTER_RECEIPT_WINDOW` 一致。 */
export const AFTER_RECEIPT_WINDOW_DAYS = 7
/** 一张订单至多申请几次售后（撤回的、被拒后关闭的都算），与后端一致。 */
export const MAX_AFTER_SALE_REQUESTS_PER_ORDER = 3
/** 人工核对退款时写的依据，长度上限与后端 `Refund.RESOLUTION_NOTE_MAX_LENGTH` 一致。 */
export const REFUND_RESOLUTION_NOTE_MAX_LENGTH = 200

const FINISHED: ReadonlySet<AfterSaleStatus> = new Set(['REFUNDED', 'WITHDRAWN', 'CLOSED'])

/** 还在进行中（一张订单同时至多一个）。 */
export function isAfterSaleOpen(status: AfterSaleStatus): boolean {
  return !FINISHED.has(status)
}

/**
 * 这张单现在能申请哪几种售后（与后端 `AfterSale.request` 同一规则）：
 * 已付款没发货只能仅退款；已发货两种都行；确认收货后 7 天内两种都行；其余不能申请。
 * 是否已有进行中的售后、申请次数是否用完，要看这张单的售后列表，不在这里判断。
 */
export function afterSaleTypesFor(order: Order, now: Date = new Date()): AfterSaleType[] {
  switch (order.status) {
    case 'PAID':
      return ['REFUND_ONLY']
    case 'SHIPPED':
      return ['REFUND_ONLY', 'RETURN_AND_REFUND']
    case 'FULFILLED': {
      const confirmedAt = order.shipment?.confirmedAt
      if (!confirmedAt) return []
      const deadline = new Date(confirmedAt).getTime() + AFTER_RECEIPT_WINDOW_DAYS * 24 * 60 * 60 * 1000
      return now.getTime() <= deadline ? ['REFUND_ONLY', 'RETURN_AND_REFUND'] : []
    }
    default:
      return []
  }
}

/** 买家能否撤回：退款开始之前都行，已经把货寄出去的不行。 */
export function buyerCanWithdraw(afterSale: AfterSale): boolean {
  return ['REQUESTED', 'REJECTED', 'ESCALATED', 'AWAITING_RETURN'].includes(afterSale.status)
}

/** 买家能否申请平台介入：被店主拒绝、且还在期限内。 */
export function buyerCanEscalate(afterSale: AfterSale, now: Date = new Date()): boolean {
  return afterSale.status === 'REJECTED' && afterSale.dueAt !== null
    && now.getTime() <= new Date(afterSale.dueAt).getTime()
}

/** 买家能否登记寄回：退货退款获得同意之后。 */
export function buyerCanShipReturn(afterSale: AfterSale): boolean {
  return afterSale.status === 'AWAITING_RETURN'
}

/** 店主能否答复（同意或拒绝）：买家刚申请、还没答复过。交给平台之后店主不能再改口。 */
export function merchantCanAnswer(afterSale: AfterSale): boolean {
  return afterSale.status === 'REQUESTED'
}

/** 店主能否确认收到退货。 */
export function merchantCanReceiveReturn(afterSale: AfterSale): boolean {
  return afterSale.status === 'RETURN_SHIPPED'
}

/** 平台能否裁定：买家申请了介入。 */
export function platformCanDecide(afterSale: AfterSale): boolean {
  return afterSale.status === 'ESCALATED'
}

/**
 * 这张售后挡不挡发货（与后端 `AfterSale.holdsShipment` 同一规则）：买家要退款，店主还没答复、平台还没裁定，
 * 或已经在退款。店主拒绝之后不挡。
 */
export function holdsShipment(afterSale: AfterSale): boolean {
  return isAfterSaleOpen(afterSale.status) && afterSale.status !== 'REJECTED'
}
