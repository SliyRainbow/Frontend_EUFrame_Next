import { paymentForm } from '../fixtures/payment-form'
import { apiProblem } from '../fixtures/api-problem'
/**
 * 结算弹窗的流程状态。
 *
 * 钉住：支付方式要等余额取到才定默认（不先选余额再跳走）；换规格数量回到 1、数量受库存约束；
 * 每一单都要收货地址（购物车结算也一样）、没有地址就拦；幂等键按提交内容分配（同样内容重试同一个键、
 * 内容变了换新键、重开清零）；提交后按付法逐单支付——恰好一张现金单直接跳易支付，多张就去订单中心；
 * 支付失败的单不回滚，提示后照样带去订单页；后端说其实已付清的单不算没付；
 * 钱数只取后端报价（报价没到不给合计、不能提交；改数量防抖后再报，只认最后一次；报价失败写出原因可重试）；
 * 下单带上确认过的每单合计，后端说价格变了就重新报价、请买家再确认。
 */
import { flushPromises } from '@vue/test-utils'
import { effectScope, ref, type EffectScope } from 'vue'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import { resetNuxtImportMocks } from '#imports'
import { useCheckout, type CheckoutSource } from '../../app/composables/commerce/useCheckout'
import { ApiError } from '../../app/services/http'
import type { CartItem } from '../../app/features/commerce/model/cart'
import type { Order, OrderLine } from '../../app/features/commerce/model/order'
import type { ShippingAddress } from '../../app/features/commerce/model/shippingAddress'
import type { StorefrontProduct } from '../../app/features/commerce/model/storefront'
import type { OrderQuote } from '../../app/features/commerce/model/checkout'
import type { QuoteInput } from '../../app/features/commerce/api/order'
import { quoteForGroup, quotesForGroups } from '../fixtures/checkout-quotes'

const profileState = vi.hoisted(() => ({
  profile: { value: null as { balance?: string, points?: number } | null },
  refresh: vi.fn()
}))
vi.mock('../../app/composables/user/useCurrentUserProfile', () => ({
  useCurrentUserProfile: () => profileState
}))

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

function product(overrides: Partial<StorefrontProduct> = {}): StorefrontProduct {
  return {
    id: '100', categoryId: null, title: '手办', subtitle: null, description: null,
    coverUrl: null, videoUrl: null, imageUrls: [], attributes: [], originalPoints: null, originalAmount: null, skuCount: 3, listedAt: null,
    merchantId: '41', merchantName: '周边小铺', merchantAvatarUrl: null, minPriceAmount: '30.00', minPricePoints: null, soldOut: false,
    productDiscount: null,
    skus: [
      { regularPriceAmount: '30.00', regularPricePoints: null, id: 's1', skuCode: null, displayName: '默认', imageUrl: null, priceAmount: '30.00', pricePoints: null,
        originalAmount: null, stockQuantity: 3, position: 0, active: true, acceptsMoney: true, acceptsPoints: false },
      { regularPriceAmount: '45.00', regularPricePoints: null, id: 's2', skuCode: null, displayName: '限定', imageUrl: null, priceAmount: '45.00', pricePoints: null,
        originalAmount: null, stockQuantity: null, position: 1, active: true, acceptsMoney: true, acceptsPoints: false },
      { regularPriceAmount: '50.00', regularPricePoints: null, id: 's3', skuCode: null, displayName: '售罄款', imageUrl: null, priceAmount: '50.00', pricePoints: null,
        originalAmount: null, stockQuantity: 0, position: 2, active: true, acceptsMoney: true, acceptsPoints: false }
    ],
    ...overrides
  }
}

function address(id: string, defaultAddress = false): ShippingAddress {
  return {
    id, receiverName: '阿绫', receiverPhone: '13800000000', province: '浙江省', city: '杭州市',
    district: '西湖区', detail: `文三路 ${id} 号`, postalCode: null, defaultAddress
  }
}

function orderLine(overrides: Partial<OrderLine> = {}): OrderLine {
  return {
    id: '1001', productId: '100', skuId: 's1', productTitle: '手办', skuName: '默认', unitPriceAmount: '30.00',
    unitPricePoints: null, quantity: 1, lineTotalAmount: '30.00', lineTotalPoints: 0, ...overrides
  }
}

