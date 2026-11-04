import type { AfterSale, Refund } from './after-sale'
import type { Order, OrderEvent } from './order'

/**
 * 管理后台的订单总览：一张单的状态变迁、开过的现金支付、售后与退款（后端在 admin BFF 里拼好）。
 *
 * <p>现金支付是发给通道的一个支付链接（支付单号 payNo）。一张单可能开过好几次链接，
 * 先收到钱的那笔结清订单（PAID），其余关闭；订单已经不能再付时才到账的钱记为 UNAPPLIED，
 * 必须原路退回（退回后为 RETURNED）。</p>
 */

/**
 * 一笔现金支付的状态，取值与后端 `PaymentAttemptStatus` 一一对应：
 * CREATED 链接已开、没收到钱；PAID 收到钱并结清了订单；CLOSED 没收到钱、不再核对；
 * UNAPPLIED 钱到了但订单那时已不能再付，等着退回；RETURNED 没能入账的钱已原路退回。
 */
export type CashPaymentStatus = 'CREATED' | 'PAID' | 'CLOSED' | 'UNAPPLIED' | 'RETURNED'

export interface CashPayment {
  /** 我们发给通道的支付单号。 */
  payNo: string
  orderId: string
  /** 订单号；订单查不到（不该发生）时为 null。 */
  orderNo: string | null
  status: CashPaymentStatus
  amount: string | null
  /** 通道流水号：没收到钱时为 null。到通道后台核对、退款都凭它。 */
  channelTradeNo: string | null
  /** 通道收到钱的时刻；没收到钱时为 null。 */
  paidAt: string | null
}

/** 后台的订单详情：订单本身、状态变迁（先发生的在前）、现金支付、售后与退款（新的在前）。 */
export interface AdminOrderDetail {
  order: Order
  timeline: OrderEvent[]
  payments: CashPayment[]
  afterSales: AfterSale[]
  refunds: Refund[]
}
