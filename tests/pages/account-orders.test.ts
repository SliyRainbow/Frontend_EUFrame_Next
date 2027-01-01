import { submitPaymentForm } from '../../app/features/commerce/api/paymentSubmit'
import { paymentForm } from '../fixtures/payment-form'
import { apiProblem } from '../fixtures/api-problem'
/**
 * 订单中心（列表 + 详情）。
 *
 * 钉住：状态筛选 chip、卡片渲染、支付按钮只在「待支付且纯积分」时出现、
 * 取消确认流、详情页的行快照与事件时间线、付款时间旁写明支付方式、
 * 以及付款时后端发现这张单其实已付清（409）就重拉，不停在过时的「待支付」上。
 * 售后：付过款的单才取售后、进行中的或最近一次的售后摆一张卡片、「申请售后」只在
 * 订单状态允许且没有进行中的、次数没用完时出现，申请对话框只列允许的类型，提交后去售后详情；
 * 退款了的单写「已退款」，进度条终点换成「退款完成」。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { navigateTo, resetNuxtImportMocks, setMockRoute } from '#imports'
import OrdersPage from '../../app/pages/account/orders/index.vue'
import AfterSaleRequestDialog from '../../app/components/commerce/AfterSaleRequestDialog.vue'
import OrderDetailDialog from '../../app/components/commerce/OrderDetailDialog.vue'
import OrderLineEvaluationDialog from '../../app/components/commerce/OrderLineEvaluationDialog.vue'
import { ApiError } from '../../app/services/http'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import type { AfterSale } from '../../app/features/commerce/model/afterSale'
import type { Order, OrderLine } from '../../app/features/commerce/model/order'

vi.mock('../../app/features/commerce/api/paymentSubmit', () => ({ submitPaymentForm: vi.fn() }))

vi.mock('../../app/features/commerce/api/paymentChannels', () => ({ fetchPaymentChannels: vi.fn(async () => ['ALIPAY', 'WECHAT']) }))
const orderApi = vi.hoisted(() => ({
  checkoutOrders: vi.fn(),
  fetchOrders: vi.fn(),
  fetchOrderDetail: vi.fn(),
  payOrder: vi.fn(),
  syncPayment: vi.fn(),
  syncPaymentGroup: vi.fn(),
  cancelOrder: vi.fn()
}))
// 只替换发请求的函数；isOrderAlreadyPaidError 这类判定用真的，页面认错误的口径才算被测到
vi.mock('../../app/features/commerce/api/accountOrders', () => ({
  fetchAccountOrders: async (...args: unknown[]) => {
    const page = await orderApi.fetchOrders(...args)
    return { ...page, content: page.content.map((order: Order) => ({ id: `SHOP:${order.id}`, kind: 'SHOP', order })) }
  }
}))

vi.mock('../../app/features/commerce/api/order', async importOriginal => ({
  ...(await importOriginal<typeof import('../../app/features/commerce/api/order')>()),
  ...orderApi
}))

/** 后端核实到买家在早先打开的支付页付过款、当场结清后的回应。 */
function alreadyPaid(): ApiError {
  return new ApiError(409, '订单已支付，请勿重复付款', 'commerce.order.already_paid', apiProblem(409, 'commerce.order.already_paid', '订单已支付，请勿重复付款'))
}

// 完成的订单才会问评价；默认一条都没评过
const evaluationApi = vi.hoisted(() => ({
  fetchMyOrderEvaluations: vi.fn(),
  submitEvaluation: vi.fn()
}))
vi.mock('../../app/features/commerce/api/productEvaluation', () => evaluationApi)
vi.mock('../../app/composables/ui/useFileUpload', () => ({
  useFileUpload: () => ({ uploading: { value: false }, upload: vi.fn() })
}))

// 售后：默认这张单一次也没申请过
const afterSaleApi = vi.hoisted(() => ({ fetchOrderAfterSales: vi.fn(), requestAfterSale: vi.fn() }))
vi.mock('../../app/features/commerce/api/afterSale', async importOriginal => ({
  ...(await importOriginal<typeof import('../../app/features/commerce/api/afterSale')>()),
  ...afterSaleApi
}))

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

// 余额提示的数据源：与生产同一条 useCurrentUserProfile 链路，这里只喂 balance 字段
const profileState = { profile: ref<{ balance: string } | null>(null), revalidate: vi.fn(async () => null) }
vi.mock('../../app/composables/user/useCurrentUserProfile', () => ({
  useCurrentUserProfile: () => profileState
}))

// ModalDialog 内容是 Teleport 出去的；打桩后才能在 wrapper 里查到
const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    Teleport: true
  }
}

function afterSale(overrides: Partial<AfterSale> = {}): AfterSale {
  return {
    id: '77', orderId: '42', orderNo: 'EU20260920001', buyerUserId: '21', merchantId: '41', merchantName: '夜流的小铺',
    type: 'REFUND_ONLY', status: 'REQUESTED', reason: '拍错了', resolutionNote: null,
    dueAt: '2026-09-22T09:00:00Z', returnReceiverName: null, returnReceiverPhone: null, returnReceiverAddress: null,
    returnCarrier: null, returnTrackingNo: null, returnShippedAt: null, paymentMethod: 'POINTS',
    refundAmount: null, refundPoints: 600, createdAt: '2026-09-20T09:00:00Z', closedAt: null,
    ...overrides
  }
}

function line(overrides: Partial<OrderLine> = {}): OrderLine {
  return {
    id: '1001',
    productId: '31',
    skuId: '21',
    productTitle: '亚克力立牌',
    skuName: '标准款',
    unitPriceAmount: null,
    unitPricePoints: 300,
    quantity: 2,
    lineTotalAmount: '0.00',
    lineTotalPoints: 600,
    ...overrides
  }
}

