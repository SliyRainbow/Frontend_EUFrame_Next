/**
 * 结算（确认订单）的前端模型：这一单怎么拆、能用什么付、各种付法下要付多少。
 *
 * <p>全是纯函数，不碰网络——支付方式的可用性、应付合计这些"按钮亮不亮、数字写多少"的判断
 * 都在这里一处定义，结算弹窗只照着画。真正的把关仍在后端（余额、积分、库存都会再判一次）。</p>
 *
 * <p>钱数只取后端的结算报价（{@link OrderQuote}，与下单同一段定价）：运费、满减、限时折扣都只在后端算，
 * 前端自己加行价算出的数，遇上运费与满减就和实际扣的对不上。没有报价时不给合计。</p>
 *
 * <p>拆单口径与后端一致：按商户分组，一组就是一张订单。能不能用某种方式付，
 * 与 model/order.ts 的 isCashPayable / isPointsPayable 同一口径——整单每一行都有那种价才行。</p>
 */
import { compareAmounts, multiplyAmount, subtractAmounts, sumAmounts } from '../../../utils/amount'
import type { CartItem } from './cart'
import type { StorefrontProduct } from './storefront'

/** 余额支付即时扣钱包；在线支付跳易支付；积分支付即时扣积分。 */
export type CheckoutPayMethod = 'BALANCE' | 'CASH' | 'POINTS'

/** 展示顺序即推荐顺序：钱包余额在前（即时到账），在线支付其次，积分最后。 */
export const CHECKOUT_PAY_METHODS: readonly CheckoutPayMethod[] = ['BALANCE', 'CASH', 'POINTS']

export interface CheckoutLine {
  /** 购物车来源是条目 id，立即购买是规格 id：只作渲染 key。 */
  key: string
  skuId: string
  productId: string | null
  title: string
  skuName: string | null
  imageUrl: string | null
  /** 现金单价；null 表示这一行不收现金。 */
  unitAmount: string | null
  /** 积分单价；null 表示这一行不收积分。 */
  unitPoints: number | null
  quantity: number
}

/** 一个商户的一组行 = 下单后的一张订单。 */
export interface CheckoutGroup {
  merchantId: string
  merchantName: string | null
  merchantAvatarUrl: string | null
  lines: CheckoutLine[]
}

/** 某种付法下的应付：现金部分 + 积分部分（纯积分的那几张单在现金类付法下自动用积分付）。 */
export interface CheckoutQuote {
  amount: string | null
  points: number
}

export type PayMethodUnavailableReason = 'unsupported' | 'insufficient'

export interface PayMethodOption {
  method: CheckoutPayMethod
  available: boolean
  /** 不可用的原因；可用时为 null。 */
  reason: PayMethodUnavailableReason | null
  /** 这种付法下的应付；付不了（unsupported）时为 null。 */
  quote: CheckoutQuote | null
}

/** 买家手头的钱：余额与积分。null 表示还不知道（资料没取到），此时不拦，交给后端判。 */
export interface CheckoutWallet {
  balance: string | null
  points: string | number | null
}

/** 报价里的一行：此刻的成交单价，下单时快照的就是它。 */
export interface OrderQuoteLine {
  skuId: string
  unitAmount: string | null
  unitPoints: number | null
  quantity: number
}

/**
 * 后端的结算报价（`POST /api/commerce/orders/quote`）里的一张单：与下单走同一段定价，
 * 已含限时折扣、满减（只减现金）与运费。
 */
export interface OrderQuote {
  merchantId: string
  cashPayable: boolean
  pointsPayable: boolean
  /** 商品现金小计（限时折扣之后、满减之前）。 */
  goodsAmount: string
  goodsPoints: number
  /** 满减；没有为 0。 */
  discountAmount: string
  /** 用现金类方式付时收的运费；包邮为 0。 */
  shippingAmount: string
  /** 用积分付时收的运费；包邮为 0。 */
  shippingPoints: number
  /** 用余额 / 在线支付付这一单要付的：商品 − 满减 + 运费。 */
  totalAmount: string
  /** 用积分付这一单要付的：商品 + 积分运费。 */
  totalPoints: number
  /** 这家店现金满多少包邮（按满减之后的商品金额判断）；不设为 null。 */
  freeShippingOverAmount: string | null
  freeShippingOverPoints: number | null
  lines: OrderQuoteLine[]
}

