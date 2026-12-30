import type { PaymentForm } from '../model/paymentForm'
import type { OnlinePaymentChannel } from './paymentChannels'
import { ApiError, buildOptions, getDefaultFetcher, unwrap, type Fetcher, requestResource, type ResourceRequest } from '../../../services/http'
import {
  mapOrder,
  mapOrderEvent,
  type OrderApiView,
  type OrderEventApiRecord
} from './orderMapping'
import type { OrderQuote } from '../model/checkout'
import { normalizeOrderSearchKeyword, type Order, type OrderEvent, type OrderStatus, type PaymentMethod } from '../model/order'
import { normalizeAmount, type ApiAmount } from '../../../utils/amount'
import { normalizeId, type ApiId } from '../../../utils/id'

/**
 * 买家的订单接口：结算、支付、取消、查询。
 *
 * <p>归属只从登录身份取；不存在与无权访问在后端都是 404，前端不分辨。</p>
 */
export interface OrderRequestOptions {
  apiBase?: string
  fetcher?: Fetcher
  signal?: AbortSignal
}

/** 与后端 `PageResult` 对齐；页码对外 1 起。 */
export interface OrderPage {
  content: Order[]
  totalElements: number
  totalPages: number
  number: number
  size: number
}

export interface CheckoutItemInput {
  skuId: string
  quantity: number
}

/** 报价与下单共用一种商品来源。 */
export type QuoteInput =
  | { items: CheckoutItemInput[]; cartItemIds?: never }
  | { cartItemIds: string[]; items?: never }

export type CheckoutInput = QuoteInput & {
  /** 省略时使用买家的默认收货地址。 */
  addressId?: string | null
  /** 同一次结算从首次提交至重试均须使用相同的键。 */
  idempotencyKey: string
  confirmedTotals: ConfirmedTotal[]
}

export interface ConfirmedTotal {
  merchantId: string
  totalAmount: string
  totalPoints: number
}

/** 订单详情：订单本体 + 状态迁移留痕。 */
export interface OrderDetail {
  order: Order
  events: OrderEvent[]
}

interface OrderQuoteApiView {
  merchantId: ApiId
  cashPayable: boolean
  pointsPayable: boolean
  goodsAmount: ApiAmount
  goodsPoints: number
  discountAmount: ApiAmount
  shippingAmount: ApiAmount
  shippingPoints: number
  totalAmount: ApiAmount
  totalPoints: number
  freeShippingOverAmount: ApiAmount
  freeShippingOverPoints: number | null
  lines: { skuId: ApiId; unitPriceAmount: ApiAmount; unitPricePoints: number | null; quantity: number }[]
}

const BASE_PATH = '/api/v1/commerce/orders'

export interface CheckoutReceipt {
  id: string
  orderNo: string
  merchantId: string
  status: OrderStatus
  totalAmount: string
  currency: string
  totalPoints: string
  cashPayable: boolean
  pointsPayable: boolean
}

/** Submit the confirmed quote under the same request key across retries. */
export async function submitConfirmedCheckout(
  input: CheckoutInput,
  options: ResourceRequest = {}
): Promise<CheckoutReceipt[]> {
  const { idempotencyKey, ...body } = input
  if (!idempotencyKey || !body.confirmedTotals?.length) throw new Error('A confirmed quote and idempotency key are required')
  return requestResource<CheckoutReceipt[]>('/api/v1/checkouts',
    { ...options, method: 'POST', body, headers: { 'Idempotency-Key': idempotencyKey } }, 'api.commerce.checkoutOrder')
}

/**
 * 结算报价：这次结算会拆成哪几张单、每张的商品金额、满减、运费与合计、每行的成交单价。
 * 与下单同一段定价，不扣库存、不建单；做与下单相同的校验（库存不足、商城关闭……都会在这里报出来）。
 */
export async function quoteOrders(
  input: QuoteInput,
  options: OrderRequestOptions = {}
): Promise<OrderQuote[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const quotes = await unwrap(
    () => fetcher<OrderQuoteApiView[]>(`${BASE_PATH}/quote`, buildOptions({
      apiBase: options.apiBase,
      method: 'POST',
      body: { items: input.items, cartItemIds: input.cartItemIds },
      signal: options.signal
    })),
    'api.commerce.quoteOrders'
  )
  return quotes.map(mapOrderQuote)
}