function order(overrides: Partial<Order> = {}): Order {
  return {
    id: '42',
    orderNo: 'EU20260920001',
    buyerUserId: '7',
    merchantId: '41',
    merchantName: '夜流的小铺', merchantAvatarUrl: null,
    status: 'PENDING_PAYMENT',
    paymentMethod: null,
    totalAmount: '0.00',
    totalPoints: 600,
    shippingAmount: '0',
    shippingPoints: 0,
    discountAmount: '0',
    paidAt: null,
    cancelledAt: null,
    cancelReason: null,
    createdAt: '2026-09-20T08:00:00Z',
    lines: [line()],
    shipment: null,
    ...overrides
  }
}

function threeOrders(): Order[] {
  return [
    order(),
    order({
      id: '43',
      orderNo: 'EU20260920002',
      totalAmount: '35.00',
      totalPoints: 0,
      lines: [line({ id: '1002', unitPriceAmount: '35.00', unitPricePoints: null, lineTotalAmount: '35.00', lineTotalPoints: 0 })]
    }),
    order({ id: '44', orderNo: 'EU20260920003', status: 'PAID', paymentMethod: 'POINTS', paidAt: '2026-09-20T09:00:00Z' })
  ]
}

function pageOf(content: Order[]) {
  return { content, totalElements: content.length, totalPages: 1, number: 0, size: 20 }
}