// ---------------------------------------------------------------------------
// 来源 → 分组
// ---------------------------------------------------------------------------

/** 购物车勾选的条目按商户分组，保持购物车里的先后序（与后端拆单同序）。 */
export function groupsFromCart(items: CartItem[]): CheckoutGroup[] {
  const groups = new Map<string, CheckoutGroup>()
  for (const item of items) {
    const merchantId = item.merchantId ?? ''
    let group = groups.get(merchantId)
    if (!group) {
      group = { merchantId, merchantName: item.merchantName, merchantAvatarUrl: item.merchantAvatarUrl, lines: [] }
      groups.set(merchantId, group)
    }
    group.lines.push({
      key: item.itemId,
      skuId: item.skuId,
      productId: item.productId,
      title: item.productTitle ?? '',
      skuName: item.skuName,
      imageUrl: item.coverUrl,
      unitAmount: item.priceAmount,
      unitPoints: item.pricePoints,
      quantity: item.quantity
    })
  }
  return [...groups.values()]
}

/** 立即购买：一件商品的一个规格。规格不存在时返回空（界面据此显示"规格已下架"）。 */
export function groupsFromProduct(product: StorefrontProduct, skuId: string, quantity: number): CheckoutGroup[] {
  const sku = product.skus.find((candidate) => candidate.id === skuId)
  if (!sku) return []
  return [{
    merchantId: product.merchantId,
    merchantName: product.merchantName,
    merchantAvatarUrl: product.merchantAvatarUrl,
    lines: [{
      key: sku.id,
      skuId: sku.id,
      productId: product.id,
      title: product.title,
      skuName: sku.displayName,
      imageUrl: sku.imageUrl ?? product.coverUrl,
      unitAmount: sku.priceAmount,
      unitPoints: sku.pricePoints,
      quantity
    }]
  }]
}

/**
 * 用报价里的成交单价替换页面早先拿到的行价：限时折扣可能刚好开始或结束、店主可能刚改了价，
 * 弹窗里每一行写的都应当是下单时会快照的那个价。报价里找不到的行（还没报到）照旧。
 */
export function applyQuotes(groups: CheckoutGroup[], quotes: readonly OrderQuote[] | null): CheckoutGroup[] {
  if (!quotes) return groups
  return groups.map((group) => {
    const quote = quotes.find((candidate) => candidate.merchantId === group.merchantId)
    if (!quote) return group
    return {
      ...group,
      lines: group.lines.map((line) => {
        const quoted = quote.lines.find((candidate) => candidate.skuId === line.skuId)
        return quoted ? { ...line, unitAmount: quoted.unitAmount, unitPoints: quoted.unitPoints } : line
      })
    }
  })
}

// ---------------------------------------------------------------------------
// 能不能付、付多少
// ---------------------------------------------------------------------------

export function lineAmount(line: CheckoutLine): string | null {
  return line.unitAmount === null ? null : multiplyAmount(line.unitAmount, line.quantity)
}

export function linePoints(line: CheckoutLine): number | null {
  return line.unitPoints === null ? null : line.unitPoints * line.quantity
}

export function itemCount(groups: CheckoutGroup[]): number {
  return groups.reduce((sum, group) => sum + group.lines.reduce((lines, line) => lines + line.quantity, 0), 0)
}

/** 一组（一张订单）能用现金 / 积分付吗：整单每一行都有那种价才行。 */
export function groupPayability(group: CheckoutGroup): { cash: boolean; points: boolean } {
  const lines = group.lines
  return {
    cash: lines.length > 0 && lines.every((line) => line.unitAmount !== null),
    points: lines.length > 0 && lines.every((line) => line.unitPoints !== null)
  }
}

/**
 * 两种都付不了的组：同一家店里既有只收现金的、又有只收积分的商品。
 * 这种单建出来也付不掉，结算前就要拦下并请买家分开结算。
 */
export function unpayableGroups(groups: CheckoutGroup[]): CheckoutGroup[] {
  return groups.filter((group) => {
    const payability = groupPayability(group)
    return !payability.cash && !payability.points
  })
}

/** 一组（一张订单）最终用哪种货币结。 */
export type SettlementCurrency = 'cash' | 'points'

