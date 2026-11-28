import { buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import { normalizeId, type ApiId } from '../../../utils/id'
import { normalizeAmount, type ApiAmount } from '../../../utils/amount'
import {
  mapOrder,
  mapOrderEvent,
  type OrderApiView,
  type OrderEventApiRecord
} from './order-mapping'
import {
  mapAfterSale,
  mapRefund,
  type AfterSaleApiView,
  type RefundApiView
} from './after-sale-mapping'
import type { Order, OrderStatus } from '../model/order'
import type { AdminOrderDetail, CashPayment } from '../model/order-admin'

/**
 * 管理后台的订单总览：全站订单、单张订单的状态变迁、现金支付、售后与退款，
 * 以及收到了钱却没能入账、等着退回的款项。只读——处置（裁定、退款）随售后与退款核对一起做。
 *
 * <p>订单里有买家的收货信息，只给管理员。订单与事件的映射复用 order-mapping.ts，售后与退款复用
 * after-sale-mapping.ts：买家、店主、平台看到的是同一份视图，归一规则只写一处。</p>
 */
export interface AdminOrderRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

export interface AdminOrderPage {
  content: Order[]
  totalElements: number
  totalPages: number
  number: number
  size: number
}

export interface CashPaymentPage {
  content: CashPayment[]
  totalElements: number
  totalPages: number
  number: number
  size: number
}

export interface AdminOrderQuery {
  status?: OrderStatus | null
  merchantId?: string | null
  /** 带了订单号就是精确查找（至多一张），后端不再看状态与店铺。 */
  orderNo?: string | null
  page: number
  size: number
}

type CashPaymentApiView = Omit<CashPayment, 'orderId' | 'amount'> & { orderId: ApiId; amount: ApiAmount }

interface AdminOrderDetailApiView {
  order: OrderApiView
  timeline: OrderEventApiRecord[]
  payments: CashPaymentApiView[]
  afterSales: AfterSaleApiView[]
  refunds: RefundApiView[]
}

const BASE_PATH = '/api/v1/admin/commerce/orders'

function mapCashPayment(view: CashPaymentApiView): CashPayment {
  return {
    ...view,
    orderId: normalizeId(view.orderId, 'cash payment order id'),
    amount: normalizeAmount(view.amount)
  }
}

/** 全站订单，新的在前；不传条件即全部。空串条件不带（后端会把空串当成非法状态）。 */
export async function fetchAdminOrders(
  params: AdminOrderQuery,
  options: AdminOrderRequestOptions = {}
): Promise<AdminOrderPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<Omit<AdminOrderPage, 'content'> & { content: OrderApiView[] }>(BASE_PATH, buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: {
        status: params.status ?? undefined,
        merchantId: params.merchantId ?? undefined,
        orderNo: params.orderNo?.trim() || undefined,
        page: params.page,
        size: params.size
      }
    })),
    'api.commerce.fetchAdminOrders'
  )
  return { ...page, content: page.content.map(mapOrder) }
}

export async function fetchAdminOrder(
  orderId: string,
  options: AdminOrderRequestOptions = {}
): Promise<AdminOrderDetail> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const detail = await unwrap(
    () => fetcher<AdminOrderDetailApiView>(`${BASE_PATH}/${encodeURIComponent(orderId)}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchAdminOrder'
  )
  return {
    order: mapOrder(detail.order),
    timeline: detail.timeline.map(mapOrderEvent),
    payments: detail.payments.map(mapCashPayment),
    afterSales: detail.afterSales.map(mapAfterSale),
    refunds: detail.refunds.map(mapRefund)
  }
}

/**
 * 收到了钱、但那时订单已不能再付的款项（UNAPPLIED），先到的在前：这些钱必须退回买家。
 * 系统会自动退回；还留在这里的，是还没轮到、或自动退回没成功的。
 */
export async function fetchRefundsDue(
  params: { page: number; size: number },
  options: AdminOrderRequestOptions = {}
): Promise<CashPaymentPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const page = await unwrap(
    () => fetcher<Omit<CashPaymentPage, 'content'> & { content: CashPaymentApiView[] }>(`${BASE_PATH}/refunds/pending`,
      buildOptions({
        apiBase: options.apiBase,
        signal: options.signal,
        query: { page: params.page, size: params.size }
      })),
    'api.commerce.fetchRefundsDue'
  )
  return { ...page, content: page.content.map(mapCashPayment) }
}
