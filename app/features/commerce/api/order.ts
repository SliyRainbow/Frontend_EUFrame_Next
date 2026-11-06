import { ApiError, buildOptions, getDefaultFetcher, unwrap, type Fetcher } from '../../../services/http'
import {
  mapOrder,
  mapOrderEvent,
  type OrderApiView,
  type OrderEventApiRecord
} from './order-mapping'
import type { OrderQuote } from '../model/checkout'
import type { Order, OrderEvent, OrderStatus, PaymentMethod } from '../model/order'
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

export interface CheckoutInput {
  /** 直接结算（立即购买）：与 cartItemIds 二选一。 */
  items?: CheckoutItemInput[]
  /** 从购物车结算：勾选的条目 id 集合。 */
  cartItemIds?: string[]
  /** 收货地址 id；不传则后端取默认地址。商户只卖实物，每张订单都要配送。 */
  addressId?: string | null
  /**
   * 幂等键：买家的「重试安全网」——网络重试、双击带着同一个键重提，
   * 得到的是已建的那批订单，而不是第二张单。
   *
   * <p>语义上必须由调用方在一次结算会话期间生成并持有（含其全部重试）；
   * 这里缺省时生成一个只是兜底——那样每次重试都换新键，防重复就失效了。</p>
   */
  idempotencyKey?: string
  /**
   * 买家确认过的每张单合计（报价的 totalAmount / totalPoints）。后端下单时重新定价，
   * 对不上就 409 `commerce.order.price_changed`、什么都不动（见 {@link isPriceChangedError}）。
   */
  confirmedTotals?: ConfirmedTotal[]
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

/** 报价的条目写法与结算相同（items 与 cartItemIds 二选一），只是不需要地址。 */
export type QuoteInput = Pick<CheckoutInput, 'items' | 'cartItemIds'>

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

const BASE_PATH = '/api/commerce/orders'

export async function checkoutOrders(
  input: CheckoutInput,
  options: OrderRequestOptions = {}
): Promise<Order[]> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const orders = await unwrap(
    () => fetcher<OrderApiView[]>(BASE_PATH, buildOptions({
      apiBase: options.apiBase,
      method: 'POST',
      body: {
        items: input.items,
        cartItemIds: input.cartItemIds,
        addressId: input.addressId ?? null,
        confirmedTotals: input.confirmedTotals
      },
      headers: { 'Idempotency-Key': input.idempotencyKey ?? crypto.randomUUID() },
      signal: options.signal
    })),
    'api.commerce.checkoutOrder'
  )
  return orders.map(mapOrder)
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
  params: { page: number; size: number; status?: OrderStatus | null },
  options: OrderRequestOptions = {}
): Promise<OrderPage> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(
    () => fetcher<Omit<OrderPage, 'content'> & { content: OrderApiView[] }>(BASE_PATH, buildOptions({
      apiBase: options.apiBase,
      signal: options.signal,
      query: { page: params.page, size: params.size, ...(params.status ? { status: params.status } : {}) }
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

/** 支付响应：POINTS 已支付（payUrl 为 null）；CASH 返回易支付跳转地址。 */
export interface PayResult {
  order: Order
  /**
   * 易支付的跳转地址（服务端签好名的外链）。前端原样透传给浏览器跳转——
   * 不解析、不修改、也不过 safeUrl：safeUrl 防的是 XSS 注入的不可信输入，
   * 而 payUrl 的信任边界在后端（网关配置 + 签名），这里只是搬运。
   */
  payUrl: string | null
}

/**
 * 支付。POINTS 扣积分、BALANCE 扣钱包余额（余额不足后端 400 wallet.balance_insufficient），
 * 两者都即时结算、payUrl 为 null；CASH 每次都开一个新的支付链接，返回 payUrl 跳易支付
 * （未配置时后端 503 not_configured）。
 *
 * <p>无论哪种付法，后端都先向通道核实这张单早先开过的支付链接：已经付过就当场结清并回 409
 * （见 {@link isOrderAlreadyPaidError}）；通道暂时查不到就回 502、不扣款，请买家稍后再试。</p>
 */
export async function payOrder(
  orderId: string,
  method: PaymentMethod,
  options: OrderRequestOptions = {}
): Promise<PayResult> {
  const fetcher = options.fetcher ?? getDefaultFetcher()
  const result = await unwrap(
    () => fetcher<{ order: OrderApiView; payUrl: string | null }>(`${BASE_PATH}/${encodeURIComponent(orderId)}/pay`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', body: { method }, signal: options.signal })),
    'api.commerce.payOrder'
  )
  return { order: mapOrder(result.order), payUrl: result.payUrl }
}

/**
 * 订单其实已经付清了（409 commerce.order.already_paid）。
 *
 * <p>买家可能在早先打开的支付页付过款、只是通知还没到：付款与取消之前后端会先向通道核实，
 * 发现已付就当场结清再回这个 409。调用方据此重拉订单，而不是停在一个已经过时的「待支付」上。
 * 认 messageKey 而不是只认 409：状态不允许（invalid_transition）同样是 409。</p>
 */
export function isOrderAlreadyPaidError(error: unknown): boolean {
  return error instanceof ApiError && error.code === 409 && error.messageKey === 'commerce.order.already_paid'
}

/**
 * 下单时价格变了（409 commerce.order.price_changed）：买家看完报价之后限时折扣恰好开始或结束、店主改了价或运费。
 * 后端什么都没动（没扣库存、没建单）；调用方重新报价，请买家看过新金额再提交。
 */
export function isPriceChangedError(error: unknown): boolean {
  return error instanceof ApiError && error.code === 409 && error.messageKey === 'commerce.order.price_changed'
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
    () => fetcher<OrderApiView>(`${BASE_PATH}/${encodeURIComponent(orderId)}/sync-payment`,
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
    () => fetcher<OrderApiView>(`${BASE_PATH}/${encodeURIComponent(orderId)}/confirm-receipt`,
      buildOptions({ apiBase: options.apiBase, method: 'POST', signal: options.signal })),
    'api.commerce.confirmOrderReceipt'
  )
  return mapOrder(order)
}
