import { ApiError, buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import {
  mapOrder,
  mapOrderEvent,
  type OrderApiView,
  type OrderEventApiRecord
} from './order-mapping'
import type { Order, OrderEvent, OrderStatus } from '../model/order'

/**
 * 商户后台的订单接口：查单、发货。
 *
 * <p>与商品接口一样不接受 merchantId——查哪家店的订单由登录者的商户身份决定。
 * 不是本店的订单后端返回 404 而不是 403（403 等于确认「这张单存在，只是不归你」）。</p>
 */
export interface MerchantOrderRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

/** 商户视角的订单：标准订单视图 + 买家展示名与头像（账号被注销时为 null）。 */
export interface MerchantOrder {
  order: Order
  buyerName: string | null
  buyerAvatarUrl?: string | null
}

export interface MerchantOrderPage {
  content: MerchantOrder[]
  totalElements: number
  totalPages: number
  number: number
  size: number
}

export interface MerchantOrderDetail {
  order: MerchantOrder
  events: OrderEvent[]
}

/** 各状态的订单数。后端补齐了全部状态，前端不必判空。 */
export type MerchantOrderSummary = Record<OrderStatus, number>

export interface ShipOrderInput {
  carrier: string
  trackingNo: string
  note?: string | null
}

const BASE_PATH = '/api/commerce/merchant/orders'

type MerchantOrderApiView = { order: OrderApiView; buyerName: string | null; buyerAvatarUrl?: string | null }

function mapMerchantOrder(view: MerchantOrderApiView): MerchantOrder {
  const rawAvatar = typeof view.buyerAvatarUrl === 'string' ? view.buyerAvatarUrl.trim() : ''
  return {
    order: mapOrder(view.order),
    buyerName: view.buyerName,
    buyerAvatarUrl: rawAvatar || null
  }
}

export async function fetchMerchantOrders(
  params: { status?: OrderStatus | null; page: number; size: number },
  options: MerchantOrderRequestOptions = {}
): Promise<MerchantOrderPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(
    () => fetcher<Omit<MerchantOrderPage, 'content'> & { content: MerchantOrderApiView[] }>(
      BASE_PATH,
      buildOptions({
        apiBase: options.apiBase,
        signal: options.signal,
        // 不传 status 即不筛选；空串会被后端当成非法状态，所以只在有值时带上
        query: { status: params.status ?? undefined, page: params.page, size: params.size }
      })),
    'api.commerce.fetchMerchantOrders'
  )
  return { ...result, content: result.content.map(mapMerchantOrder) }
}

export async function fetchMerchantOrderDetail(
  orderId: string,
  options: MerchantOrderRequestOptions = {}
): Promise<MerchantOrderDetail> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const detail = await unwrap(
    () => fetcher<{ order: MerchantOrderApiView; events: OrderEventApiRecord[] }>(
      `${BASE_PATH}/${encodeURIComponent(orderId)}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchMerchantOrderDetail'
  )
  return { order: mapMerchantOrder(detail.order), events: detail.events.map(mapOrderEvent) }
}

/** 工作台待办计数。 */
export async function fetchMerchantOrderSummary(
  options: MerchantOrderRequestOptions = {}
): Promise<MerchantOrderSummary> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  return unwrap(
    () => fetcher<MerchantOrderSummary>(`${BASE_PATH}/summary`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchMerchantOrderSummary'
  )
}

/**
 * 发货：登记承运商与运单号，订单转入已发货。
 *
 * <p>买家申请了退款、店主还没答复（或平台还没裁定、正在退款）时后端拒发，见 {@link isAfterSalePendingError}；
 * 店主拒绝之后可以发。被平台暂停的店照样能发，关闭的店不能。</p>
 */
export async function shipMerchantOrder(
  orderId: string,
  input: ShipOrderInput,
  options: MerchantOrderRequestOptions = {}
): Promise<Order> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const order = await unwrap(
    () => fetcher<OrderApiView>(`${BASE_PATH}/${encodeURIComponent(orderId)}/ship`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: input, signal: options.signal })),
    'api.commerce.shipMerchantOrder'
  )
  return mapOrder(order)
}

/**
 * 买家申请了退款、还没处理完，这张单暂时不能发（409 commerce.order.after_sale_pending）。
 * 页面据此重拉售后、提示店主先处理售后。认 messageKey 而不是只认 409——状态不允许同样是 409。
 */
export function isAfterSalePendingError(error: unknown): boolean {
  return error instanceof ApiError && error.code === 409 && error.messageKey === 'commerce.order.after_sale_pending'
}
