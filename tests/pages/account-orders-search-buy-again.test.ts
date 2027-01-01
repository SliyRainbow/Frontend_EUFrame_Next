import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import OrdersPage from '../../app/pages/account/orders/index.vue'
import OrderDetailDialog from '../../app/components/commerce/OrderDetailDialog.vue'
import type { AccountOrder, PassOrder } from '../../app/features/commerce/api/accountOrders'
import type { Order, OrderLine } from '../../app/features/commerce/model/order'
import { ApiError } from '../../app/services/http'
import { apiProblem } from '../fixtures/api-problem'

const accountOrdersApi = vi.hoisted(() => ({
  fetchAccountOrders: vi.fn()
}))
vi.mock('../../app/features/commerce/api/accountOrders', () => accountOrdersApi)

const orderApi = vi.hoisted(() => ({
  fetchOrderDetail: vi.fn(),
  payOrder: vi.fn(),
  syncPayment: vi.fn(),
  syncPaymentGroup: vi.fn(),
  cancelOrder: vi.fn(),
  confirmOrderReceipt: vi.fn()
}))
vi.mock('../../app/features/commerce/api/order', async importOriginal => ({
  ...(await importOriginal<typeof import('../../app/features/commerce/api/order')>()),
  ...orderApi
}))

const cartApi = vi.hoisted(() => ({
  addCartItem: vi.fn()
}))
vi.mock('../../app/features/commerce/api/cart', () => cartApi)

vi.mock('../../app/features/commerce/api/paymentSubmit', () => ({ submitPaymentForm: vi.fn() }))
vi.mock('../../app/features/commerce/api/paymentChannels', () => ({ fetchPaymentChannels: vi.fn(async () => ['ALIPAY']) }))
vi.mock('../../app/features/commerce/api/productEvaluation', () => ({ fetchMyOrderEvaluations: vi.fn(async () => []), submitEvaluation: vi.fn() }))
vi.mock('../../app/features/commerce/api/afterSale', async importOriginal => ({
  ...(await importOriginal<typeof import('../../app/features/commerce/api/afterSale')>()),
  fetchOrderAfterSales: vi.fn(async () => []),
  requestAfterSale: vi.fn()
}))
vi.mock('../../app/composables/ui/useFileUpload', () => ({
  useFileUpload: () => ({ uploading: { value: false }, upload: vi.fn() })
}))

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const profileState = { profile: ref<{ balance: string } | null>(null), revalidate: vi.fn(async () => null) }
vi.mock('../../app/composables/user/useCurrentUserProfile', () => ({
  useCurrentUserProfile: () => profileState
}))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    Teleport: true
  }
}

function makeLine(overrides: Partial<OrderLine> = {}): OrderLine {
  return {
    id: '1001',
    productId: '31',
    skuId: '21',
    productTitle: '亚克力立牌',
    skuName: '标准款',
    unitPriceAmount: '35.00',
    unitPricePoints: null,
    quantity: 2,
    lineTotalAmount: '70.00',
    lineTotalPoints: 0,
    ...overrides
  }
}

function makeShopOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: '42',
    orderNo: 'EU20260920001',
    buyerUserId: '7',
    merchantId: '41',
    merchantName: '夜流的小铺',
    merchantAvatarUrl: null,
    status: 'FULFILLED',
    paymentMethod: 'BALANCE',
    totalAmount: '70.00',
    totalPoints: 0,
    shippingAmount: '0',
    shippingPoints: 0,
    discountAmount: '0',
    paidAt: '2026-09-20T08:05:00Z',
    cancelledAt: null,
    cancelReason: null,
    createdAt: '2026-09-20T08:00:00Z',
    lines: [makeLine()],
    shipment: null,
    ...overrides
  }
}

function makePassOrder(overrides: Partial<PassOrder> = {}): PassOrder {
  return {
    id: '9001',
    purchaseNo: 'PASS-20260920',
    name: '月度内容通行证',
    durationDays: 30,
    paymentMethod: 'POINTS',
    paidPoints: 500,
    paidAmount: null,
    expiresAt: '2026-10-20T08:00:00Z',
    expiryKnown: true,
    createdAt: '2026-09-20T08:00:00Z',
    ...overrides
  }
}

function pageOf(content: AccountOrder[], overrides: { totalPages?: number, totalElements?: number, number?: number } = {}) {
  return {
    content,
    totalElements: overrides.totalElements ?? content.length,
    totalPages: overrides.totalPages ?? 1,
    number: overrides.number ?? 0,
    size: 20
  }
}

