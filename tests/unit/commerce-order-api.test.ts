import { paymentForm } from '../fixtures/payment-form'
import { httpFailure } from '../fixtures/api-problem'
/**
 * 订单接口的传输契约。
 *
 * 重点是结算的 Idempotency-Key 头：调用方传入的键必须原样上送（重试安全网），
 * 缺省时 api 层兜底生成一个 UUID。其余是常规的方法/路径/请求体与 id 字符串化，
 * 以及「其实已付清」的 409 怎么认。
 */
import {
  cancelOrder,
  submitConfirmedCheckout,
  fetchOrderDetail,
  fetchOrders,
  isOrderAlreadyPaidError,
  isPriceChangedError,
  payOrder,
  payOrdersBatch,
  quoteOrders,
  syncPayment,
  syncPaymentGroup
} from '../../app/features/commerce/api/order'
import { ApiError, type Fetcher } from '../../app/services/http'

function orderWire(overrides: Record<string, unknown> = {}) {
  return {
    id: 42,
    orderNo: 'EU20260920001',
    buyerUserId: 7,
    merchantId: 9,
    merchantName: '夜流的小铺',
    status: 'PENDING_PAYMENT',
    paymentMethod: null,
    totalAmount: '0.00',
    totalPoints: 600,
    paidAt: null,
    cancelledAt: null,
    cancelReason: null,
    createdAt: '2026-09-20T08:00:00Z',
    lines: [{
      id: 1001,
      productId: 31,
      skuId: 21,
      productTitle: '亚克力立牌',
      skuName: '标准款',
      unitPriceAmount: null,
      unitPricePoints: 300,
      quantity: 2,
      lineTotalAmount: '0.00',
      lineTotalPoints: 600
    }],
    ...overrides
  }
}

function recordingFetcher<T>(data: T) {
  const calls: Array<{ url: string, options: unknown }> = []
  const fetcher = vi.fn(async (url: string, options: unknown) => {
    calls.push({ url, options })
    return { data }
  }) as unknown as Fetcher
  return { calls, fetcher }
}