describe('AccountOrdersPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const mock of Object.values(orderApi)) mock.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    profileState.profile.value = null
    profileState.revalidate.mockClear()
    orderApi.fetchOrders.mockResolvedValue(pageOf(threeOrders()))
  })

  it('renders order cards with status badges and per-status actions', async () => {
    const wrapper = mount(OrdersPage, { global })
    await flushPromises()

    expect(wrapper.findAll('article').length).toBe(3)
    expect(wrapper.get('[data-testid="orders-status-42"]').text()).toBe('待支付')
    expect(wrapper.get('[data-testid="orders-status-44"]').text()).toBe('待发货')
    // 纯积分待支付单 → 积分支付；纯现金待支付单 → 现金支付（跳易支付）；已支付单 → 都没有
    expect(wrapper.find('[data-testid="orders-pay-42"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="orders-pay-cash-43"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="orders-pay-44"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="orders-cancel-44"]').exists()).toBe(false)
  })

  it('requests status filtering from the server, including orders outside the previous page', async () => {
    const wrapper = mount(OrdersPage, { global })
    await flushPromises()

    orderApi.fetchOrders.mockResolvedValue(pageOf([order({ id: '99', status: 'PAID' })]))
    await wrapper.get('[data-testid="orders-filter-paid"]').trigger('click')
    await flushPromises()

    expect(wrapper.findAll('article').length).toBe(1)
    expect(wrapper.find('[data-testid="orders-card-99"]').exists()).toBe(true)
    expect(orderApi.fetchOrders).toHaveBeenLastCalledWith({ page: 1, size: 20, status: 'PAID' }, expect.anything())
  })

  it('discards an old list after a filter change and exposes retry on failure', async () => {
    let finish!: (value: ReturnType<typeof pageOf>) => void
    orderApi.fetchOrders.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
    const wrapper = mount(OrdersPage, { global })
    orderApi.fetchOrders.mockRejectedValueOnce(new Error('offline'))
    await wrapper.get('[data-testid="orders-filter-paid"]').trigger('click')
    await flushPromises()
    finish(pageOf(threeOrders()))
    await flushPromises()
    expect(wrapper.findAll('article')).toHaveLength(0)
    orderApi.fetchOrders.mockResolvedValue(pageOf([order({ id: '99', status: 'PAID' })]))
    await wrapper.get('[data-testid="orders-retry"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="orders-card-99"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('clears private orders and ignores a payment completing after logout', async () => {
    let finish!: (value: unknown) => void
    orderApi.payOrder.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
    const wrapper = mount(OrdersPage, { global })
    await flushPromises()
    await wrapper.get('[data-testid="orders-pay-42"]').trigger('click')
    useAuthSession().invalidateSession()
    finish({ order: order({ status: 'PAID' }), payment: null })
    await flushPromises()
    expect(wrapper.findAll('article')).toHaveLength(0)
    expect(feedback.success).not.toHaveBeenCalled()
    expect(orderApi.fetchOrders).toHaveBeenCalledTimes(1)
    expect(orderApi.payOrder.mock.calls[0]![2].signal.aborted).toBe(true)
    wrapper.unmount()
  })

  it('pays a pending points order and reloads', async () => {
    orderApi.payOrder.mockResolvedValue({ order: order({ status: 'PAID' }), payment: null })
    const wrapper = mount(OrdersPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="orders-pay-42"]').trigger('click')
    await flushPromises()

    expect(orderApi.payOrder).toHaveBeenCalledWith('42', 'POINTS', expect.anything())
    // 处置后重拉列表：状态以服务端为准
    expect(orderApi.fetchOrders).toHaveBeenCalledTimes(2)
    expect(feedback.success).toHaveBeenCalledOnce()
  })

  it('reloads instead of leaving a stale pending order when the server finds it already paid', async () => {
    // 买家先在易支付付过款、通知还没到，又点了余额支付：后端核实到那笔钱，当场结清并回 409
    profileState.profile.value = { balance: '100.00' }
    orderApi.payOrder.mockRejectedValue(alreadyPaid())
    const wrapper = mount(OrdersPage, { global })
    await flushPromises()
    orderApi.fetchOrders.mockResolvedValue(pageOf([
      { ...threeOrders()[1]!, status: 'PAID', paymentMethod: 'CASH', paidAt: '2026-09-20T09:30:00Z' }
    ]))

    await wrapper.get('[data-testid="orders-pay-balance-43"]').trigger('click')
    await flushPromises()

    // 后端的话照说（请勿重复付款），同时把这张单重拉成已付款
    expect(feedback.error).toHaveBeenCalledWith(expect.objectContaining({ code: 'commerce.order.already_paid' }))
    expect(orderApi.fetchOrders).toHaveBeenCalledTimes(2)
    expect(wrapper.get('[data-testid="orders-status-43"]').text()).toBe('待发货')
    expect(wrapper.find('[data-testid="orders-pay-balance-43"]').exists()).toBe(false)
  })

  it('submits the signed epay form when paying a cash order', async () => {
    orderApi.payOrder.mockResolvedValue({
      order: threeOrders()[1]!,
      payment: paymentForm()
    })
    const submitSpy = vi.mocked(submitPaymentForm)
    const wrapper = mount(OrdersPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="orders-pay-cash-43"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="payment-channel-confirm"]').trigger('click')
    await flushPromises()

    expect(orderApi.payOrder).toHaveBeenCalledWith('43', 'CASH', expect.anything())
    expect(submitSpy).toHaveBeenCalledWith(paymentForm())
    // 跳去网关前不重拉列表：页面马上要离开
    expect(orderApi.fetchOrders).toHaveBeenCalledTimes(1)
    submitSpy.mockReset()
  })

  it('pays a cash order with the balance when it covers the total', async () => {
    profileState.profile.value = { balance: '100.00' }
    orderApi.payOrder.mockResolvedValue({ order: threeOrders()[1]!, payment: null })
    const wrapper = mount(OrdersPage, { global })
    await flushPromises()

    // 余额够：余额支付是主按钮，现金跳转是次按钮
    expect(wrapper.get('[data-testid="orders-pay-balance-43"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.find('[data-testid="orders-pay-cash-43"]').exists()).toBe(true)

    await wrapper.get('[data-testid="orders-pay-balance-43"]').trigger('click')
    await flushPromises()

    expect(orderApi.payOrder).toHaveBeenCalledWith('43', 'BALANCE', expect.anything())
    expect(orderApi.fetchOrders).toHaveBeenCalledTimes(2)
  })

  it('disables balance payment with a hint when the balance is short', async () => {
    profileState.profile.value = { balance: '10.00' }
    const wrapper = mount(OrdersPage, { global })
    await flushPromises()

    // 余额不足只是客户端提示：主按钮禁用并说明，现金跳转仍在
    expect(wrapper.get('[data-testid="orders-pay-balance-43"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="orders-balance-hint-43"]').text()).toContain('10.00')
    expect(wrapper.find('[data-testid="orders-pay-cash-43"]').exists()).toBe(true)
  })

  it('runs the cancel confirmation flow', async () => {
    orderApi.cancelOrder.mockResolvedValue(order({ status: 'CANCELLED' }))
    const wrapper = mount(OrdersPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="orders-cancel-42"]').trigger('click')
    const dialog = wrapper.get('[data-testid="orders-cancel-dialog"]')
    expect(dialog.text()).toContain('EU20260920001')

    await wrapper.get('[data-testid="orders-cancel-confirm"]').trigger('click')
    await flushPromises()

    expect(orderApi.cancelOrder).toHaveBeenCalledWith('42', expect.anything())
    expect(wrapper.find('[data-testid="orders-cancel-dialog"]').exists()).toBe(false)
  })

  it('syncs a returned paymentGroupId before loading the refreshed orders list', async () => {
    setMockRoute({ path: '/account/orders', query: { paymentGroupId: '77' } })
    orderApi.syncPaymentGroup.mockResolvedValue({
      groupId: '77',
      outTradeNo: 'PG77',
      status: 'PAID',
      totalAmount: '79.80',
      paidAt: '2026-12-29T12:00:00Z',
      orderIds: ['42', '43'],
      orders: [order({ id: '42', status: 'PAID' }), order({ id: '43', status: 'PAID' })]
    })
    const wrapper = mount(OrdersPage, { global })
    await flushPromises()

    expect(orderApi.syncPaymentGroup).toHaveBeenCalledWith('77', expect.anything())
    expect(feedback.success).toHaveBeenCalledWith('合并支付已确认，2 笔订单状态已更新')
    expect(orderApi.fetchOrders).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('opens the centered order detail modal inline without leaving the list page', async () => {
    orderApi.fetchOrderDetail.mockResolvedValue({ order: order(), events: [] })
    const wrapper = mount(OrdersPage, { global })
    await flushPromises()

    expect(wrapper.findComponent(OrderDetailDialog).exists()).toBe(false)
    expect(orderApi.fetchOrderDetail).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="orders-detail-42"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.findComponent(OrderDetailDialog).exists()).toBe(true)
    expect(orderApi.fetchOrderDetail).toHaveBeenCalledWith('42', expect.anything())
    expect(wrapper.get('[data-testid="order-detail-status"]').text()).toBe('待支付')
    await wrapper.get('[data-testid="order-detail-close"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="order-detail-page"]').exists()).toBe(false)
  })

  it('opens OrderDetailDialog immediately when deep-linked via ?orderId query', async () => {
    setMockRoute({ path: '/account/orders', query: { orderId: '42' } })
    orderApi.fetchOrderDetail.mockResolvedValue({ order: order(), events: [] })
    const wrapper = mount(OrdersPage, { global })
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.findComponent(OrderDetailDialog).exists()).toBe(true)
    expect(orderApi.fetchOrderDetail).toHaveBeenCalledWith('42', expect.anything())
    expect(wrapper.get('[data-testid="order-detail-status"]').text()).toBe('待支付')
    wrapper.unmount()
  })

  it('formats order createdAt in Asia/Shanghai and preserves empty/invalid fallbacks', async () => {
    orderApi.fetchOrders.mockResolvedValue({
      content: [
        order({ id: '101', createdAt: '2026-05-01T16:05:00Z' }),
        order({ id: '102', createdAt: '' }),
        order({ id: '103', createdAt: 'not-a-timestamp' })
      ],
      number: 0,
      size: 20,
      totalElements: 3,
      totalPages: 1
    })
    const wrapper = mount(OrdersPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="orders-card-101"]').text()).toContain('2026-05-02 00:05')
    expect(wrapper.get('[data-testid="orders-card-102"]').text()).toContain('—')
    expect(wrapper.get('[data-testid="orders-card-103"]').text()).toContain('not-a-timestamp')
    wrapper.unmount()
  })
})