function order(id: string, lines: OrderLine[] = [orderLine()]): Order & { cashPayable: boolean, pointsPayable: boolean } {
  return {
    cashPayable: lines.every(line => line.unitPriceAmount !== null), pointsPayable: lines.every(line => line.unitPricePoints !== null),
    id, orderNo: `EU${id}`, buyerUserId: '7', merchantId: '41', merchantName: '周边小铺', merchantAvatarUrl: null, status: 'PENDING_PAYMENT',
    paymentMethod: null, totalAmount: '30.00', totalPoints: 0, shippingAmount: '0', shippingPoints: 0, discountAmount: '0', paidAt: null, cancelledAt: null, cancelReason: null,
    createdAt: '2026-09-24T08:00:00Z', lines, shipment: null
  }
}

function cartItem(overrides: Partial<CartItem> = {}): CartItem {
  return {
    itemId: '11', skuId: '21', productId: '31', productTitle: '立牌', coverUrl: null, skuName: '标准款',
    priceAmount: '39.90', pricePoints: null, quantity: 1, merchantId: '41', merchantName: '周边小铺', merchantAvatarUrl: null,
    available: true, unavailableReason: null, ...overrides
  }
}

const scopes: EffectScope[] = []
afterEach(() => { for (const scope of scopes.splice(0)) scope.stop() })

function setup(overrides: Partial<Parameters<typeof useCheckout>[0]> = {}) {
  // 后端按行定价：替身照弹窗此刻的分组报价（不收运费、不减），用例需要运费满减时自己换
  let state: ReturnType<typeof useCheckout> | null = null
  const deps = {
    checkout: vi.fn(async () => [order('9001')]),
    quote: vi.fn(async (): Promise<OrderQuote[]> => quotesForGroups(state!.groups.value)),
    pay: vi.fn(async (orderId: string) => ({ order: order(orderId), payment: null as import('../../app/features/commerce/model/paymentForm').PaymentForm | null })),
    payBatch: vi.fn(async (orderIds: string[]) => ({
      groupId: '7001',
      outTradeNo: 'PG7001',
      totalAmount: '60.00',
      orderIds,
      orders: orderIds.map(id => order(id)),
      payment: paymentForm() as import('../../app/features/commerce/model/paymentForm').PaymentForm | null,
      launchUrl: null
    })),
    loadAddresses: vi.fn(async () => [address('a1'), address('a2', true)]),
    navigate: vi.fn(),
    submitPayment: vi.fn(),
    ...overrides
  }
  const scope = effectScope()
  scopes.push(scope)
  state = scope.run(() => useCheckout(deps))!
  return { checkout: state, deps }
}

const DIRECT: CheckoutSource = { kind: 'direct', product: product(), skuId: 's1', quantity: 2 }