describe('commerce order api', () => {
  it('submits a confirmed quote and preserves the exact receipt identifiers', async () => {
    const receipt = { id: '9007199254740993', merchantId: '9', cashPayable: true }
    const fetcher = vi.fn().mockResolvedValue({ data: [receipt] })
    const totals = [{ merchantId: '9', totalAmount: '63.84', totalPoints: 640 }]
    const orders = await submitConfirmedCheckout({ cartItemIds: ['11', '12'], confirmedTotals: totals, idempotencyKey: 'key-abc' }, { fetcher })
    expect(orders).toEqual([receipt])
    expect(fetcher).toHaveBeenCalledWith('/api/v1/checkouts', expect.objectContaining({
      method: 'POST', body: { cartItemIds: ['11', '12'], confirmedTotals: totals },
      headers: { 'X-EUFrame-CSRF': '1', 'Idempotency-Key': 'key-abc' }
    }))
  })

  it('requires an existing request key and confirmed totals before submitting', async () => {
    const fetcher = vi.fn()
    await expect(submitConfirmedCheckout({ items: [{ skuId: '21', quantity: 2 }], idempotencyKey: '', confirmedTotals: [] }, { fetcher })).rejects.toThrow()
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('maps the shipping and discount of an order, reading an older response without them as none', async () => {
    const { fetcher } = recordingFetcher({ content: [
      orderWire({ totalAmount: 82.8, shippingAmount: 8, shippingPoints: 80, discountAmount: 5 }), orderWire()
    ], totalElements: 2, totalPages: 1, number: 0, size: 20 })
    const { content: [charged, legacy] } = await fetchOrders({ page: 1, size: 20 }, { fetcher })

    expect(charged).toMatchObject({ totalAmount: '82.8', shippingAmount: '8', shippingPoints: 80, discountAmount: '5' })
    expect(legacy).toMatchObject({ shippingAmount: '0', shippingPoints: 0, discountAmount: '0' })
  })

  it('quoteOrders POSTs the selection without an address and maps every amount to a string', async () => {
    const { calls, fetcher } = recordingFetcher([{
      merchantId: 9, cashPayable: true, pointsPayable: false,
      goodsAmount: 104, goodsPoints: 0, discountAmount: 10, shippingAmount: 8, shippingPoints: 0,
      totalAmount: 102, totalPoints: 0, freeShippingOverAmount: 99, freeShippingOverPoints: null,
      lines: [{ skuId: 21, unitPriceAmount: 52, unitPricePoints: null, quantity: 2 }]
    }])

    const quotes = await quoteOrders({ cartItemIds: ['11', '12'] }, { fetcher })

    expect(calls[0]).toMatchObject({
      url: '/api/v1/commerce/orders/quote',
      options: { method: 'POST', body: { cartItemIds: ['11', '12'] } }
    })
    expect(quotes).toEqual([{
      merchantId: '9', cashPayable: true, pointsPayable: false,
      goodsAmount: '104', goodsPoints: 0, discountAmount: '10', shippingAmount: '8', shippingPoints: 0,
      totalAmount: '102', totalPoints: 0, freeShippingOverAmount: '99', freeShippingOverPoints: null,
      lines: [{ skuId: '21', unitAmount: '52', unitPoints: null, quantity: 2 }]
    }])
  })

  it('fetchOrders GETs the page query and maps content ids', async () => {
    const { calls, fetcher } = recordingFetcher({
      content: [orderWire()],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 20
    })

    const result = await fetchOrders({ page: 2, size: 20 }, { fetcher })

    expect(calls[0]).toEqual({
      url: '/api/v1/commerce/orders',
      options: { retry: false, query: { page: 2, size: 20 }, credentials: 'include' }
    })
    expect(result.content[0]?.id).toBe('42')
  })

  it('fetchOrders forwards trimmed keyword and omits whitespace-only keyword', async () => {
    const { calls, fetcher } = recordingFetcher({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 20
    })

    await fetchOrders({ page: 1, size: 20, status: 'SHIPPED', keyword: '  EU2026  ' }, { fetcher })
    await fetchOrders({ page: 1, size: 20, keyword: '   ' }, { fetcher })

    expect(calls[0]?.options).toMatchObject({ query: { page: 1, size: 20, status: 'SHIPPED', keyword: 'EU2026' } })
    expect(calls[1]?.options).toMatchObject({ query: { page: 1, size: 20 } })
  })

  it('fetchOrderDetail GETs the detail and normalizes event actor ids', async () => {
    const { calls, fetcher } = recordingFetcher({
      order: orderWire(),
      events: [{ from: null, to: 'PENDING_PAYMENT', actor: 'BUYER', actorId: 7, note: null, createdAt: '2026-09-20T08:00:00Z' }]
    })

    const detail = await fetchOrderDetail('42', { fetcher })

    expect(calls[0]).toEqual({
      url: '/api/v1/commerce/orders/42',
      options: { retry: false, credentials: 'include' }
    })
    expect(detail.order.id).toBe('42')
    expect(detail.events[0]).toMatchObject({ actor: 'BUYER', actorId: '7' })
  })

  it('payOrder POSTs the method and returns the order with a passthrough payment form', async () => {
    const { calls, fetcher } = recordingFetcher({
      order: orderWire({ status: 'PENDING_PAYMENT' }),
      payment: paymentForm()
    })

    const result = await payOrder('42', 'CASH', { fetcher })

    expect(result.order.status).toBe('PENDING_PAYMENT')
    // Signed form values pass through unchanged.
    expect(result.payment).toEqual(paymentForm())
    expect(calls[0]).toEqual({
      url: '/api/v1/commerce/orders/42/pay',
      options: {
        retry: false,
        method: 'POST',
        body: { method: 'CASH' },
        headers: { 'X-EUFrame-CSRF': '1' },
        credentials: 'include'
      }
    })
  })

  it('payOrder with POINTS returns a null payment form (already paid) and the order says how it was paid', async () => {
    const { fetcher } = recordingFetcher({ order: orderWire({ status: 'PAID', paymentMethod: 'POINTS' }), payment: null })

    const result = await payOrder('42', 'POINTS', { fetcher })

    expect(result.order.status).toBe('PAID')
    expect(result.order.paymentMethod).toBe('POINTS')
    expect(result.payment).toBeNull()
  })

  it('payOrder with BALANCE pays from the wallet without a redirect', async () => {
    const { calls, fetcher } = recordingFetcher({ order: orderWire({ status: 'PAID' }), payment: null })

    const result = await payOrder('42', 'BALANCE', { fetcher })

    // 余额支付即时结算：与积分一样没有外部支付表单
    expect(result.payment).toBeNull()
    expect(calls[0]).toEqual({
      url: '/api/v1/commerce/orders/42/pay',
      options: {
        retry: false,
        method: 'POST',
        body: { method: 'BALANCE' },
        headers: { 'X-EUFrame-CSRF': '1' },
        credentials: 'include'
      }
    })
  })

  it('syncPayment POSTs to the sync-payment subpath without a body', async () => {
    const { calls, fetcher } = recordingFetcher(orderWire({ status: 'PAID' }))

    const order = await syncPayment('42', { fetcher })

    expect(order.status).toBe('PAID')
    expect(calls[0]).toEqual({
      url: '/api/v1/commerce/orders/42/payment/sync',
      options: { retry: false, method: 'POST', headers: { 'X-EUFrame-CSRF': '1' }, credentials: 'include' }
    })
  })

  it('payOrdersBatch POSTs to pay/batch with CASH method and normalizes the payment group response', async () => {
    const { calls, fetcher } = recordingFetcher({
      groupId: 77,
      outTradeNo: 'PG202612290001',
      totalAmount: 129.8,
      orderIds: [42, 43],
      orders: [orderWire({ id: 42 }), orderWire({ id: 43 })],
      payment: paymentForm(),
      launchUrl: 'https://pay.example.test/launch/abc'
    })

    const result = await payOrdersBatch(['42', '43'], { fetcher, channel: 'ALIPAY' })

    expect(calls[0]).toEqual({
      url: '/api/v1/commerce/orders/pay/batch',
      options: {
        retry: false,
        method: 'POST',
        body: { orderIds: ['42', '43'], method: 'CASH', channel: 'ALIPAY' },
        headers: { 'X-EUFrame-CSRF': '1' },
        credentials: 'include'
      }
    })
    expect(result).toMatchObject({
      groupId: '77',
      outTradeNo: 'PG202612290001',
      totalAmount: '129.8',
      orderIds: ['42', '43'],
      payment: paymentForm(),
      launchUrl: 'https://pay.example.test/launch/abc'
    })
    expect(result.orders.map(o => o.id)).toEqual(['42', '43'])
  })

  it('syncPaymentGroup POSTs to payments/groups sync and normalizes orders and ids', async () => {
    const { calls, fetcher } = recordingFetcher({
      groupId: 77,
      outTradeNo: 'PG202612290001',
      status: 'PAID',
      totalAmount: '129.80',
      paidAt: '2026-12-29T12:00:00Z',
      orderIds: [42, 43],
      orders: [orderWire({ id: 42, status: 'PAID' }), orderWire({ id: 43, status: 'PAID' })]
    })

    const result = await syncPaymentGroup('77', { fetcher })

    expect(calls[0]).toEqual({
      url: '/api/v1/commerce/payments/groups/77/sync',
      options: { retry: false, method: 'POST', headers: { 'X-EUFrame-CSRF': '1' }, credentials: 'include' }
    })
    expect(result).toMatchObject({
      groupId: '77',
      outTradeNo: 'PG202612290001',
      status: 'PAID',
      totalAmount: '129.80',
      paidAt: '2026-12-29T12:00:00Z',
      orderIds: ['42', '43']
    })
    expect(result.orders.map(o => o.status)).toEqual(['PAID', 'PAID'])
  })

  it('cancelOrder POSTs to the cancel subpath without a body', async () => {
    const { calls, fetcher } = recordingFetcher(orderWire({ status: 'CANCELLED' }))

    await cancelOrder('42', { fetcher })

    expect(calls[0]).toEqual({
      url: '/api/v1/commerce/orders/42/cancel',
      options: { retry: false, method: 'POST', headers: { 'X-EUFrame-CSRF': '1' }, credentials: 'include' }
    })
  })

  it('propagates business errors (e.g. cash_not_ready) with messageKey intact', async () => {
    const fetcher = vi.fn(async () => (Promise.reject(httpFailure(400, 'commerce.order.cash_not_ready', '现金支付即将开放')))) as unknown as Fetcher

    const error = await payOrder('42', 'CASH', { fetcher }).catch((reason: unknown) => reason)

    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).status).toBe(400)
    expect((error as ApiError).code).toBe('commerce.order.cash_not_ready')
  })

  it('recognises the already-paid conflict by its message key, not by 409 alone', async () => {
    const conflict = (messageKey: string) => payOrder('42', 'BALANCE', {
      fetcher: vi.fn(async () => (Promise.reject(httpFailure(409, messageKey, '冲突'))))
    }).catch((reason: unknown) => reason)

    expect(isOrderAlreadyPaidError(await conflict('commerce.order.already_paid'))).toBe(true)
    // 同样是 409，「当前状态不能支付」不代表已付清
    expect(isOrderAlreadyPaidError(await conflict('commerce.order.invalid_transition'))).toBe(false)
    expect(isOrderAlreadyPaidError(new Error('commerce.order.already_paid'))).toBe(false)
  })

  it('recognises a price that moved after the buyer confirmed it by its message key', async () => {
    const conflict = (messageKey: string) => submitConfirmedCheckout({ cartItemIds: ['11'], idempotencyKey: 'test', confirmedTotals: [{ merchantId: '9', totalAmount: '19', totalPoints: 0 }] }, {
      fetcher: vi.fn(async () => (Promise.reject(httpFailure(409, messageKey, '冲突'))))
    }).catch((reason: unknown) => reason)

    expect(isPriceChangedError(await conflict('commerce.order.price_changed'))).toBe(true)
    expect(isPriceChangedError(await conflict('commerce.order.stock_insufficient'))).toBe(false)
  })
})