describe('AccountOrdersPage keyword search & Buy Again', () => {
  beforeEach(() => {
    vi.useRealTimers()
    resetNuxtImportMocks()
    accountOrdersApi.fetchAccountOrders.mockReset()
    cartApi.addCartItem.mockReset()
    for (const mock of Object.values(orderApi)) mock.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    profileState.profile.value = null
    profileState.revalidate.mockClear()
  })

  it('debounces keyword search, combines with status filter, resets to page 1, and shows resettable empty state', async () => {
    vi.useFakeTimers()
    accountOrdersApi.fetchAccountOrders.mockResolvedValue(pageOf(
      [{ id: 'SHOP:42', kind: 'SHOP', order: makeShopOrder() }],
      { totalPages: 2, totalElements: 25 }
    ))

    const wrapper = mount(OrdersPage, { global })
    await flushPromises()

    // Move to page 2 and select status filter PAID
    await wrapper.get('[data-testid="orders-filter-paid"]').trigger('click')
    await flushPromises()
    expect(accountOrdersApi.fetchAccountOrders).toHaveBeenLastCalledWith(
      { page: 1, size: 20, status: 'PAID' },
      expect.anything()
    )

    // Type keyword into SearchField
    accountOrdersApi.fetchAccountOrders.mockResolvedValue(pageOf([]))
    const searchField = wrapper.get('[data-testid="orders-search"]')
    const inputEl = searchField.element as HTMLElement & { value: string }
    inputEl.value = '亚克力'
    await searchField.trigger('input')

    // Should not fire immediately before debounce window
    expect(accountOrdersApi.fetchAccountOrders).toHaveBeenCalledTimes(2)

    vi.advanceTimersByTime(300)
    await flushPromises()

    expect(accountOrdersApi.fetchAccountOrders).toHaveBeenCalledTimes(3)
    expect(accountOrdersApi.fetchAccountOrders).toHaveBeenLastCalledWith(
      { page: 1, size: 20, status: 'PAID', keyword: '亚克力' },
      expect.anything()
    )
    expect(wrapper.find('[data-testid="orders-empty-filtered"]').exists()).toBe(true)

    // Click reset filters button
    accountOrdersApi.fetchAccountOrders.mockResolvedValue(pageOf([{ id: 'SHOP:42', kind: 'SHOP', order: makeShopOrder() }]))
    await wrapper.get('[data-testid="orders-reset-filters"]').trigger('click')
    await flushPromises()

    expect(accountOrdersApi.fetchAccountOrders).toHaveBeenLastCalledWith(
      { page: 1, size: 20, status: null },
      expect.anything()
    )
    expect(wrapper.find('[data-testid="orders-card-42"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('shows Buy Again ONLY on SHOP order cards and NEVER on CONTENT_PASS cards', async () => {
    accountOrdersApi.fetchAccountOrders.mockResolvedValue(pageOf([
      { id: 'SHOP:42', kind: 'SHOP', order: makeShopOrder({ id: '42' }) },
      { id: 'CONTENT_PASS:9001', kind: 'CONTENT_PASS', pass: makePassOrder({ id: '9001' }) }
    ]))

    const wrapper = mount(OrdersPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="orders-card-42"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="orders-buy-again-42"]').exists()).toBe(true)

    const passCard = wrapper.get('[data-testid="orders-pass-9001"]')
    expect(passCard.find('[data-testid*="buy-again"]').exists()).toBe(false)
    expect(passCard.text()).not.toContain('再次购买')
    wrapper.unmount()
  })

  it('disables Buy Again while in-flight and reports partial SKU failures with cart navigation action', async () => {
    const shopOrder = makeShopOrder({
      id: '55',
      lines: [
        makeLine({ id: '1', skuId: '201', quantity: 2 }),
        makeLine({ id: '2', skuId: '202', quantity: 1 }),
        makeLine({ id: '3', skuId: null, quantity: 1 })
      ]
    })
    accountOrdersApi.fetchAccountOrders.mockResolvedValue(pageOf([
      { id: 'SHOP:55', kind: 'SHOP', order: shopOrder }
    ]))

    let resolveFirst!: (value: unknown) => void
    cartApi.addCartItem
      .mockReturnValueOnce(new Promise((resolve) => { resolveFirst = resolve }))
      .mockRejectedValueOnce(new ApiError(404, 'SKU unavailable', 'commerce.sku.not_found', apiProblem(404, 'commerce.sku.not_found', 'SKU unavailable')))

    const wrapper = mount(OrdersPage, { global })
    await flushPromises()

    const buyAgainBtn = wrapper.get('[data-testid="orders-buy-again-55"]')
    await buyAgainBtn.trigger('click')
    expect(buyAgainBtn.attributes('disabled')).toBeDefined()
    expect(cartApi.addCartItem).toHaveBeenCalledTimes(2)

    // Duplicate click while in-flight is ignored and triggers no extra requests
    await buyAgainBtn.trigger('click')
    expect(buyAgainBtn.attributes('disabled')).toBeDefined()
    expect(cartApi.addCartItem).toHaveBeenCalledTimes(2)

    resolveFirst({ itemId: 'c1', skuId: '201', quantity: 2 })
    await flushPromises()

    expect(cartApi.addCartItem).toHaveBeenCalledTimes(2)
    expect(buyAgainBtn.attributes('disabled')).toBeUndefined()
    expect(feedback.warning).toHaveBeenCalledWith({
      title: '已加入 1 件商品，2 件已失效或不可购买已跳过',
      action: { label: '去购物车', to: '/market/cart' }
    })
    wrapper.unmount()
  })

  it('exposes Buy Again in OrderDetailDialog and notifies with cart link on full success', async () => {
    const detailOrder = makeShopOrder({ id: '88', lines: [makeLine({ id: '1', skuId: '301', quantity: 1 })] })
    orderApi.fetchOrderDetail.mockResolvedValue({ order: detailOrder, events: [] })
    cartApi.addCartItem.mockResolvedValue({ itemId: 'c1', skuId: '301', quantity: 1 })

    const wrapper = mount(OrderDetailDialog, {
      props: { open: true, orderId: '88' },
      global
    })
    await flushPromises()

    const buyAgainBtn = wrapper.get('[data-testid="order-detail-buy-again"]')
    await buyAgainBtn.trigger('click')
    await flushPromises()

    expect(cartApi.addCartItem).toHaveBeenCalledWith({ skuId: '301', quantity: 1 }, expect.anything())
    expect(feedback.success).toHaveBeenCalledWith({
      title: '已将 1 件商品加入购物车',
      action: { label: '去购物车', to: '/market/cart' }
    })
    wrapper.unmount()
  })
})