describe('useCheckout', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    profileState.profile = ref({ balance: '100.00', points: 0 })
    profileState.refresh.mockReset().mockResolvedValue(null)
    for (const spy of Object.values(feedback)) spy.mockClear()
  })

  it('does not pay or navigate when the account changes while checkout is pending', async () => {
    let release!: (value: ReturnType<typeof order>[]) => void
    const { checkout, deps } = setup({ checkout: vi.fn(() => new Promise<ReturnType<typeof order>[]>((resolve) => { release = resolve })) })
    checkout.open(DIRECT)
    await flushPromises()
    const submitting = checkout.submit()
    useAuthSession().invalidateSession()
    expect(checkout.source.value).toBeNull()
    expect(checkout.addresses.value).toEqual([])
    release([order('9001')])
    await submitting
    expect(deps.pay).not.toHaveBeenCalled()
    expect(deps.navigate).not.toHaveBeenCalled()
    expect(deps.submitPayment).not.toHaveBeenCalled()
    expect(feedback.success).not.toHaveBeenCalled()
  })

  it('stops between split payments if the session changes during the first payment', async () => {
    let release!: (value: { order: Order, payment: null }) => void
    const { checkout, deps } = setup({
      checkout: vi.fn(async () => [order('9001'), order('9002')]),
      pay: vi.fn(() => new Promise<{ order: Order, payment: null }>((resolve) => { release = resolve }))
    })
    checkout.open(DIRECT)
    await flushPromises()
    const submitting = checkout.submit()
    await flushPromises()
    useAuthSession().invalidateSession()
    release({ order: order('9001'), payment: null })
    await submitting
    expect(deps.pay).toHaveBeenCalledTimes(1)
    expect(deps.navigate).not.toHaveBeenCalled()
    expect(feedback.success).not.toHaveBeenCalled()
  })

  it('discards an address response from a closed checkout and keeps the reopened checkout', async () => {
    let release!: (value: ShippingAddress[]) => void
    let calls = 0
    const { checkout } = setup({ loadAddresses: () => ++calls === 1
      ? new Promise<ShippingAddress[]>((resolve) => { release = resolve })
      : Promise.resolve([address('new')]) })
    checkout.open(DIRECT)
    await flushPromises()
    checkout.close()
    checkout.open(DIRECT)
    await flushPromises()
    release([address('old')])
    await flushPromises()
    expect(checkout.addresses.value.map(item => item.id)).toEqual(['new'])
    expect(checkout.selectedAddressId.value).toBe('new')
  })

  it('waits for the wallet before choosing a default payment method', async () => {
    let settle!: () => void
    profileState.refresh.mockReturnValue(new Promise<void>((resolve) => { settle = resolve }))
    const { checkout } = setup()

    checkout.open(DIRECT)
    await flushPromises()
    expect(checkout.payMethod.value).toBeNull()
    expect(checkout.canSubmit.value).toBe(false)

    settle()
    await flushPromises()
    // 余额 100 够付 30×2：默认用余额
    expect(checkout.payMethod.value).toBe('BALANCE')
    expect(checkout.quote.value).toEqual({ amount: '60.00', points: 0 })
    expect(checkout.canSubmit.value).toBe(true)
  })

  it('falls back to online payment when the balance is short, and follows quantity changes', async () => {
    profileState.profile = ref({ balance: '50.00', points: 0 })
    const { checkout } = setup()
    checkout.open({ ...DIRECT, quantity: 1 })
    await flushPromises()
    expect(checkout.payMethod.value).toBe('BALANCE')

    // 数量加到 2（60 元）后余额不够了：新报价一到，已选的方式失效，退回下一个可用的
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      checkout.setQuantity(2)
      await flushPromises()
      expect(checkout.quoteFresh.value).toBe(false)
      expect(checkout.canSubmit.value).toBe(false)
      await vi.advanceTimersByTimeAsync(300)
      await flushPromises()
      expect(checkout.payMethod.value).toBe('CASH')
      checkout.onlineChannel.value = 'ALIPAY'
      expect(checkout.quote.value).toEqual({ amount: '60.00', points: 0 })
    } finally {
      vi.useRealTimers()
    }
  })

  it('resets the quantity on a variant change, keeps it within stock and ignores sold-out variants', async () => {
    const { checkout } = setup()
    checkout.open(DIRECT)
    await flushPromises()

    checkout.setQuantity(7)
    expect(checkout.quantity.value).toBe(3)
    checkout.setQuantity(0)
    expect(checkout.quantity.value).toBe(1)
    checkout.selectSku('s2')
    expect(checkout.quantity.value).toBe(1)
    checkout.setQuantity(200)
    expect(checkout.quantity.value).toBe(99)
    checkout.selectSku('s3')
    expect(checkout.skuId.value).toBe('s2')
  })

  it('preselects the default address and blocks any checkout without one, carts included', async () => {
    const { checkout } = setup()
    checkout.open(DIRECT)
    await flushPromises()
    expect(checkout.selectedAddressId.value).toBe('a2')

    const empty = setup({ loadAddresses: vi.fn(async () => []) }).checkout
    empty.open(DIRECT)
    await flushPromises()
    expect(empty.blockers.value).toEqual([{ kind: 'address' }])
    expect(empty.canSubmit.value).toBe(false)

    // 商户只卖实物：购物车来的单同样要送货，不存在「不问地址」的结算
    empty.open({ kind: 'cart', items: [cartItem()] })
    await flushPromises()
    expect(empty.blockers.value).toEqual([{ kind: 'address' }])
  })

  it('blocks a shop whose items mix cash-only and points-only prices', async () => {
    const { checkout } = setup()
    checkout.open({ kind: 'cart', items: [cartItem(), cartItem({ itemId: '12', skuId: '22', priceAmount: null, pricePoints: 100 })] })
    await flushPromises()

    expect(checkout.blockers.value).toEqual([{ kind: 'unpayable', merchantName: '周边小铺' }])
    expect(checkout.canSubmit.value).toBe(false)
  })

  it('submits the selection with the address, pays with the balance and opens the new order', async () => {
    const { checkout, deps } = setup()
    checkout.open(DIRECT)
    await flushPromises()

    await checkout.submit()

    expect(deps.checkout).toHaveBeenCalledWith({
      items: [{ skuId: 's1', quantity: 2 }], addressId: 'a2', idempotencyKey: expect.any(String),
      // 买家确认过的金额：后端下单时重新定价，对不上就拒单
      confirmedTotals: [{ merchantId: '41', totalAmount: '60.00', totalPoints: 0 }]
    }, expect.any(AbortSignal))
    expect(deps.pay).toHaveBeenCalledWith('9001', 'BALANCE', expect.any(AbortSignal))
    expect(feedback.success).toHaveBeenCalledWith('支付成功')
    expect(deps.navigate).toHaveBeenCalledWith('/account/orders/9001')
  })

  it('goes straight to the gateway for exactly one cash order', async () => {
    const { checkout, deps } = setup({
      pay: vi.fn(async (orderId: string) => ({ order: order(orderId), payment: paymentForm() }))
    })
    checkout.open(DIRECT)
    await flushPromises()
    checkout.choosePayMethod('CASH')
    checkout.onlineChannel.value = 'ALIPAY'

    await checkout.submit()

    expect(deps.submitPayment).toHaveBeenCalledWith(paymentForm())
    expect(deps.navigate).not.toHaveBeenCalled()
  })

  it('submits a single combined payment form via pay/batch for multi-shop cash checkout and pays points-only orders with points', async () => {
    const pointsOrder = order('9002', [orderLine({ unitPriceAmount: null, unitPricePoints: 100, lineTotalAmount: '0.00', lineTotalPoints: 100 })])
    profileState.profile = ref({ balance: '0.00', points: 500 })
    const { checkout, deps } = setup({
      checkout: vi.fn(async () => [order('9001'), order('9003'), pointsOrder]),
      pay: vi.fn(async (orderId: string) => ({ order: order(orderId), payment: null }))
    })
    checkout.open({ kind: 'cart', items: [
      cartItem(),
      cartItem({ itemId: '12', merchantId: '42', merchantName: '另一家' }),
      cartItem({ itemId: '13', merchantId: '43', merchantName: '积分铺', priceAmount: null, pricePoints: 100 })
    ] })
    await flushPromises()
    expect(checkout.payMethod.value).toBe('CASH')
    expect(checkout.combinedCashCheckout.value).toBe(true)
    expect(checkout.cashOrderCount.value).toBe(2)
    expect(checkout.canSubmit.value).toBe(false)
    checkout.onlineChannel.value = 'ALIPAY'
    expect(checkout.canSubmit.value).toBe(true)

    await checkout.submit()

    expect(deps.pay).toHaveBeenCalledTimes(1)
    expect(deps.pay).toHaveBeenCalledWith('9002', 'POINTS', expect.any(AbortSignal))
    expect(deps.payBatch).toHaveBeenCalledTimes(1)
    expect(deps.payBatch).toHaveBeenCalledWith(['9001', '9003'], 'ALIPAY', expect.any(AbortSignal))
    expect(deps.checkout).toHaveBeenCalledWith(expect.objectContaining({ cartItemIds: ['11', '12', '13'], addressId: 'a2' }), expect.any(AbortSignal))
    expect(deps.submitPayment).toHaveBeenCalledTimes(1)
    expect(deps.submitPayment).toHaveBeenCalledWith(paymentForm())
    expect(deps.navigate).not.toHaveBeenCalled()
  })

  it('warns and opens the order center when pay/batch fails for a multi-shop cash checkout', async () => {
    profileState.profile = ref({ balance: '0.00', points: 0 })
    const { checkout, deps } = setup({
      checkout: vi.fn(async () => [order('9001'), order('9003')]),
      payBatch: vi.fn(async () => { throw new Error('Gateway unavailable') })
    })
    checkout.open({ kind: 'cart', items: [
      cartItem(),
      cartItem({ itemId: '12', merchantId: '42', merchantName: '另一家' })
    ] })
    await flushPromises()
    checkout.onlineChannel.value = 'WECHAT'

    await checkout.submit()

    expect(deps.payBatch).toHaveBeenCalledWith(['9001', '9003'], 'WECHAT', expect.any(AbortSignal))
    expect(deps.submitPayment).not.toHaveBeenCalled()
    expect(feedback.warning).toHaveBeenCalledWith('订单已提交，部分订单未能完成支付，可在订单中心继续支付')
    expect(deps.navigate).toHaveBeenCalledWith('/account/orders')
  })

  it('keeps multi-shop BALANCE and POINTS checkouts on per-order payment without calling pay/batch', async () => {
    profileState.profile = ref({ balance: '200.00', points: 1000 })
    const { checkout, deps } = setup({
      checkout: vi.fn(async () => [order('9001'), order('9002')])
    })
    checkout.open({ kind: 'cart', items: [
      cartItem({ priceAmount: '30.00', pricePoints: 300 }),
      cartItem({ itemId: '12', merchantId: '42', merchantName: '另一家', priceAmount: '40.00', pricePoints: 400 })
    ] })
    await flushPromises()
    expect(checkout.payMethod.value).toBe('BALANCE')
    expect(checkout.combinedCashCheckout.value).toBe(false)

    await checkout.submit()

    expect(deps.payBatch).not.toHaveBeenCalled()
    expect(deps.pay).toHaveBeenCalledTimes(2)
    expect(deps.pay).toHaveBeenNthCalledWith(1, '9001', 'BALANCE', expect.any(AbortSignal))
    expect(deps.pay).toHaveBeenNthCalledWith(2, '9002', 'BALANCE', expect.any(AbortSignal))
    expect(deps.submitPayment).not.toHaveBeenCalled()
    expect(deps.navigate).toHaveBeenCalledWith('/account/orders')

    vi.mocked(deps.pay).mockClear()
    vi.mocked(deps.navigate).mockClear()
    checkout.choosePayMethod('POINTS')
    await checkout.submit()

    expect(deps.payBatch).not.toHaveBeenCalled()
    expect(deps.pay).toHaveBeenCalledTimes(2)
    expect(deps.pay).toHaveBeenNthCalledWith(1, '9001', 'POINTS', expect.any(AbortSignal))
    expect(deps.pay).toHaveBeenNthCalledWith(2, '9002', 'POINTS', expect.any(AbortSignal))
    expect(deps.submitPayment).not.toHaveBeenCalled()
  })

  it('leaves cash payment unstarted when a points-only order cannot be paid', async () => {
    const pointsOrder = order('9002', [orderLine({ unitPriceAmount: null, unitPricePoints: 100, lineTotalAmount: '0.00', lineTotalPoints: 100 })])
    profileState.profile = ref({ balance: '0.00', points: 500 })
    const { checkout, deps } = setup({
      checkout: vi.fn(async () => [order('9001'), order('9003'), pointsOrder]),
      pay: vi.fn(async () => { throw new Error('Payment unavailable') })
    })
    checkout.open({ kind: 'cart', items: [
      cartItem(),
      cartItem({ itemId: '12', merchantId: '42' }),
      cartItem({ itemId: '13', merchantId: '43', priceAmount: null, pricePoints: 100 })
    ] })
    await flushPromises()
    checkout.onlineChannel.value = 'WECHAT'
    await checkout.submit()
    expect(deps.pay).toHaveBeenCalledTimes(1)
    expect(deps.pay).toHaveBeenCalledWith('9002', 'POINTS', expect.any(AbortSignal))
    expect(deps.payBatch).not.toHaveBeenCalled()
    expect(deps.submitPayment).not.toHaveBeenCalled()
    expect(deps.navigate).toHaveBeenCalledWith('/account/orders')
  })

  it('reuses the idempotency key for a retry, changes it with the content and clears it on reopen', async () => {
    const failing = vi.fn(async () => { throw new Error('库存不足') })
    const { checkout } = setup({ checkout: failing })
    checkout.open(DIRECT)
    await flushPromises()

    await checkout.submit()
    await checkout.submit()
    const keyOf = (call: number) => (failing.mock.calls[call] as unknown as [{ idempotencyKey: string }])[0].idempotencyKey
    // 同样的内容再提交：同一个键，后端回放而不是再建一单
    expect(keyOf(1)).toBe(keyOf(0))

    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      checkout.setQuantity(1)
      await vi.advanceTimersByTimeAsync(300)
      await flushPromises()
    } finally {
      vi.useRealTimers()
    }
    await checkout.submit()
    expect(keyOf(2)).not.toBe(keyOf(0))

    checkout.open(DIRECT)
    await flushPromises()
    await checkout.submit()
    // 重新打开是一次新的结算：隔一会儿再买同一件东西不能拿回上次的订单
    expect(keyOf(3)).not.toBe(keyOf(0))
    expect(checkout.submitting.value).toBe(false)
  })

  it('keeps going when a payment fails, warns, and still opens the orders', async () => {
    const { checkout, deps } = setup({ pay: vi.fn(async () => { throw new Error('余额不足') }) })
    checkout.open(DIRECT)
    await flushPromises()

    await checkout.submit()

    expect(feedback.warning).toHaveBeenCalledWith('订单已提交，部分订单未能完成支付，可在订单中心继续支付')
    expect(deps.navigate).toHaveBeenCalledWith('/account/orders/9001')
  })

  it('does not count an order the server finds already paid as unpaid', async () => {
    // 重试回放了早先的单，买家其实已在那时打开的支付页付过：后端核实到后结清并回 409
    const alreadyPaid = new ApiError(409, '订单已通过现金支付付清，请勿重复付款', 'commerce.order.already_paid', apiProblem(409, 'commerce.order.already_paid', '订单已通过现金支付付清，请勿重复付款'))
    const { checkout, deps } = setup({ pay: vi.fn(async () => { throw alreadyPaid }) })
    checkout.open(DIRECT)
    await flushPromises()

    await checkout.submit()

    expect(feedback.warning).not.toHaveBeenCalled()
    expect(feedback.success).toHaveBeenCalledWith('支付成功')
    expect(deps.navigate).toHaveBeenCalledWith('/account/orders/9001')
  })

  it('charges what the quote says, shipping and discount included, and gives no total before it arrives', async () => {
    let answer!: (quotes: OrderQuote[]) => void
    const { checkout } = setup({
      quote: vi.fn(() => new Promise<OrderQuote[]>((resolve) => { answer = resolve }))
    })
    checkout.open(DIRECT)
    await flushPromises()
    // 钱包到了、报价没到：不给合计，付法列表还在加载，不能提交
    expect(checkout.quote.value).toBeNull()
    expect(checkout.payOptionsReady.value).toBe(false)
    expect(checkout.canSubmit.value).toBe(false)
    expect(checkout.blockers.value).toEqual([])

    answer([quoteForGroup(checkout.groups.value[0]!, { shippingAmount: '8.00', discountAmount: '5.00' })])
    await flushPromises()
    // 60 − 5 + 8
    expect(checkout.quote.value).toEqual({ amount: '63.00', points: 0 })
    expect(checkout.payMethod.value).toBe('BALANCE')
    expect(checkout.canSubmit.value).toBe(true)
  })

  it('shows each line at the quoted price when a flash sale started after the page loaded', async () => {
    const { checkout } = setup({
      quote: vi.fn(async () => [{
        ...quoteForGroup(checkout.groups.value[0]!),
        totalAmount: '48.00',
        goodsAmount: '48.00',
        lines: [{ skuId: 's1', unitAmount: '24.00', unitPoints: null, quantity: 2 }]
      }])
    })
    checkout.open(DIRECT)
    await flushPromises()

    expect(checkout.groups.value[0]!.lines[0]!.unitAmount).toBe('24.00')
    expect(checkout.quote.value).toEqual({ amount: '48.00', points: 0 })
  })

  it('only trusts the answer to the latest quote request', async () => {
    const answers: ((quotes: OrderQuote[]) => void)[] = []
    const requests: QuoteInput[] = []
    const { checkout } = setup({
      quote: vi.fn((input: QuoteInput) => {
        requests.push(input)
        return new Promise<OrderQuote[]>((resolve) => { answers.push(resolve) })
      })
    })
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    try {
      checkout.open(DIRECT)
      await flushPromises()
      answers[0]!([quoteForGroup(checkout.groups.value[0]!)])
      await flushPromises()
      expect(checkout.quote.value).toEqual({ amount: '60.00', points: 0 })

      // 连点三下数量：停手之后才报一次价
      for (const value of [3, 1, 3]) {
        checkout.setQuantity(value)
        await flushPromises()
      }
      expect(requests).toHaveLength(1)
      expect(checkout.quote.value).toBeNull()
      await vi.advanceTimersByTimeAsync(300)
      expect(requests.map(input => input.items?.[0]?.quantity)).toEqual([2, 3])

      // 3 件的报价还没回来又改成 1 件：先发出的那份即使后回来，也不能当 1 件的合计
      checkout.setQuantity(1)
      await flushPromises()
      await vi.advanceTimersByTimeAsync(300)
      answers[2]!([quoteForGroup(checkout.groups.value[0]!)])
      answers[1]!([{ ...quoteForGroup(checkout.groups.value[0]!), totalAmount: '90.00' }])
      await flushPromises()
      expect(checkout.quote.value).toEqual({ amount: '30.00', points: 0 })
    } finally {
      vi.useRealTimers()
    }
  })

  it('writes out why a quote failed, keeps the toast quiet and lets the buyer retry', async () => {
    const soldOut = new ApiError(409, '「手办」库存不足', 'commerce.order.stock_insufficient', apiProblem(409, 'commerce.order.stock_insufficient', '「手办」库存不足'))
    const quote = vi.fn<(input: QuoteInput, signal: AbortSignal) => Promise<OrderQuote[]>>()
      .mockRejectedValueOnce(soldOut)
    const { checkout } = setup({ quote })
    quote.mockImplementation(async () => quotesForGroups(checkout.groups.value))
    checkout.open(DIRECT)
    await flushPromises()

    expect(checkout.blockers.value).toEqual([{ kind: 'quote', message: '「手办」库存不足' }])
    expect(soldOut.silent).toBe(true)
    expect(checkout.canSubmit.value).toBe(false)

    checkout.retryQuote()
    await flushPromises()
    expect(checkout.blockers.value).toEqual([])
    expect(checkout.canSubmit.value).toBe(true)
  })

  it('re-quotes and asks again when the price moved before the order was placed', async () => {
    const moved = new ApiError(409, '价格有变动，请确认新的金额后再提交', 'commerce.order.price_changed', apiProblem(409, 'commerce.order.price_changed', '价格有变动，请确认新的金额后再提交'))
    const { checkout, deps } = setup({ checkout: vi.fn(async () => { throw moved }) })
    checkout.open(DIRECT)
    await flushPromises()
    expect(deps.quote).toHaveBeenCalledTimes(1)

    await checkout.submit()

    expect(moved.silent).toBe(true)
    expect(feedback.warning).toHaveBeenCalledWith('价格有变动，已按最新价格重新计算，请确认后再提交')
    expect(deps.pay).not.toHaveBeenCalled()
    expect(deps.quote).toHaveBeenCalledTimes(2)
    await flushPromises()
    expect(checkout.canSubmit.value).toBe(true)
  })

  it('registers a newly created address, selects it, clears the address blocker, and preserves checkout state without re-quoting', async () => {
    const { checkout, deps } = setup({ loadAddresses: vi.fn(async () => []) })
    checkout.open(DIRECT)
    await flushPromises()

    expect(checkout.blockers.value).toEqual([{ kind: 'address' }])
    expect(checkout.canSubmit.value).toBe(false)
    expect(deps.quote).toHaveBeenCalledTimes(1)

    checkout.choosePayMethod('CASH')
    checkout.onlineChannel.value = 'ALIPAY'
    const first = address('a9', true)
    checkout.registerAddress(first)

    expect(checkout.addresses.value).toEqual([first])
    expect(checkout.selectedAddressId.value).toBe('a9')
    expect(checkout.blockers.value).toEqual([])
    expect(checkout.canSubmit.value).toBe(true)
    expect(checkout.skuId.value).toBe('s1')
    expect(checkout.quantity.value).toBe(2)
    expect(checkout.payMethod.value).toBe('CASH')
    expect(checkout.onlineChannel.value).toBe('ALIPAY')
    expect(deps.quote).toHaveBeenCalledTimes(1)

    // Registering a second default address clears the previous default flag and selects the new one
    const second = address('a10', true)
    checkout.registerAddress(second)
    expect(checkout.addresses.value.map(item => [item.id, item.defaultAddress])).toEqual([
      ['a10', true],
      ['a9', false]
    ])
    expect(checkout.selectedAddressId.value).toBe('a10')
    expect(deps.quote).toHaveBeenCalledTimes(1)
  })
})