function mapOrderQuote(view: OrderQuoteApiView): OrderQuote {
  return {
    merchantId: normalizeId(view.merchantId, 'quote merchant id'),
    cashPayable: view.cashPayable,
    pointsPayable: view.pointsPayable,
    goodsAmount: normalizeAmount(view.goodsAmount) ?? '0',
    goodsPoints: view.goodsPoints,
    discountAmount: normalizeAmount(view.discountAmount) ?? '0',
    shippingAmount: normalizeAmount(view.shippingAmount) ?? '0',
    shippingPoints: view.shippingPoints,
    totalAmount: normalizeAmount(view.totalAmount) ?? '0',
    totalPoints: view.totalPoints,
    freeShippingOverAmount: normalizeAmount(view.freeShippingOverAmount),
    freeShippingOverPoints: view.freeShippingOverPoints ?? null,
    lines: view.lines.map((line) => ({
      skuId: normalizeId(line.skuId, 'quote line sku id'),
      unitAmount: normalizeAmount(line.unitPriceAmount),
      unitPoints: line.unitPricePoints ?? null,
      quantity: line.quantity
    }))
  }
}

export async function fetchOrders(
  params: { page: number; size: number; status?: OrderStatus | null; keyword?: string | null },
  options: OrderRequestOptions = {}
): Promise<OrderPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const keyword = normalizeOrderSearchKeyword(params.keyword)
  const result = await unwrap(
    () => fetcher<Omit<OrderPage, 'content'> & { content: OrderApiView[] }>(BASE_PATH, buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: { page: params.page, size: params.size, ...(params.status ? { status: params.status } : {}), ...(keyword ? { keyword } : {}) }
    })),
    'api.commerce.fetchOrders'
  )
  return { ...result, content: result.content.map(mapOrder) }
}

export async function fetchOrderDetail(
  orderId: string,
  options: OrderRequestOptions = {}
): Promise<OrderDetail> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const detail = await unwrap(
    () => fetcher<{ order: OrderApiView; events: OrderEventApiRecord[] }>(
      `${BASE_PATH}/${encodeURIComponent(orderId)}`,
      buildOptions({ apiBase: options.apiBase, signal: options.signal })),
    'api.commerce.fetchOrderDetail'
  )
  return { order: mapOrder(detail.order), events: detail.events.map(mapOrderEvent) }
}

/** Wallet/points settle locally; online payment carries a signed provider POST form. */
export interface PayResult {
  order: Order
  payment: PaymentForm | null
}

/** Combined cash payment group lifecycle status. */
export type PaymentGroupStatus = 'CREATED' | 'PAID' | 'CANCELLED' | 'UNAPPLIED'

/** Combined online cash payment initiation response for multiple Mall orders. */
export interface PayBatchResult {
  groupId: string
  outTradeNo: string
  totalAmount: string
  orderIds: string[]
  orders: Order[]
  payment: PaymentForm | null
  launchUrl: string | null
}

/** Combined online cash payment group sync response. */
export interface PaymentGroupSyncResult {
  groupId: string
  outTradeNo: string
  status: PaymentGroupStatus
  totalAmount: string
  paidAt: string | null
  orderIds: string[]
  orders: Order[]
}

interface PayBatchApiResponse {
  groupId: ApiId
  outTradeNo: string
  totalAmount: ApiAmount
  orderIds: ApiId[]
  orders: OrderApiView[]
  payment: PaymentForm | null
  launchUrl?: string | null
}

interface PaymentGroupSyncApiResponse {
  groupId: ApiId
  outTradeNo: string
  status: PaymentGroupStatus
  totalAmount: ApiAmount
  paidAt?: string | null
  orderIds: ApiId[]
  orders: OrderApiView[]
}

const PAYMENT_GROUP_BASE_PATH = '/api/v1/commerce/payments/groups'

/** Initiates the selected payment method. The provider form must be submitted without changing signed fields. */
export async function payOrder(
  orderId: string,
  method: PaymentMethod,
  options: OrderRequestOptions & { channel?: OnlinePaymentChannel } = {}
): Promise<PayResult> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(
    () => fetcher<{ order: OrderApiView; payment: PaymentForm | null }>(`${BASE_PATH}/${encodeURIComponent(orderId)}/pay`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: { method, ...(options.channel ? { channel: options.channel } : {}) }, signal: options.signal })),
    'api.commerce.payOrder'
  )
  return { order: mapOrder(result.order), payment: result.payment }
}

