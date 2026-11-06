import { computed, onScopeDispose, ref, watch } from 'vue'
import { navigateTo, useI18n, useRuntimeConfig } from '#imports'
import { useFeedback } from '../ui/useFeedback'
import { useCurrentUserProfile } from '../user/useCurrentUserProfile'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import {
  checkoutOrders,
  isOrderAlreadyPaidError,
  isPriceChangedError,
  payOrder,
  quoteOrders,
  type CheckoutInput,
  type PayResult,
  type QuoteInput
} from '../../features/commerce/api/order'
import { fetchMyAddresses } from '../../features/commerce/api/shipping-address'
import type { CartItem } from '../../features/commerce/model/cart'
import {
  applyQuotes,
  defaultPayMethod,
  groupsFromCart,
  groupsFromProduct,
  itemCount,
  payMethodOptions,
  unpayableGroups,
  type CheckoutGroup,
  type CheckoutPayMethod,
  type CheckoutWallet,
  type OrderQuote
} from '../../features/commerce/model/checkout'
import { canPay, isCashPayable, isPointsPayable, type Order } from '../../features/commerce/model/order'
import type { ShippingAddress } from '../../features/commerce/model/shipping-address'
import { purchaseLimit, skuInStock, type StorefrontProduct } from '../../features/commerce/model/storefront'
import { ApiError } from '../../services/http'
import { normalizeAmount } from '../../utils/amount'
import { resolveErrorMessage } from '../../utils/error-message'

/** 结算从哪来：购物车勾选，或商品页的立即购买（弹窗里还能换规格、改数量）。 */
export type CheckoutSource =
  | { kind: 'cart'; items: CartItem[] }
  | { kind: 'direct'; product: StorefrontProduct; skuId: string; quantity: number }

/** 提交按钮为什么是灰的；界面按它给出去处，而不是让按钮无声地不可点。 */
export type CheckoutBlocker =
  | { kind: 'empty' }
  | { kind: 'soldOut' }
  | { kind: 'address' }
  | { kind: 'unpayable'; merchantName: string | null }
  | { kind: 'noMethod' }
  /** 报价失败（库存不足、店铺暂停……）：message 是后端给的原因。 */
  | { kind: 'quote'; message: string }

/** 改数量连点时，停手这么久才重新报价。 */
const QUOTE_DEBOUNCE_MS = 300

export interface UseCheckoutOptions {
  /** 以下均为测试注入用；生产走默认实现。 */
  checkout?: (input: CheckoutInput, signal?: AbortSignal) => Promise<Order[]>
  quote?: (input: QuoteInput, signal: AbortSignal) => Promise<OrderQuote[]>
  pay?: (orderId: string, method: CheckoutPayMethod, signal?: AbortSignal) => Promise<PayResult>
  loadAddresses?: (signal?: AbortSignal) => Promise<ShippingAddress[]>
  navigate?: (to: string) => unknown
  /** 跳转到易支付；默认 window.location.assign。 */
  redirect?: (url: string) => void
}

/**
 * 结算弹窗的全部状态与流程：拆单预览、收货地址、支付方式、提交与支付。
 *
 * <p>弹窗是在原页面上打开的（对齐淘宝、京东的"确认订单"弹层），所以来源数据由页面直接交进来——
 * 购物车的条目、商品页的商品。钱数则只取后端的结算报价（运费、满减、限时折扣都在那里算，
 * 与下单同一段定价）：打开就报价，改数量防抖后再报，只认最后一次请求的结果；报价没到或对不上眼下的
 * 数量时不给合计、不能提交。</p>
 *
 * <p>幂等键按"提交内容"分配：同样的内容（同样的规格、数量、地址）无论重试几次都用同一个键，
 * 后端回放已建的那批单；内容一变就换新键——那已经是另一次结算了。每次打开弹窗都从零开始，
 * 否则隔了一会儿再买同一件东西，会被当成上一次的重试而拿回旧订单。</p>
 *
 * <p>支付方式要等余额与积分取到之后才定默认值：缓存里的资料不含余额和积分，
 * 先按"不知道"选了余额支付、取回来又跳成在线支付，那一下闪动就是 bug。</p>
 */