function mountDetail(id = '42') {
  return mount(OrderDetailDialog, { props: { open: true, orderId: id }, global })
}

describe('AccountOrderDetailPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const mock of Object.values(orderApi)) mock.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    afterSaleApi.fetchOrderAfterSales.mockReset().mockResolvedValue([])
    evaluationApi.fetchMyOrderEvaluations.mockReset().mockResolvedValue([])
    evaluationApi.submitEvaluation.mockReset()
    profileState.profile.value = null
    profileState.revalidate.mockClear()
    setMockRoute({ params: { id: '42' }, path: '/account/orders/42' })
    orderApi.fetchOrderDetail.mockResolvedValue({
      order: order(),
      events: [
        { from: null, to: 'PENDING_PAYMENT', actor: 'BUYER', actorId: '7', note: null, refundProgress: null, createdAt: '2026-09-20T08:00:00Z' },
        { from: 'PENDING_PAYMENT', to: 'CANCELLED', actor: 'SYSTEM', actorId: null, note: '超时未支付', refundProgress: null, createdAt: '2026-09-21T08:00:00Z' }
      ]
    })
  })

  it('renders the line snapshot table and the event timeline', async () => {
    const wrapper = mountDetail()
    await flushPromises()

    expect(orderApi.fetchOrderDetail).toHaveBeenCalledWith('42', expect.anything())
    expect(wrapper.get('[data-testid="order-detail-status"]').text()).toBe('待支付')
    expect(wrapper.get('[data-testid="order-line-1001"]').text()).toContain('亚克力立牌')
    const events = wrapper.findAll('[data-testid="order-event"]')
    expect(events).toHaveLength(2)
    // 订单追踪按时间倒序排列：最新节点置顶展示，历史节点按需展开
    expect(events[0]!.text()).toContain('待支付 → 已取消')
    expect(events[0]!.text()).toContain('超时未支付')
    expect(events[0]!.text()).toContain('系统')
    expect(events[1]!.text()).toContain('订单已提交')
  })

  it('pays from the detail page and reloads the detail', async () => {
    orderApi.payOrder.mockResolvedValue({ order: order({ status: 'PAID' }), payment: null })
    const wrapper = mountDetail()
    await flushPromises()

    await wrapper.get('[data-testid="order-detail-pay"]').trigger('click')
    await flushPromises()

    expect(orderApi.payOrder).toHaveBeenCalledWith('42', 'POINTS', expect.anything())
    expect(orderApi.fetchOrderDetail).toHaveBeenCalledTimes(2)
  })

  it('syncs the payment status on demand and reloads the detail', async () => {
    orderApi.syncPayment.mockResolvedValue(order({ status: 'PAID' }))
    const wrapper = mountDetail()
    await flushPromises()

    await wrapper.get('[data-testid="order-detail-sync"]').trigger('click')
    await flushPromises()

    // 现金单支付回来状态可能滞后：主动 sync 后整单重拉（状态变了会有新事件留痕）
    expect(orderApi.syncPayment).toHaveBeenCalledWith('42', expect.anything())
    expect(orderApi.fetchOrderDetail).toHaveBeenCalledTimes(2)
  })

  it('pays a cash order with the balance from the detail page', async () => {
    profileState.profile.value = { balance: '100.00' }
    orderApi.fetchOrderDetail.mockResolvedValue({
      order: order({
        totalAmount: '35.00',
        totalPoints: 0,
        lines: [line({ unitPriceAmount: '35.00', unitPricePoints: null, lineTotalAmount: '35.00', lineTotalPoints: 0 })]
      }),
      events: []
    })
    orderApi.payOrder.mockResolvedValue({ order: order({ status: 'PAID' }), payment: null })
    const wrapper = mountDetail()
    await flushPromises()

    await wrapper.get('[data-testid="order-detail-pay-balance"]').trigger('click')
    await flushPromises()

    expect(orderApi.payOrder).toHaveBeenCalledWith('42', 'BALANCE', expect.anything())
    expect(orderApi.fetchOrderDetail).toHaveBeenCalledTimes(2)
  })

  it('reloads instead of leaving a stale pending screen when the server finds the order already paid', async () => {
    const cashOrder = order({
      totalAmount: '35.00',
      totalPoints: 0,
      lines: [line({ unitPriceAmount: '35.00', unitPricePoints: null, lineTotalAmount: '35.00', lineTotalPoints: 0 })]
    })
    profileState.profile.value = { balance: '100.00' }
    orderApi.fetchOrderDetail.mockResolvedValue({ order: cashOrder, events: [] })
    orderApi.payOrder.mockRejectedValue(alreadyPaid())
    const wrapper = mountDetail()
    await flushPromises()
    orderApi.fetchOrderDetail.mockResolvedValue({
      order: { ...cashOrder, status: 'PAID', paymentMethod: 'CASH', paidAt: '2026-09-20T09:30:00Z' }, events: []
    })

    await wrapper.get('[data-testid="order-detail-pay-balance"]').trigger('click')
    await flushPromises()

    // 后端的话照说（请勿重复付款），页面随即显示已付款，而不是停在待支付等买家再付一次
    expect(feedback.error).toHaveBeenCalledWith(expect.objectContaining({ code: 'commerce.order.already_paid' }))
    expect(orderApi.fetchOrderDetail).toHaveBeenCalledTimes(2)
    expect(wrapper.get('[data-testid="order-detail-status"]').text()).toBe('待发货')
    expect(wrapper.get('[data-testid="order-detail-payment-method"]').text()).toBe('在线支付')
  })

  it('names the payment method next to the paid time, and only once the order is paid', async () => {
    orderApi.fetchOrderDetail.mockResolvedValue({
      order: order({ status: 'PAID', paymentMethod: 'BALANCE', paidAt: '2026-09-20T09:00:00Z' }), events: []
    })
    const wrapper = mountDetail()
    await flushPromises()
    expect(wrapper.get('[data-testid="order-detail-payment-method"]').text()).toBe('余额')

    orderApi.fetchOrderDetail.mockResolvedValue({ order: order(), events: [] })
    const pending = mountDetail()
    await flushPromises()
    expect(pending.find('[data-testid="order-detail-payment-method"]').exists()).toBe(false)
  })

  it('shows the shop, total, dates and progress without exposing gateway notes by default', async () => {
    orderApi.fetchOrderDetail.mockResolvedValue({
      order: order({ status: 'PAID', paidAt: '2026-09-20T09:00:00Z', totalAmount: '0.1', totalPoints: 0,
        lines: [line({ unitPriceAmount: '0.1', unitPricePoints: null, lineTotalAmount: '0.1', lineTotalPoints: 0, quantity: 1 })] }),
      events: [{ from: 'PENDING_PAYMENT', to: 'PAID', actor: 'SYSTEM', actorId: null, note: '渠道 EPAY 流水号 1234', refundProgress: null, createdAt: '2026-09-20T09:00:00Z' }]
    })
    const wrapper = mountDetail()
    await flushPromises()
    expect(wrapper.text()).toContain('夜流的小铺')
    expect(wrapper.get('[data-testid="order-detail-total"]').text()).toBe('¥0.10')
    expect(wrapper.get('[data-testid="order-detail-created-at"]').attributes('datetime')).toBe('2026-09-20T08:00:00Z')
    // 每张订单都要发货：进度条四段都在
    expect(wrapper.findAll('[data-testid="order-detail-progress"] li')).toHaveLength(4)
    expect(wrapper.get('[data-testid="order-detail-progress"] [aria-current="step"]').text()).toContain('付款已确认')
    expect(wrapper.text()).not.toContain('渠道 EPAY 流水号 1234')
    expect(wrapper.find('[data-testid="order-detail-pay-cash"]').exists()).toBe(false)
  })

  it('does not add a zero cash price to a points-only order', async () => {
    const wrapper = mountDetail()
    await flushPromises()
    expect(wrapper.get('[data-testid="order-detail-total"]').text()).toBe('600')
    expect(wrapper.find('[data-testid="order-detail-total"] [data-price-currency="points"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="order-line-1001"]').text()).not.toContain('¥')
  })

  it('renders alternative prices as alternatives and offers both supported payment methods', async () => {
    orderApi.fetchOrderDetail.mockResolvedValue({ order: order({ totalAmount: '20',
      lines: [line({ unitPriceAmount: '10', lineTotalAmount: '20' })] }), events: [] })
    const wrapper = mountDetail()
    await flushPromises()
    expect(wrapper.get('[data-testid="order-detail-total"]').text()).toBe('¥20.00 或 600')
    expect(wrapper.find('[data-testid="order-detail-total"] [data-price-currency="money"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="order-detail-total"] [data-price-currency="points"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="order-detail-pay"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="order-detail-pay-cash"]').exists()).toBe(true)
  })

  it('spells out how the total adds up: goods, the spend-and-save discount and shipping', async () => {
    orderApi.fetchOrderDetail.mockResolvedValue({ order: order({
      status: 'PAID', paymentMethod: 'BALANCE', paidAt: '2026-09-20T09:00:00Z',
      totalAmount: '102.00', shippingAmount: '8.00', discountAmount: '10.00',
      lines: [line({ unitPriceAmount: '52.00', unitPricePoints: null, lineTotalAmount: '104.00', lineTotalPoints: 0, quantity: 2 })]
    }), events: [] })
    const wrapper = mountDetail()
    await flushPromises()

    const summary = wrapper.get('[data-testid="order-amount-summary"]')
    expect(summary.text()).toContain('¥104.00')
    expect(wrapper.get('[data-testid="order-amount-discount"]').text()).toBe('−¥10.00')
    expect(wrapper.get('[data-testid="order-amount-shipping"]').text()).toBe('¥8.00')
    expect(wrapper.get('[data-testid="order-detail-total"]').text()).toBe('¥102.00')
  })

  it('shows the total once without repeating an identical items subtotal on a single-item free-shipping order', async () => {
    orderApi.fetchOrderDetail.mockResolvedValue({ order: order({
      status: 'PAID', paymentMethod: 'POINTS', paidAt: '2026-09-20T09:00:00Z',
      totalPoints: 100,
      lines: [line({ unitPricePoints: 100, lineTotalPoints: 100, quantity: 1 })]
    }), events: [] })
    const wrapper = mountDetail()
    await flushPromises()

    expect(wrapper.find('[data-testid="order-amount-summary"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="order-line-1001"] [data-price-amount]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="order-detail-total"]').text()).toBe('100')
    expect(wrapper.text()).toContain('包邮')
    expect(wrapper.text()).toContain('实付款')
  })

  it('links the tracking number to the parcel query page', async () => {
    orderApi.fetchOrderDetail.mockResolvedValue({ order: order({ status: 'SHIPPED', paidAt: '2026-09-20T09:00:00Z',
      shipment: {
        receiverName: '阿绫', receiverPhone: '13800000000', province: '浙江省', city: '杭州市', district: '西湖区',
        detail: '文三路 100 号', postalCode: null, carrier: '顺丰速运', trackingNo: 'SF1234567890',
        shippedAt: '2026-09-21T09:00:00Z', merchantNote: null, confirmedAt: null
      } }), events: [] })
    const wrapper = mountDetail()
    await flushPromises()

    const link = wrapper.get('[data-testid="order-detail-tracking"] [data-testid="tracking-link"]')
    expect(link.attributes('href')).toBe('https://www.kuaidi100.com/chaxun?nu=SF1234567890')
    expect(link.attributes('target')).toBe('_blank')
    expect(link.attributes('rel')).toBe('noopener noreferrer')
    expect(wrapper.get('[data-testid="order-detail-tracking"]').text()).toContain('顺丰速运 SF1234567890')
  })

  it('shows a retryable load failure instead of an endless skeleton', async () => {
    orderApi.fetchOrderDetail.mockRejectedValueOnce(new Error('network down'))
    const wrapper = mountDetail()
    await flushPromises()
    expect(wrapper.find('[data-testid="order-detail-error"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="order-detail-skeleton"]').exists()).toBe(false)
    await wrapper.get('[data-testid="order-detail-retry"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="order-detail-error"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="order-detail-total"]').exists()).toBe(true)
  })
})