/**
 * Initiates a single combined online CASH payment for multiple pending Mall orders.
 * Only applicable to CASH-payable Mall orders.
 */
export async function payOrdersBatch(
  orderIds: readonly string[],
  options: OrderRequestOptions & { channel: OnlinePaymentChannel; returnTarget?: string }
): Promise<PayBatchResult> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(
    () => fetcher<PayBatchApiResponse>(`${BASE_PATH}/pay/batch`,
      buildOptions({
        apiBase: options.apiBase,
        method: 'POST',
        body: {
          orderIds: [...orderIds],
          method: 'CASH',
          channel: options.channel,
          ...(options.returnTarget ? { returnTarget: options.returnTarget } : {})
        },
        signal: options.signal
      })),
    'api.commerce.payOrderBatch'
  )
  return {
    groupId: normalizeId(result.groupId, 'payment group id'),
    outTradeNo: result.outTradeNo,
    totalAmount: normalizeAmount(result.totalAmount) ?? '0',
    orderIds: result.orderIds.map((id) => normalizeId(id, 'payment group order id')),
    orders: result.orders.map(mapOrder),
    payment: result.payment,
    launchUrl: result.launchUrl ?? null
  }
}

/** Actively queries the gateway for a combined payment group and refreshes all grouped orders. */
export async function syncPaymentGroup(
  groupId: string,
  options: OrderRequestOptions = {}
): Promise<PaymentGroupSyncResult> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(
    () => fetcher<PaymentGroupSyncApiResponse>(`${PAYMENT_GROUP_BASE_PATH}/${encodeURIComponent(groupId)}/sync`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', signal: options.signal })),
    'api.commerce.syncPaymentGroup'
  )
  return {
    groupId: normalizeId(result.groupId, 'payment group id'),
    outTradeNo: result.outTradeNo,
    status: result.status,
    totalAmount: normalizeAmount(result.totalAmount) ?? '0',
    paidAt: result.paidAt ?? null,
    orderIds: result.orderIds.map((id) => normalizeId(id, 'payment group order id')),
    orders: result.orders.map(mapOrder)
  }
}

/**
 * 订单其实已经付清了（409 commerce.order.already_paid）。
 *
 * <p>买家可能在早先打开的支付页付过款、只是通知还没到：付款与取消之前后端会先向通道核实，
 * 发现已付就当场结清再回这个 409。调用方据此重拉订单，而不是停在一个已经过时的「待支付」上。
 * 认 messageKey 而不是只认 409：状态不允许（invalid_transition）同样是 409。</p>
 */
export function isOrderAlreadyPaidError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 409 && error.code === 'commerce.order.already_paid'
}

/**
 * 下单时价格变了（409 commerce.order.price_changed）：买家看完报价之后限时折扣恰好开始或结束、店主改了价或运费。
 * 后端什么都没动（没扣库存、没建单）；调用方重新报价，请买家看过新金额再提交。
 */
export function isPriceChangedError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 409 && error.code === 'commerce.order.price_changed'
}

/**
 * 主动查单补单。本地开发时易支付的异步通知打不到 localhost，
 * 支付完回跳后靠它确认；生产环境也可能比回调先到，同样靠它兜底。
 */
export async function syncPayment(
  orderId: string,
  options: OrderRequestOptions = {}
): Promise<Order> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const order = await unwrap(
    () => fetcher<OrderApiView>(`${BASE_PATH}/${encodeURIComponent(orderId)}/payment/sync`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', signal: options.signal })),
    'api.commerce.syncPayment'
  )
  return mapOrder(order)
}

export async function cancelOrder(
  orderId: string,
  options: OrderRequestOptions = {}
): Promise<Order> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const order = await unwrap(
    () => fetcher<OrderApiView>(`${BASE_PATH}/${encodeURIComponent(orderId)}/cancel`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', signal: options.signal })),
    'api.commerce.cancelOrder'
  )
  return mapOrder(order)
}

/** 确认收货：订单的终点。超过确认期限时后端的定时任务会代为确认。 */
export async function confirmOrderReceipt(
  orderId: string,
  options: OrderRequestOptions = {}
): Promise<Order> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const order = await unwrap(
    () => fetcher<OrderApiView>(`${BASE_PATH}/${encodeURIComponent(orderId)}/receipt`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', signal: options.signal })),
    'api.commerce.confirmOrderReceipt'
  )
  return mapOrder(order)
}