/**
 * 一组在某种付法下用什么结；这种付法付不了这一组时返回 null。
 *
 * <ul>
 *   <li>积分支付：这一组得能用积分付；</li>
 *   <li>余额 / 在线支付：能付现金的组付现金，只收积分的组照旧用积分付（下单后自动扣）
 *       ——与订单中心的支付规则一致。</li>
 * </ul>
 *
 * <p>应付合计与每一行显示的小计都按它取，两处不会各算各的。</p>
 */
export function settlementCurrency(group: CheckoutGroup, method: CheckoutPayMethod): SettlementCurrency | null {
  const payability = groupPayability(group)
  if (method === 'POINTS') return payability.points ? 'points' : null
  if (payability.cash) return 'cash'
  return payability.points ? 'points' : null
}

/**
 * 某种付法下的应付；这种付法付不了这一单、或还没有报价时返回 null。
 *
 * <p>每一组都得有结算货币（见 {@link settlementCurrency}）；现金类付法还要求至少有一组付现金
 * ——全是积分商品时选余额 / 在线支付没有意义。每组的钱数取报价里那张单的合计（含运费、满减），
 * 不用行价自己加。</p>
 */
export function quoteFor(
  groups: CheckoutGroup[],
  quotes: readonly OrderQuote[] | null,
  method: CheckoutPayMethod
): CheckoutQuote | null {
  if (groups.length === 0 || !quotes) return null
  const amounts: string[] = []
  let points = 0
  for (const group of groups) {
    const currency = settlementCurrency(group, method)
    const quote = quotes.find((candidate) => candidate.merchantId === group.merchantId)
    if (currency === null || !quote) return null
    if (currency === 'cash') amounts.push(quote.totalAmount)
    else points += quote.totalPoints
  }
  if (method !== 'POINTS' && amounts.length === 0) return null
  return { amount: amounts.length > 0 ? sumAmounts(amounts) : null, points }
}

/**
 * 还差多少包邮：这张单按所付的货币收了运费、这家店又设了包邮门槛时，返回还差的商品金额（或积分）；
 * 否则（已包邮、没设门槛）为 null。现金按满减之后的商品金额算，与后端判断包邮同一口径。
 */
export function freeShippingGap(quote: OrderQuote, currency: SettlementCurrency): string | number | null {
  if (currency === 'cash') {
    if (quote.freeShippingOverAmount === null || (compareAmounts(quote.shippingAmount, '0') ?? 0) <= 0) return null
    const paidGoods = subtractAmounts(quote.goodsAmount, quote.discountAmount)
    const gap = paidGoods === null ? null : subtractAmounts(quote.freeShippingOverAmount, paidGoods)
    return gap !== null && (compareAmounts(gap, '0') ?? 0) > 0 ? gap : null
  }
  if (quote.freeShippingOverPoints === null || quote.shippingPoints <= 0) return null
  const gap = quote.freeShippingOverPoints - quote.goodsPoints
  return gap > 0 ? gap : null
}

/** 余额够不够付现金部分、积分够不够付积分部分；不知道余额 / 积分时不拦。 */
function affordable(quote: CheckoutQuote, method: CheckoutPayMethod, wallet: CheckoutWallet): boolean {
  if (quote.points > 0 && wallet.points !== null && (compareAmounts(String(wallet.points), String(quote.points)) ?? -1) < 0) return false
  if (method === 'BALANCE' && quote.amount !== null && wallet.balance !== null) {
    return (compareAmounts(wallet.balance, quote.amount) ?? -1) >= 0
  }
  return true
}

/** 三种付法各自可不可用、为什么、要付多少。没有报价时一律不可用——调用方此时应显示加载态。 */
export function payMethodOptions(
  groups: CheckoutGroup[],
  quotes: readonly OrderQuote[] | null,
  wallet: CheckoutWallet
): PayMethodOption[] {
  return CHECKOUT_PAY_METHODS.map((method) => {
    const quote = quoteFor(groups, quotes, method)
    if (!quote) return { method, available: false, reason: 'unsupported', quote: null }
    return affordable(quote, method, wallet)
      ? { method, available: true, reason: null, quote }
      : { method, available: false, reason: 'insufficient', quote }
  })
}

/** 默认选中：按展示顺序取第一个可用的；一个都不可用时为 null。 */
export function defaultPayMethod(options: PayMethodOption[]): CheckoutPayMethod | null {
  return options.find((option) => option.available)?.method ?? null
}
