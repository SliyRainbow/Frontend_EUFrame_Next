/**
 * 订单买家视图模型。
 *
 * 取值与后端 `OrderStatus`、`OrderActor`、`PaymentMethod` 一一对应；状态机迁移规则由后端领域模型统一保障，
 * 前端仅负责展示投影与操作按钮可用性只读判定。所有标识符保持十进制字符串，金额保持 BigDecimal 字符串。
 */
export type OrderStatus = 'PENDING_PAYMENT' | 'PAID' | 'SHIPPED' | 'FULFILLED' | 'CANCELLED' | 'REFUNDED'

/** 订单关键词搜索最大长度，与后端校验保持一致。 */
export const ORDER_SEARCH_MAX_KEYWORD_LENGTH = 80

/** 归一订单搜索关键词：去除首尾空白并截断至最大长度，空串视为未传。 */
export function normalizeOrderSearchKeyword(keyword?: string | null): string | undefined {
  if (typeof keyword !== 'string') return undefined
  const trimmed = keyword.trim().slice(0, ORDER_SEARCH_MAX_KEYWORD_LENGTH)
  return trimmed.length > 0 ? trimmed : undefined
}

export type OrderActor = 'BUYER' | 'MERCHANT' | 'ADMIN' | 'SYSTEM'

/** 订单用什么付清的：积分、余额，或现金通道（易支付）。退款按它原路退回。 */
export type PaymentMethod = 'POINTS' | 'BALANCE' | 'CASH'

/**
 * 订单行：成交快照。商品事后改价、改名、删除都不影响这里，
 * 所以 productId / skuId 只是溯源引用，可能为 null（商品已删）。
 */
export interface OrderLine {
  id: string
  productId: string | null
  skuId: string | null
  productTitle: string
  skuName: string
  /** 下单时刻的商品或规格缩略图快照；历史无图订单为 null。 */
  imageUrl?: string | null
  unitPriceAmount: string | null
  unitPricePoints: number | null
  quantity: number
  lineTotalAmount: string
  lineTotalPoints: number
}

/**
 * 订单的发货信息：送给谁、送到哪、发了没有。
 *
 * <p>收货部分是下单时刻的快照——买家事后改地址簿不会改写已下的订单。
 * carrier/trackingNo/shippedAt 在商户发货后才有值。</p>
 */
export interface OrderShipment {
  receiverName: string
  receiverPhone: string
  province: string
  city: string
  /** 直辖市与部分地区只有两级，可能为 null。 */
  district: string | null
  detail: string
  postalCode: string | null
  carrier: string | null
  trackingNo: string | null
  shippedAt: string | null
  merchantNote: string | null
  confirmedAt: string | null
}

export interface Order {
  id: string
  orderNo: string
  buyerUserId: string
  /** 买家展示名；平台后台批量下发，买家自查或账号已注销时为 null。 */
  buyerName?: string | null
  /** 买家头像地址；平台后台批量下发，未设置或买家自查时为 null。 */
  buyerAvatarUrl?: string | null
  merchantId: string
  /** 店铺展示名；商户查不到时为 null，展示层兜底（与店面商品同一约定）。 */
  merchantName: string | null
  /** 店铺头像：店铺自己设的，没设时是店主的个人头像；两者都没有时为 null，展示层画首字头像。 */
  merchantAvatarUrl: string | null
  status: OrderStatus
  /** 用什么付清的；未付款时为 null（与 paidAt 同生共死）。 */
  paymentMethod: PaymentMethod | null
  /** 应付现金：商品 − 满减 + 现金运费。 */
  totalAmount: string
  /** 应付积分：商品 + 积分运费。 */
  totalPoints: number
  /** 现金运费（开单时按店铺的运费设置算定）；包邮或这张单不收现金时为 0。 */
  shippingAmount: string
  /** 积分运费；包邮或这张单不收积分时为 0。 */
  shippingPoints: number
  /** 满减（只减现金）；没有为 0。 */
  discountAmount: string
  paidAt: string | null
  cancelledAt: string | null
  cancelReason: string | null
  createdAt: string
  lines: OrderLine[]
  /**
   * 发货信息。商户只卖实物，每张订单开单时都带收货快照；
   * 只有收货功能上线（V57）之前的老单没有，为 null。
   */
  shipment: OrderShipment | null
}

/** 状态迁移留痕。创建事件没有 from（订单从无到有），故为 null。 */
export interface OrderEvent {
  from: OrderStatus | null
  to: OrderStatus
  actor: OrderActor
  actorId: string | null
  note: string | null
  createdAt: string
}

/** 买家能否支付：只有待支付。判定规则只许这一处，各页面各判一遍必然分叉。 */
export function canPay(order: Order): boolean {
  return order.status === 'PENDING_PAYMENT'
}

/** 买家能否取消：只有待支付；PAID 之后退款是另一条需要商户/平台参与的路径。 */
export function canCancel(order: Order): boolean {
  return order.status === 'PENDING_PAYMENT'
}

/**
 * 能否用积分支付：每一行都有积分价（纯积分订单）。
 * 含现金行的订单只能等现金通道；后端另有 400/409 兜底，这里是按钮该不该亮的判断。
 */
export function isPointsPayable(order: Order): boolean {
  return order.lines.length > 0 && order.lines.every((line) => line.unitPricePoints !== null)
}

/**
 * 能否用现金支付：每一行都有现金价（纯现金订单），与 {@link isPointsPayable} 互为镜像。
 * 含积分行的订单走现金会被后端 400——现金支付要求整单都是现金行。
 */
export function isCashPayable(order: Order): boolean {
  return order.lines.length > 0 && order.lines.every((line) => line.unitPriceAmount !== null)
}

/** 买家能否确认收货：已发货即可。超过确认期限时系统会代为确认。 */
export function canConfirmReceipt(order: Order): boolean {
  return order.status === 'SHIPPED'
}

/**
 * 商户能否发货：已付款、还没发过。
 * V57 之前的老单没有收货信息，后端拒发（409 commerce.order.shipment_missing），按钮也就不给。
 */
export function canShip(order: Order): boolean {
  return order.status === 'PAID' && order.shipment !== null
}

/**
 * 面单上的一行地址：省市区详址。
 * 与后端 `Consignee.fullAddress()` 同一规则——空的区级不留多余空格。
 */
export function formatShippingAddress(shipment: OrderShipment): string {
  return `${shipment.province}${shipment.city}${shipment.district ?? ''}${shipment.detail}`
}