describe('AccountOrderDetailPage · reviews', () => {
  function fulfilled(lines: OrderLine[] = [line(), line({ id: '1002', productId: null, productTitle: '已下架的徽章' })]) {
    return order({ status: 'FULFILLED', paidAt: '2026-09-20T09:00:00Z', lines })
  }

  function myEvaluation(overrides: Record<string, unknown> = {}) {
    return {
      id: '5', orderLineId: '1001', score: 4, content: '做工不错', imageUrls: [], anonymous: false, systemDefault: false,
      createdAt: '2026-09-21T08:00:00Z', reply: null, hidden: false, hiddenReason: null,
      ...overrides
    }
  }

  beforeEach(() => {
    resetNuxtImportMocks()
    for (const mock of Object.values(orderApi)) mock.mockReset()
    afterSaleApi.fetchOrderAfterSales.mockReset().mockResolvedValue([])
    evaluationApi.fetchMyOrderEvaluations.mockReset().mockResolvedValue([])
    evaluationApi.submitEvaluation.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    setMockRoute({ params: { id: '42' }, path: '/account/orders/42' })
    orderApi.fetchOrderDetail.mockResolvedValue({ order: fulfilled(), events: [] })
  })

  it('offers a review button on each line of a fulfilled order whose product still exists', async () => {
    const wrapper = mountDetail()
    await flushPromises()

    expect(evaluationApi.fetchMyOrderEvaluations).toHaveBeenCalledWith('42', expect.anything())
    expect(wrapper.find('[data-testid="order-line-evaluate-1001"]').exists()).toBe(true)
    // 商品已被删除的行评不了：评价要挂在商品上
    expect(wrapper.find('[data-testid="order-line-evaluate-1002"]').exists()).toBe(false)
  })

  it('shows my review with its hidden notice and the seller reply instead of the button', async () => {
    evaluationApi.fetchMyOrderEvaluations.mockResolvedValue([myEvaluation({
      hidden: true, hiddenReason: '含广告', reply: { content: '感谢支持', repliedAt: '2026-09-22T08:00:00Z' }
    })])
    const wrapper = mountDetail()
    await flushPromises()

    const cell = wrapper.get('[data-testid="order-line-evaluation-1001"]')
    expect(cell.text()).toContain('已评价')
    expect(cell.text()).toContain('做工不错')
    expect(cell.text()).toContain('商家回复：感谢支持')
    expect(wrapper.get('[data-testid="order-line-evaluation-hidden-1001"]').text()).toContain('理由：含广告')
    expect(wrapper.find('[data-testid="order-line-evaluate-1001"]').exists()).toBe(false)
  })

  it('does not ask about reviews before the order is fulfilled', async () => {
    orderApi.fetchOrderDetail.mockResolvedValue({ order: order({ status: 'SHIPPED' }), events: [] })
    const wrapper = mountDetail()
    await flushPromises()

    expect(evaluationApi.fetchMyOrderEvaluations).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="order-line-evaluate-1001"]').exists()).toBe(false)
  })

  it('draws no review cells until my reviews are known, so the button never flashes', async () => {
    evaluationApi.fetchMyOrderEvaluations.mockReturnValue(new Promise(() => {}))
    const wrapper = mountDetail()
    await flushPromises()

    expect(wrapper.find('[data-testid="order-line-evaluate-1001"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="order-line-evaluation-1001"]').exists()).toBe(false)
  })

  it('turns the line into a reviewed one after submitting from the dialog', async () => {
    evaluationApi.submitEvaluation.mockResolvedValue(myEvaluation({ score: 5, content: null }))
    const wrapper = mountDetail()
    await flushPromises()

    expect(wrapper.findComponent(OrderLineEvaluationDialog).exists()).toBe(false)
    await wrapper.get('[data-testid="order-line-evaluate-1001"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(wrapper.findComponent(OrderLineEvaluationDialog).exists()).toBe(true)
    expect(wrapper.find('[data-testid="order-evaluation-dialog"]').exists()).toBe(true)
    await wrapper.get('[data-testid="evaluation-star-5"]').trigger('click')
    await wrapper.get('[data-testid="order-evaluation-submit"]').trigger('click')
    await flushPromises()

    expect(evaluationApi.submitEvaluation).toHaveBeenCalledWith('42', '1001', expect.objectContaining({ score: 5 }), expect.anything())
    expect(wrapper.find('[data-testid="order-evaluation-dialog"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="order-line-evaluation-1001"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="order-line-evaluate-1001"]').exists()).toBe(false)
  })

  it('defers mounting OrderLineEvaluationDialog until first open and preserves draft text across close/reopen', async () => {
    const wrapper = mountDetail()
    await flushPromises()

    expect(wrapper.findComponent(OrderLineEvaluationDialog).exists()).toBe(false)
    await wrapper.get('[data-testid="order-line-evaluate-1001"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()

    await wrapper.get('[data-testid="evaluation-star-4"]').trigger('click')
    const textarea = wrapper.get('[data-testid="order-evaluation-content"]')
    ;(textarea.element as HTMLTextAreaElement).value = '包装完好，做工细腻'
    await textarea.trigger('input')

    await wrapper.get('[data-testid="order-detail-subview-back"]').trigger('click')
    expect(wrapper.find('[data-testid="order-evaluation-dialog"]').exists()).toBe(false)
    expect(wrapper.findComponent(OrderLineEvaluationDialog).exists()).toBe(true)

    await wrapper.get('[data-testid="order-line-evaluate-1001"]').trigger('click')
    expect((wrapper.get('[data-testid="order-evaluation-content"]').element as HTMLTextAreaElement).value).toBe('包装完好，做工细腻')
    wrapper.unmount()
  })
})

describe('AccountOrderDetailPage · after-sales', () => {
  const PAID_AT = '2026-09-20T09:00:00Z'

  function shipment(overrides: Partial<NonNullable<Order['shipment']>> = {}): NonNullable<Order['shipment']> {
    return {
      receiverName: '阿绫', receiverPhone: '13800000000', province: '浙江省', city: '杭州市', district: '西湖区',
      detail: '文三路 100 号', postalCode: null, carrier: null, trackingNo: null, shippedAt: null, merchantNote: null,
      confirmedAt: null, ...overrides
    }
  }

  function paid(overrides: Partial<Order> = {}): Order {
    return order({ status: 'PAID', paymentMethod: 'POINTS', paidAt: PAID_AT, shipment: shipment(), ...overrides })
  }

  async function typeInto(wrapper: ReturnType<typeof mount>, testid: string, value: string) {
    const field = wrapper.get(`[data-testid="${testid}"]`)
    ;(field.element as HTMLInputElement).value = value
    await field.trigger('input')
  }

  async function mountWith(target: Order, afterSales: AfterSale[] = []) {
    orderApi.fetchOrderDetail.mockResolvedValue({ order: target, events: [] })
    afterSaleApi.fetchOrderAfterSales.mockResolvedValue(afterSales)
    const wrapper = mountDetail()
    await flushPromises()
    return wrapper
  }

  beforeEach(() => {
    resetNuxtImportMocks()
    for (const mock of Object.values(orderApi)) mock.mockReset()
    afterSaleApi.fetchOrderAfterSales.mockReset().mockResolvedValue([])
    afterSaleApi.requestAfterSale.mockReset()
    evaluationApi.fetchMyOrderEvaluations.mockReset().mockResolvedValue([])
    for (const spy of Object.values(feedback)) spy.mockClear()
    setMockRoute({ params: { id: '42' }, path: '/account/orders/42' })
  })

  it('asks nothing about after-sales for an order that was never paid', async () => {
    const wrapper = await mountWith(order())

    expect(afterSaleApi.fetchOrderAfterSales).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="order-detail-after-sale"]').exists()).toBe(false)
  })

  it('offers only a refund on an unshipped order, explains where the money goes, and opens the new request', async () => {
    afterSaleApi.requestAfterSale.mockResolvedValue(afterSale())
    const wrapper = await mountWith(paid())

    expect(afterSaleApi.fetchOrderAfterSales).toHaveBeenCalledWith('42', expect.anything())
    expect(wrapper.findComponent(AfterSaleRequestDialog).exists()).toBe(false)
    await wrapper.get('[data-testid="order-detail-request-after-sale"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(wrapper.findComponent(AfterSaleRequestDialog).exists()).toBe(true)

    // 同一弹窗原地切换为售后填写视图，不额外叠加第二层 dialog
    expect(wrapper.findAll('[role="dialog"]')).toHaveLength(1)
    expect(wrapper.find('[data-testid="order-detail-page"] [data-testid="after-sale-request-dialog"]').exists()).toBe(true)
    const dialog = wrapper.get('[data-testid="after-sale-request-dialog"]')
    // 没发货只能仅退款：不画一个点不了的「退货退款」，唯一的一种直接选上
    expect(dialog.find('[data-testid="after-sale-request-type-refund_only"]').exists()).toBe(true)
    expect(dialog.find('[data-testid="after-sale-request-type-return_and_refund"]').exists()).toBe(false)
    expect(dialog.get('[data-testid="after-sale-request-refund"]').text()).toContain('退回 600 积分到你的积分账户')
    expect(dialog.get('[data-testid="after-sale-request-remaining"]').text()).toContain('还能申请 3 次')
    // 原因必填
    expect(wrapper.get('[data-testid="after-sale-request-submit"]').attributes('disabled')).toBeDefined()

    await typeInto(wrapper, 'after-sale-request-reason', '  拍错了  ')
    expect(wrapper.get('[data-testid="after-sale-request-reason-count"]').text()).toBe('3/500')
    // 点顶栏返回回到订单详情，再点申请售后草稿仍在
    await wrapper.get('[data-testid="order-detail-subview-back"]').trigger('click')
    expect(wrapper.find('[data-testid="after-sale-request-dialog"]').exists()).toBe(false)
    await wrapper.get('[data-testid="order-detail-request-after-sale"]').trigger('click')
    expect(wrapper.get('[data-testid="after-sale-request-reason-count"]').text()).toBe('3/500')
    await wrapper.get('[data-testid="after-sale-request-submit"]').trigger('click')
    await flushPromises()

    expect(afterSaleApi.requestAfterSale).toHaveBeenCalledWith(
      { orderId: '42', type: 'REFUND_ONLY', reason: '拍错了' }, expect.anything())
    expect(navigateTo).toHaveBeenCalledWith('/account/after-sales/77')
  })

  it('lets a shipped order choose either kind, without picking one for the buyer', async () => {
    const wrapper = await mountWith(paid({ status: 'SHIPPED', paymentMethod: 'BALANCE', totalAmount: '79.8',
      shipment: shipment({ carrier: '顺丰', trackingNo: 'SF1', shippedAt: '2026-09-21T09:00:00Z' }) }))

    await wrapper.get('[data-testid="order-detail-request-after-sale"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(wrapper.find('[data-testid="after-sale-request-type-refund_only"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="after-sale-request-type-return_and_refund"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="after-sale-request-refund"]').text()).toContain('退回 ¥79.80 到你的余额')

    await typeInto(wrapper, 'after-sale-request-reason', '尺寸不合适')
    // 要不要寄回由买家自己选：没选类型前不能提交
    expect(wrapper.get('[data-testid="after-sale-request-submit"]').attributes('disabled')).toBeDefined()
    await wrapper.get('[data-testid="after-sale-request-type-return_and_refund"] md-radio').trigger('change')
    expect(wrapper.get('[data-testid="after-sale-request-submit"]').attributes('disabled')).toBeUndefined()
  })

  it('shows the open request in a card instead of offering another', async () => {
    const wrapper = await mountWith(paid(), [afterSale()])

    const card = wrapper.get('[data-testid="order-detail-after-sale-card"]')
    expect(card.attributes('href')).toBe('/account/after-sales/77')
    expect(card.text()).toContain('仅退款')
    expect(card.text()).toContain('600 积分')
    expect(wrapper.get('[data-testid="order-detail-after-sale-status"]').text()).toBe('等待店主处理')
    expect(wrapper.find('[data-testid="order-detail-request-after-sale"]').exists()).toBe(false)
  })

  it('offers a fresh request after a withdrawn one, but none after three', async () => {
    const withdrawn = await mountWith(paid(), [afterSale({ status: 'WITHDRAWN', closedAt: '2026-09-20T10:00:00Z' })])
    expect(withdrawn.find('[data-testid="order-detail-request-after-sale"]').exists()).toBe(true)
    expect(withdrawn.get('[data-testid="order-detail-after-sale-status"]').text()).toBe('已撤回')

    const exhausted = await mountWith(paid(), [
      afterSale({ id: '79', status: 'CLOSED' }),
      afterSale({ id: '78', status: 'WITHDRAWN' }),
      afterSale({ id: '77', status: 'WITHDRAWN' })
    ])
    expect(exhausted.find('[data-testid="order-detail-request-after-sale"]').exists()).toBe(false)
    expect(exhausted.get('[data-testid="order-detail-after-sale-limit"]').text()).toContain('已经申请过 3 次售后')
    // 卡片摆最近一次
    expect(exhausted.get('[data-testid="order-detail-after-sale-card"]').attributes('href')).toBe('/account/after-sales/79')
  })

  it('offers nothing once the window after receipt has passed', async () => {
    const late = await mountWith(paid({ status: 'FULFILLED', shipment: shipment({ confirmedAt: '2020-01-01T00:00:00Z' }) }))
    expect(late.find('[data-testid="order-detail-request-after-sale"]').exists()).toBe(false)
    expect(late.find('[data-testid="order-detail-after-sale"]').exists()).toBe(false)

    const recent = await mountWith(paid({ status: 'FULFILLED', shipment: shipment({ confirmedAt: new Date().toISOString() }) }))
    expect(recent.find('[data-testid="order-detail-request-after-sale"]').exists()).toBe(true)
  })

  it('reloads the order when the server says it already has an open request', async () => {
    afterSaleApi.requestAfterSale.mockRejectedValue(new ApiError(409, '这张订单已有进行中的售后', 'commerce.after_sale.already_open', apiProblem(409, 'commerce.after_sale.already_open', '这张订单已有进行中的售后')))
    const wrapper = await mountWith(paid())

    await wrapper.get('[data-testid="order-detail-request-after-sale"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    await typeInto(wrapper, 'after-sale-request-reason', '拍错了')
    afterSaleApi.fetchOrderAfterSales.mockResolvedValue([afterSale()])
    await wrapper.get('[data-testid="after-sale-request-submit"]').trigger('click')
    await flushPromises()

    expect(orderApi.fetchOrderDetail).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-testid="after-sale-request-dialog"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="order-detail-request-after-sale"]').exists()).toBe(false)
    expect(navigateTo).not.toHaveBeenCalledWith(expect.stringContaining('/account/after-sales/'))
  })

  it('names a refunded order and ends its progress at the refund', async () => {
    const unshipped = await mountWith(paid({ status: 'REFUNDED' }), [afterSale({ status: 'REFUNDED' })])
    expect(unshipped.get('[data-testid="order-detail-status"]').text()).toBe('已退款')
    expect(unshipped.text()).toContain('售后退款已原路退回')
    const steps = unshipped.findAll('[data-testid="order-detail-progress"] li')
    // 没发货就退了款：不画一个没走过的「已发货」
    expect(steps.map(step => step.text())).toEqual(['订单已提交', '付款已确认', '退款完成'])
    expect(unshipped.get('[data-testid="order-detail-progress"] [aria-current="step"]').text()).toContain('退款完成')

    const shipped = await mountWith(paid({ status: 'REFUNDED', shipment: shipment({ shippedAt: '2026-09-21T09:00:00Z' }) }))
    expect(shipped.findAll('[data-testid="order-detail-progress"] li').map(step => step.text()))
      .toEqual(['订单已提交', '付款已确认', '商家已发货', '退款完成'])
  })

  it('navigates to shop chat with verified order context when clicking Contact Shop', async () => {
    const wrapper = await mountWith(paid({ id: '42', merchantId: '41' }))
    const button = wrapper.get('[data-testid="order-detail-contact-shop"]')
    expect(button.text()).toContain('联系店铺')

    await button.trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)
    expect(navigateTo).toHaveBeenCalledWith('/messages?shop=41&order=42')
  })
})