export function useCheckout(options: UseCheckoutOptions = {}) {
  const { t } = useI18n()
  const feedback = useFeedback()
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const { profile, refresh: refreshProfile } = useCurrentUserProfile()
  const { sessionKey } = useAuthSession()

  const checkout: NonNullable<UseCheckoutOptions['checkout']> = options.checkout
    ?? ((input, signal) => checkoutOrders(input, { apiBase, signal }))
  const requestQuote = options.quote
    ?? ((input: QuoteInput, signal: AbortSignal) => quoteOrders(input, { apiBase, signal }))
  const pay: NonNullable<UseCheckoutOptions['pay']> = options.pay
    ?? ((orderId, method, signal) => payOrder(orderId, method, { apiBase, signal }))
  const loadAddresses: NonNullable<UseCheckoutOptions['loadAddresses']> = options.loadAddresses
    ?? (signal => fetchMyAddresses({ apiBase, signal }))
  const navigate = options.navigate ?? ((to: string) => navigateTo(to))
  const redirect = options.redirect ?? ((url: string) => { window.location.assign(url) })

  const source = ref<CheckoutSource | null>(null)
  /** 立即购买时弹窗里可改的规格与数量。 */
  const skuId = ref<string | null>(null)
  const quantity = ref(1)

  const product = computed(() => (source.value?.kind === 'direct' ? source.value.product : null))
  const selectedSku = computed(() => product.value?.skus.find((sku) => sku.id === skuId.value) ?? null)
  const maxQuantity = computed(() => purchaseLimit(selectedSku.value))

  const sourceGroups = computed<CheckoutGroup[]>(() => {
    const current = source.value
    if (!current) return []
    if (current.kind === 'cart') return groupsFromCart(current.items)
    return skuId.value ? groupsFromProduct(current.product, skuId.value, quantity.value) : []
  })

  // ---------------------------------------------------------------------------
  // 报价：钱数只在后端算（与下单同一段定价）
  // ---------------------------------------------------------------------------

  /** 每次打开都是一次新的结算：同样的条目隔一会儿再买，也要重新报价。 */
  const openCount = ref(0)
  const identity = computed(() => JSON.stringify([sessionKey.value, openCount.value, source.value !== null]))
  const openingRequests = useRequestScope(identity)
  const writes = useRequestScope(identity)
  const quoteInput = computed<QuoteInput | null>(() => {
    const current = source.value
    if (!current) return null
    if (current.kind === 'cart') {
      return current.items.length > 0 ? { cartItemIds: current.items.map((item) => item.itemId) } : null
    }
    return skuId.value ? { items: [{ skuId: skuId.value, quantity: quantity.value }] } : null
  })
  const quoteKey = computed(() => (quoteInput.value ? JSON.stringify([openCount.value, quoteInput.value]) : null))
  /** 最近拿到的报价。改了数量、新报价还没回来时它还在：只拿来显示单价与付法，不拿来给合计。 */
  const orderQuotes = ref<OrderQuote[] | null>(null)
  const quotedKey = ref<string | null>(null)
  const quoteError = ref<string | null>(null)
  /** 报价对得上眼下的规格与数量。 */
  const quoteFresh = computed(() => quoteKey.value !== null && quotedKey.value === quoteKey.value)

  let quoteTimer: ReturnType<typeof setTimeout> | null = null
  let quoteController: AbortController | null = null

  function cancelPendingQuote() {
    if (quoteTimer) clearTimeout(quoteTimer)
    quoteTimer = null
    quoteController?.abort()
    quoteController = null
  }
  onScopeDispose(cancelPendingQuote)

  async function refreshQuote(key: string, input: QuoteInput) {
    quoteController?.abort()
    const controller = new AbortController()
    quoteController = controller
    try {
      const quotes = await requestQuote(input, controller.signal)
      // 只认最后一次请求：先发出、后回来的那一份对应的已经不是眼下的数量了
      if (controller.signal.aborted || key !== quoteKey.value) return
      orderQuotes.value = quotes
      quotedKey.value = key
      quoteError.value = null
    } catch (error) {
      const stale = controller.signal.aborted || key !== quoteKey.value
      // 过期的请求不提示；业务原因（库存不足、店铺暂停……）写在弹窗里、不再弹全局提示；登录失效照常交给全局处理
      if (error instanceof ApiError && (stale || (error.code >= 400 && error.code < 500 && error.code !== 401))) {
        error.silent = true
      }
      if (stale) return
      quoteError.value = resolveErrorMessage(error, t, 'api.commerce.quoteOrders')
    }
  }

  watch(quoteKey, (key) => {
    cancelPendingQuote()
    quoteError.value = null
    if (!key) return
    const input = quoteInput.value!
    // 刚打开立刻报价；之后连点数量的那几下合成一次
    if (quotedKey.value === null) void refreshQuote(key, input)
    else quoteTimer = setTimeout(() => { quoteTimer = null; void refreshQuote(key, input) }, QUOTE_DEBOUNCE_MS)
  })

  /**
   * 重新报价：报价失败（网络抖动、补了库存）后重试，或下单时被告知价格变了。
   * 新报价回来之前旧的就不算数了——不给合计、不能提交，免得拿着旧金额再撞一次。
   */
  function retryQuote() {
    const key = quoteKey.value
    const input = quoteInput.value
    if (!key || !input) return
    cancelPendingQuote()
    quoteError.value = null
    quotedKey.value = null
    void refreshQuote(key, input)
  }

  /** 行价按报价里的成交单价写：限时折扣可能刚好开始或结束、店主可能刚改了价。 */
  const groups = computed<CheckoutGroup[]>(() => applyQuotes(sourceGroups.value, orderQuotes.value))
  const lines = computed(() => groups.value.flatMap((group) => group.lines))
  const totalItems = computed(() => itemCount(groups.value))

  // ---------------------------------------------------------------------------
  // 收货地址
  // ---------------------------------------------------------------------------

  const addresses = ref<ShippingAddress[]>([])
  const addressesLoaded = ref(false)
  const selectedAddressId = ref<string | null>(null)
  const selectedAddress = computed(() =>
    addresses.value.find((address) => address.id === selectedAddressId.value) ?? null)

  async function refreshAddresses() {
    const request = openingRequests.begin()
    try {
      const result = await loadAddresses(request.signal)
      if (!request.current()) return
      addresses.value = result
      selectedAddressId.value = addresses.value.find((address) => address.defaultAddress)?.id
        ?? addresses.value[0]?.id
        ?? null
    } catch (failure) {
      if (!request.current()) {
        if (failure instanceof ApiError) failure.silent = true
        return
      }
      // 全局错误钩子已提示；地址簿取不到时按"没有地址"处理，提交会被拦下并给出管理地址的入口
      addresses.value = []
      selectedAddressId.value = null
    } finally {
      if (request.current()) addressesLoaded.value = true
      request.finish()
    }
  }

  // ---------------------------------------------------------------------------
  // 支付方式
  // ---------------------------------------------------------------------------

  const walletSettled = ref(false)
  const wallet = computed<CheckoutWallet>(() => ({
    balance: normalizeAmount(profile.value?.balance ?? null),
    points: profile.value?.points ?? null
  }))
  const payOptions = computed(() => payMethodOptions(groups.value, orderQuotes.value, wallet.value))
  /** 付法列表要等余额与报价都到了才画：先画出一排「不可用」再跳成可用，那一下闪动就是 bug。 */
  const payOptionsReady = computed(() => walletSettled.value && orderQuotes.value !== null)
  const payMethod = ref<CheckoutPayMethod | null>(null)
  /** 所选付法下的应付；报价对不上眼下的数量时为 null（界面显示计算中）。 */
  const quote = computed(() => (quoteFresh.value
    ? payOptions.value.find((option) => option.method === payMethod.value)?.quote ?? null
    : null))

  // 换了规格/数量、余额取回来之后，已选的方式可能不再可用：退回默认，而不是停在一个灰掉的选项上
  watch([payOptions, payOptionsReady], () => {
    if (!payOptionsReady.value) return
    const current = payOptions.value.find((option) => option.method === payMethod.value)
    if (!current?.available) payMethod.value = defaultPayMethod(payOptions.value)
  })

  function choosePayMethod(method: CheckoutPayMethod) {
    if (payOptions.value.find((option) => option.method === method)?.available) payMethod.value = method
  }

  // ---------------------------------------------------------------------------
  // 立即购买：规格与数量
  // ---------------------------------------------------------------------------

  /** 换规格时数量回到 1：把旧规格的数量带到新规格上，库存语义就对不上了（与商品页一致）。 */
  function selectSku(id: string) {
    const sku = product.value?.skus.find((candidate) => candidate.id === id)
    if (!sku || !skuInStock(sku)) return
    skuId.value = id
    quantity.value = 1
  }

  /** 数量夹在 [1, 库存上限] 之间。 */
  function setQuantity(value: number) {
    quantity.value = Math.min(maxQuantity.value, Math.max(1, value))
  }

  // ---------------------------------------------------------------------------
  // 能不能提交
  // ---------------------------------------------------------------------------

  const blockers = computed<CheckoutBlocker[]>(() => {
    if (!source.value) return []
    if (lines.value.length === 0) return [{ kind: 'empty' }]
    const found: CheckoutBlocker[] = []
    if (product.value && (product.value.soldOut || !selectedSku.value || !skuInStock(selectedSku.value))) {
      found.push({ kind: 'soldOut' })
    }
    if (addressesLoaded.value && !selectedAddress.value) found.push({ kind: 'address' })
    for (const group of unpayableGroups(groups.value)) {
      found.push({ kind: 'unpayable', merchantName: group.merchantName })
    }
    if (quoteError.value) found.push({ kind: 'quote', message: quoteError.value })
    if (payOptionsReady.value && found.length === 0 && payMethod.value === null) found.push({ kind: 'noMethod' })
    return found
  })

  const submitting = ref(false)
  const ready = computed(() => walletSettled.value && addressesLoaded.value)
  const canSubmit = computed(() =>
    source.value !== null && ready.value && quoteFresh.value && blockers.value.length === 0
    && payMethod.value !== null && !submitting.value)

  // ---------------------------------------------------------------------------
  // 打开 / 提交
  // ---------------------------------------------------------------------------

  const idempotencyKeys = new Map<string, string>()

  watch(sessionKey, close, { flush: 'sync' })
  watch(identity, () => {
    cancelPendingQuote()
    addresses.value = []
    selectedAddressId.value = null
    addressesLoaded.value = walletSettled.value = submitting.value = false
    orderQuotes.value = null
    quotedKey.value = quoteError.value = null
    idempotencyKeys.clear()
  }, { flush: 'sync' })

  function open(next: CheckoutSource) {
    source.value = next
    if (next.kind === 'direct') {
      skuId.value = next.skuId
      quantity.value = Math.max(1, next.quantity)
    }
    payMethod.value = null
    walletSettled.value = false
    addressesLoaded.value = false
    orderQuotes.value = null
    quotedKey.value = null
    quoteError.value = null
    openCount.value++
    idempotencyKeys.clear()
    void refreshAddresses()
    // 余额与积分以最新为准：缓存里的资料本就不含这两项
    const request = openingRequests.begin()
    void refreshProfile().catch(() => undefined).finally(() => {
      if (request.current()) walletSettled.value = true
      request.finish()
    })
  }

  function close() {
    source.value = null
  }

  /**
   * 幂等键只按「买什么、送到哪」分配，不含确认过的金额：上一次其实已经下成功、只是响应丢了，
   * 这时价格又变了，带着同一个键重提拿回的是已建的那批单，而不是按新价再建一批。
   */
  function checkoutInput(): CheckoutInput {
    const current = source.value!
    const addressId = selectedAddressId.value
    const body: Omit<CheckoutInput, 'idempotencyKey' | 'confirmedTotals'> = current.kind === 'cart'
      ? { cartItemIds: current.items.map((item) => item.itemId), addressId }
      : { items: [{ skuId: skuId.value ?? '', quantity: quantity.value }], addressId }
    const signature = JSON.stringify(body)
    let key = idempotencyKeys.get(signature)
    if (!key) {
      key = crypto.randomUUID()
      idempotencyKeys.set(signature, key)
    }
    const confirmedTotals = (orderQuotes.value ?? []).map((quote) => ({
      merchantId: quote.merchantId,
      totalAmount: quote.totalAmount,
      totalPoints: quote.totalPoints
    }))
    return { ...body, idempotencyKey: key, confirmedTotals }
  }

  /**
   * 下单并按所选方式逐单支付。
   *
   * <p>订单一旦建成，支付失败的那几张也不回滚——它们留在订单中心可以继续付；
   * 所以支付阶段单张失败不拦其它单，最后把人带去订单页。恰好一张现金单时直接跳易支付。</p>
   */
  async function submit(): Promise<void> {
    const method = payMethod.value
    if (!canSubmit.value || !method) return
    const request = writes.begin()
    if (!request.current()) return
    submitting.value = true
    try {
      const orders = await checkout(checkoutInput(), request.signal)
      if (!request.current()) return
      const cashPayUrls: string[] = []
      let unpaid = 0
      for (const order of orders) {
        if (!request.current()) return
        if (!canPay(order)) continue
        try {
          if (method === 'POINTS') {
            await pay(order.id, 'POINTS', request.signal)
          } else if (isCashPayable(order)) {
            const result = await pay(order.id, method, request.signal)
            if (method === 'CASH' && result.payUrl) cashPayUrls.push(result.payUrl)
          } else if (isPointsPayable(order)) {
            // 只收积分的那张单在现金类付法下照旧用积分付掉
            await pay(order.id, 'POINTS', request.signal)
          }
        } catch (error) {
          if (!request.current()) {
            if (error instanceof ApiError) error.silent = true
            return
          }
          // 具体原因（余额不足、网关未配置……）全局错误钩子已提示；这张单留在订单中心继续付。
          // 已付清（买家在早先打开的支付页付过，后端刚核实到）不算没付：随后打开的订单页会显示已付款
          if (!isOrderAlreadyPaidError(error)) unpaid++
        }
      }

      if (!request.current()) return
      if (method === 'CASH' && cashPayUrls.length === 1 && unpaid === 0) {
        // payUrl 是服务端签好名的外链，原样跳转（信任边界在后端，见 PayResult 的注释）
        redirect(cashPayUrls[0]!)
        return
      }
      if (unpaid > 0) feedback.warning(t('pages.checkout.submittedUnpaid'))
      else feedback.success(t(cashPayUrls.length > 1 ? 'pages.checkout.submittedSplit' : 'pages.checkout.submitted'))
      await navigate(orders.length === 1 ? `/account/orders/${orders[0]!.id}` : '/account/orders')
    } catch (error) {
      if (!request.current()) {
        if (error instanceof ApiError) error.silent = true
        return
      }
      // 价格在买家看过报价之后变了：后端什么都没动，重新报价、请买家看过新金额再提交
      if (isPriceChangedError(error)) {
        (error as ApiError).silent = true
        feedback.warning(t('pages.checkout.priceChanged'))
        retryQuote()
      }
      // 其余（库存不足、地址无效……）由全局错误钩子提示；弹窗留着，改完可以直接再提交
    } finally {
      if (request.current()) submitting.value = false
      request.finish()
    }
  }

  return {
    source, product, selectedSku, skuId, quantity, maxQuantity,
    groups, lines, totalItems,
    orderQuotes, quoteFresh, quoteError, retryQuote,
    addresses, addressesLoaded, selectedAddressId, selectedAddress,
    wallet, walletSettled, payOptions, payOptionsReady, payMethod, quote,
    blockers, ready, canSubmit, submitting,
    open, close, submit, selectSku, setQuantity, choosePayMethod
  }
}

export type CheckoutState = ReturnType<typeof useCheckout>
