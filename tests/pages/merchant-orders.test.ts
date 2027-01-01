import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { apiProblem } from '../fixtures/api-problem'
/**
 * 商户平台的订单页（列表 + 详情）。
 *
 * 钉住：状态筛选走服务端、发货按钮只在「已付款、还没发」时出现；被平台暂停的店照样能发货（已付款的单要发），
 * 关闭的店不给；买家申请了退款还没处理完时详情页禁用发货并给售后链接，撞上后端的 409 after_sale_pending 时
 * 提示并重拉；发货对话框两项必填、发货后待办角标会跟着刷新、以及详情写明买家用什么付的款。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import MerchantOrdersPage from '../../app/pages/merchant/orders/index.vue'
import MerchantOrderDetailPanel from '../../app/components/merchant/MerchantOrderDetailPanel.vue'
import { useMerchantWorkspace } from '../../app/composables/commerce/useMerchantWorkspace'
import { ApiError } from '../../app/services/http'
import type { AfterSale } from '../../app/features/commerce/model/afterSale'
import type { Order } from '../../app/features/commerce/model/order'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'

const merchantOrderApi = vi.hoisted(() => ({
  fetchMerchantOrders: vi.fn(),
  fetchMerchantOrderDetail: vi.fn(),
  fetchMerchantOrderSummary: vi.fn(),
  shipMerchantOrder: vi.fn()
}))
// 只替换发请求的函数；isAfterSalePendingError 这类判定用真的，页面认错误的口径才算被测到
vi.mock('../../app/features/commerce/api/merchantOrder', async importOriginal => ({
  ...(await importOriginal<typeof import('../../app/features/commerce/api/merchantOrder')>()),
  ...merchantOrderApi
}))

const afterSaleApi = vi.hoisted(() => ({ fetchMerchantOrderAfterSales: vi.fn() }))
vi.mock('../../app/features/commerce/api/merchantAfterSale', async importOriginal => ({
  ...(await importOriginal<typeof import('../../app/features/commerce/api/merchantAfterSale')>()),
  ...afterSaleApi
}))

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

// ModalDialog 内容是 Teleport 出去的；打桩后才能在 wrapper 里查到
const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    Teleport: true
  }
}

/** 买家申请了退款、店主还没处理完时后端拒发的回应。 */
function afterSalePending(): ApiError {
  return new ApiError(409, '买家申请了退款，请先处理售后再发货', 'commerce.order.after_sale_pending', apiProblem(409, 'commerce.order.after_sale_pending', '买家申请了退款，请先处理售后再发货'))
}

function afterSale(overrides: Partial<AfterSale> = {}): AfterSale {
  return {
    id: '5', orderId: '42', orderNo: 'EU20260922001', buyerUserId: '21', merchantId: '11', merchantName: '夜流的小铺',
    type: 'REFUND_ONLY', status: 'REQUESTED', reason: '拍错了', resolutionNote: null,
    dueAt: '2026-09-24T08:05:00Z', returnReceiverName: null, returnReceiverPhone: null, returnReceiverAddress: null,
    returnCarrier: null, returnTrackingNo: null, returnShippedAt: null, paymentMethod: 'BALANCE',
    refundAmount: '39.9', refundPoints: 0, createdAt: '2026-09-22T08:05:00Z', closedAt: null,
    ...overrides
  }
}

function order(overrides: Partial<Order> = {}): Order {
  return {
    id: '42',
    orderNo: 'EU20260922001',
    buyerUserId: '7',
    merchantId: '11',
    merchantName: '夜流的小铺', merchantAvatarUrl: null,
    status: 'PAID',
    paymentMethod: 'BALANCE',
    totalAmount: '39.90',
    totalPoints: 0,
    shippingAmount: '0',
    shippingPoints: 0,
    discountAmount: '0',
    paidAt: '2026-09-22T08:05:00Z',
    cancelledAt: null,
    cancelReason: null,
    createdAt: '2026-09-22T08:00:00Z',
    lines: [{
      id: '1001',
      productId: '31',
      skuId: '21',
      productTitle: '亚克力立牌',
      skuName: '标准款',
      imageUrl: 'https://cdn.example.com/stand-thumb.png',
      unitPriceAmount: '39.90',
      unitPricePoints: null,
      quantity: 1,
      lineTotalAmount: '39.90',
      lineTotalPoints: 0
    }],
    shipment: {
      receiverName: '阿绫',
      receiverPhone: '13800000000',
      province: '浙江省',
      city: '杭州市',
      district: '西湖区',
      detail: '文三路 100 号',
      postalCode: '310012',
      carrier: null,
      trackingNo: null,
      shippedAt: null,
      merchantNote: null,
      confirmedAt: null
    },
    ...overrides
  }
}

/** 被平台暂停的店：不能经营，但仍能履约。工作台由守卫在进页前取好，页面只读这份共享状态，这里直接摆好。 */
function suspendShop() {
  useMerchantWorkspace().workspace.value = {
    merchantId: '11', displayName: '夜流的小铺', summary: null, logoUrl: null, avatarUrl: null,
    status: 'SUSPENDED', tierCode: 'STANDARD', active: false, canFulfilOrders: true
  }
}

/** 已关闭的店：全部只读。 */
function closeShop() {
  useMerchantWorkspace().workspace.value = {
    merchantId: '11', displayName: '夜流的小铺', summary: null, logoUrl: null, avatarUrl: null,
    status: 'CLOSED', tierCode: 'STANDARD', active: false, canFulfilOrders: false
  }
}

/** 驱动 Material Web 文本框：与站内其它表单测试同一手法（见 admin-commerce-categories）。 */
function setFieldValue(wrapper: ReturnType<typeof mount>, testId: string, value: string) {
  const field = wrapper.get(`[data-testid="${testId}"]`)
  ;(field.element as HTMLElement & { value: string }).value = value
  return field.trigger('input')
}

function page(orders: Order[], buyerName: string | null = '阿绫') {
  return {
    content: orders.map(item => ({ order: item, buyerName })),
    totalElements: orders.length,
    totalPages: 1,
    number: 0,
    size: 20
  }
}

const emptySummary = { PENDING_PAYMENT: 0, PAID: 1, SHIPPED: 0, FULFILLED: 0, CANCELLED: 0, REFUNDED: 0 }

describe('MerchantOrdersPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    // 商户身份存在共享的 useState 里，不清会让上一个用例的停用状态渗进下一个用例
    useMerchantWorkspace().reset()
    for (const mock of Object.values(merchantOrderApi)) mock.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    afterSaleApi.fetchMerchantOrderAfterSales.mockReset().mockResolvedValue([])
    merchantOrderApi.fetchMerchantOrderSummary.mockResolvedValue(emptySummary)
    setMockRoute({ path: '/merchant/orders', query: {} })
  })

  it('labels refunded orders and can filter them', async () => {
    merchantOrderApi.fetchMerchantOrders.mockResolvedValue(page([order({ status: 'REFUNDED' })]))
    const wrapper = mount(MerchantOrdersPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="merchant-order-42"]').text()).toContain('已退款')
    expect(wrapper.get('[data-testid="order-line-thumbnail-img"]').attributes('src')).toBe('https://cdn.example.com/stand-thumb.png')
    await wrapper.get('[data-testid="merchant-orders-filter-refunded"]').trigger('click')
    await flushPromises()
    expect(merchantOrderApi.fetchMerchantOrders).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'REFUNDED' }), expect.anything())
  })

  it('renders orders with buyer and receiver details', async () => {
    merchantOrderApi.fetchMerchantOrders.mockResolvedValue(page([order()]))

    const wrapper = mount(MerchantOrdersPage, { global })
    await flushPromises()

    const card = wrapper.get('[data-testid="merchant-order-42"]')
    expect(card.text()).toContain('EU20260922001')
    expect(card.text()).toContain('阿绫')
    // 商户要靠收货信息发货，所以列表里就得看得到
    expect(card.text()).toContain('浙江省杭州市西湖区文三路 100 号')
  })

  it('falls back to a placeholder when the buyer account is gone', async () => {
    // 一个买家消失不该让整页订单显示成空白
    merchantOrderApi.fetchMerchantOrders.mockResolvedValue(page([order()], null))

    const wrapper = mount(MerchantOrdersPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="merchant-order-42"]').text()).toContain('账号已注销')
  })

  it('filters on the server rather than on the loaded page', async () => {
    merchantOrderApi.fetchMerchantOrders.mockResolvedValue(page([order()]))
    const wrapper = mount(MerchantOrdersPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="merchant-orders-filter-shipped"]').trigger('click')
    await flushPromises()

    // 店主要处理的往往是第 3 页之后的积压单，客户端过滤根本取不出来
    expect(merchantOrderApi.fetchMerchantOrders).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'SHIPPED', page: 1 }), expect.anything())
  })

  it('lands on the filter the dashboard sent it to', async () => {
    setMockRoute({ path: '/merchant/orders', query: { status: 'PAID' } })
    merchantOrderApi.fetchMerchantOrders.mockResolvedValue(page([order()]))

    mount(MerchantOrdersPage, { global })
    await flushPromises()

    expect(merchantOrderApi.fetchMerchantOrders).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'PAID' }), expect.anything())
  })

  it('offers shipping only for paid orders that have not shipped yet', async () => {
    merchantOrderApi.fetchMerchantOrders.mockResolvedValue(page([
      order(),
      order({ id: '43', orderNo: 'EU2', status: 'PENDING_PAYMENT', paymentMethod: null, paidAt: null }),
      order({ id: '44', orderNo: 'EU3', status: 'SHIPPED' })
    ]))

    const wrapper = mount(MerchantOrdersPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="merchant-order-ship-42"]').exists()).toBe(true)
    // 还没付款
    expect(wrapper.find('[data-testid="merchant-order-ship-43"]').exists()).toBe(false)
    // 已经发过了
    expect(wrapper.find('[data-testid="merchant-order-ship-44"]').exists()).toBe(false)
  })

  it('keeps shipping for a suspended shop and tells the owner paid orders still have to go out', async () => {
    suspendShop()
    merchantOrderApi.fetchMerchantOrders.mockResolvedValue(page([order()]))

    const wrapper = mount(MerchantOrdersPage, { global })
    await flushPromises()

    // 暂停只是不能经营：买家已经付了款的单照样要发出去
    expect(wrapper.find('[data-testid="merchant-order-ship-42"]').exists()).toBe(true)
    const notice = wrapper.get('[data-testid="merchant-suspended-notice"]')
    expect(notice.attributes('data-restriction')).toBe('suspended')
    expect(notice.text()).toContain('仍要按时发货')
  })

  it('offers no shipping to a closed shop and says why', async () => {
    closeShop()
    merchantOrderApi.fetchMerchantOrders.mockResolvedValue(page([order()]))

    const wrapper = mount(MerchantOrdersPage, { global })
    await flushPromises()

    // 关闭的店只读：订单照看，发货后端会拒绝，按钮也就不给
    expect(wrapper.find('[data-testid="merchant-order-42"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="merchant-order-ship-42"]').exists()).toBe(false)
    const notice = wrapper.get('[data-testid="merchant-suspended-notice"]')
    expect(notice.attributes('data-restriction')).toBe('closed')
    expect(notice.text()).toContain('自动处理')
  })

  it('explains and reloads when the buyer has asked for a refund the list did not know about', async () => {
    merchantOrderApi.fetchMerchantOrders.mockResolvedValue(page([order()]))
    merchantOrderApi.shipMerchantOrder.mockRejectedValue(afterSalePending())

    const wrapper = mount(MerchantOrdersPage, { global })
    await flushPromises()
    await wrapper.get('[data-testid="merchant-order-ship-42"]').trigger('click')
    await setFieldValue(wrapper, 'merchant-ship-carrier', '顺丰速运')
    await setFieldValue(wrapper, 'merchant-ship-tracking-no', 'SF1')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(feedback.warning).toHaveBeenCalledWith('买家申请了退款，这张订单暂时不能发货，请先处理售后。')
    expect(wrapper.find('[data-testid="merchant-ship-dialog"]').exists()).toBe(false)
    expect(merchantOrderApi.fetchMerchantOrders).toHaveBeenCalledTimes(2)
  })

  it('requires both carrier and tracking number before shipping', async () => {
    merchantOrderApi.fetchMerchantOrders.mockResolvedValue(page([order()]))
    merchantOrderApi.shipMerchantOrder.mockResolvedValue(order({ status: 'SHIPPED' }))

    const wrapper = mount(MerchantOrdersPage, { global })
    await flushPromises()
    await wrapper.get('[data-testid="merchant-order-ship-42"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-testid="merchant-ship-confirm"]').attributes('disabled')).toBeDefined()

    // 只填承运商还不够：只给单号（或只给承运商），买家拿着号也不知道去哪查
    await setFieldValue(wrapper, 'merchant-ship-carrier', '顺丰速运')
    expect(wrapper.get('[data-testid="merchant-ship-confirm"]').attributes('disabled')).toBeDefined()

    await setFieldValue(wrapper, 'merchant-ship-tracking-no', 'SF1234567890')
    expect(wrapper.get('[data-testid="merchant-ship-confirm"]').attributes('disabled')).toBeUndefined()
  })

  it('refreshes the to-do badge after shipping', async () => {
    merchantOrderApi.fetchMerchantOrders.mockResolvedValue(page([order()]))
    merchantOrderApi.shipMerchantOrder.mockResolvedValue(order({ status: 'SHIPPED' }))

    const wrapper = mount(MerchantOrdersPage, { global })
    await flushPromises()
    await wrapper.get('[data-testid="merchant-order-ship-42"]').trigger('click')
    await setFieldValue(wrapper, 'merchant-ship-carrier', '顺丰速运')
    await setFieldValue(wrapper, 'merchant-ship-tracking-no', 'SF1')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(merchantOrderApi.shipMerchantOrder).toHaveBeenCalledWith(
      '42', { carrier: '顺丰速运', trackingNo: 'SF1', note: null }, expect.anything())
    // 侧栏的待发货角标要跟着掉
    expect(merchantOrderApi.fetchMerchantOrderSummary).toHaveBeenCalled()
  })

  it('opens a right-side slide-over drawer when viewing an order from the list without leaving the page', async () => {
    merchantOrderApi.fetchMerchantOrders.mockResolvedValue(page([order()]))
    merchantOrderApi.fetchMerchantOrderDetail.mockResolvedValue({
      order: { order: order(), buyerName: '阿绫' },
      events: [{ from: null, to: 'PAID', actor: 'BUYER', actorId: '7', note: '已支付', refundProgress: null, createdAt: '2026-09-22T08:05:00Z' }]
    })
    afterSaleApi.fetchMerchantOrderAfterSales.mockReset().mockResolvedValue([])

    const wrapper = mount(MerchantOrdersPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="merchant-order-detail-drawer"]').exists()).toBe(false)
    await wrapper.get('[data-testid="merchant-order-open-42"]').trigger('click')
    await flushPromises()

    const drawer = wrapper.get('[data-testid="merchant-order-detail-drawer"]')
    expect(merchantOrderApi.fetchMerchantOrderDetail).toHaveBeenCalledWith('42', expect.anything())
    expect(drawer.text()).toContain('EU20260922001')
    expect(drawer.get('[data-testid="merchant-order-detail-shipment"]').text()).toContain('阿绫')

    await wrapper.get('[data-testid="merchant-order-drawer-close"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="merchant-order-detail-drawer"]').exists()).toBe(false)
  })

  it('auto-opens the order drawer when navigated to with ?orderId= deep link', async () => {
    setMockRoute({ path: '/merchant/orders', query: { orderId: '42' } })
    merchantOrderApi.fetchMerchantOrders.mockResolvedValue(page([order()]))
    merchantOrderApi.fetchMerchantOrderDetail.mockResolvedValue({ order: { order: order(), buyerName: '阿绫' }, events: [] })
    afterSaleApi.fetchMerchantOrderAfterSales.mockReset().mockResolvedValue([])

    const wrapper = mount(MerchantOrdersPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="merchant-order-detail-drawer"]').exists()).toBe(true)
    expect(merchantOrderApi.fetchMerchantOrderDetail).toHaveBeenCalledWith('42', expect.anything())
  })

  it('lazy-loads MerchantOrderDetailPanel via defineAsyncComponent instead of a static import', () => {
    const source = readFileSync(resolve(process.cwd(), 'app/pages/merchant/orders/index.vue'), 'utf8')
    expect(source).not.toMatch(/^\s*import\s+[^\n]*MerchantOrderDetailPanel\.vue/m)
    expect(source).toContain('defineAsyncComponent(() => import(\'../../../components/merchant/MerchantOrderDetailPanel.vue\'))')
  })

  it('dispatches order detail and after-sales concurrently when opening a paid order from the list', async () => {
    merchantOrderApi.fetchMerchantOrders.mockResolvedValue(page([order()]))
    let releaseDetail!: (value: unknown) => void
    merchantOrderApi.fetchMerchantOrderDetail.mockReturnValue(new Promise((resolvePromise) => { releaseDetail = resolvePromise }))
    afterSaleApi.fetchMerchantOrderAfterSales.mockResolvedValue([afterSale()])

    const wrapper = mount(MerchantOrdersPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="merchant-order-open-42"]').trigger('click')
    await flushPromises()

    expect(merchantOrderApi.fetchMerchantOrderDetail).toHaveBeenCalledWith('42', expect.anything())
    expect(afterSaleApi.fetchMerchantOrderAfterSales).toHaveBeenCalledWith('42', expect.anything())

    releaseDetail({ order: { order: order(), buyerName: '阿绫' }, events: [] })
    await flushPromises()
    expect(wrapper.find('[data-testid="merchant-order-detail-after-sale-hold"]').exists()).toBe(true)
  })

  it('never fetches after-sales when opening an unpaid order from the list', async () => {
    const unpaid = order({ id: '43', orderNo: 'EU2', status: 'PENDING_PAYMENT', paymentMethod: null, paidAt: null })
    merchantOrderApi.fetchMerchantOrders.mockResolvedValue(page([unpaid]))
    merchantOrderApi.fetchMerchantOrderDetail.mockResolvedValue({ order: { order: unpaid, buyerName: '阿绫' }, events: [] })

    const wrapper = mount(MerchantOrdersPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="merchant-order-open-43"]').trigger('click')
    await flushPromises()

    expect(merchantOrderApi.fetchMerchantOrderDetail).toHaveBeenCalledWith('43', expect.anything())
    expect(afterSaleApi.fetchMerchantOrderAfterSales).not.toHaveBeenCalled()
  })
})

describe('MerchantOrderDetailPanel', () => {
  const mountDetail = (props: { orderId?: string, paid?: boolean } = {}) =>
    mount(MerchantOrderDetailPanel, { props: { orderId: '42', ...props }, global })

  beforeEach(() => {
    resetNuxtImportMocks()
    useMerchantWorkspace().reset()
    for (const mock of Object.values(merchantOrderApi)) mock.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    afterSaleApi.fetchMerchantOrderAfterSales.mockReset().mockResolvedValue([])
    merchantOrderApi.fetchMerchantOrderSummary.mockResolvedValue(emptySummary)
  })

  it('shows the receiver snapshot and the audit trail', async () => {
    merchantOrderApi.fetchMerchantOrderDetail.mockResolvedValue({
      order: { order: order(), buyerName: '阿绫' },
      events: [{ from: null, to: 'PENDING_PAYMENT', actor: 'BUYER', actorId: '7', note: null, refundProgress: null, createdAt: '2026-09-22T08:00:00Z' }]
    })

    const wrapper = mountDetail()
    await flushPromises()

    expect(wrapper.get('[data-testid="merchant-order-detail-shipment"]').text()).toContain('阿绫')
    expect(wrapper.get('[data-testid="merchant-order-detail-panel"]').text()).toContain('EU20260922001')
    expect(wrapper.find('[data-testid="merchant-order-detail-ship"]').exists()).toBe(true)
  })

  it('replaces a failed load with an actionable retry and recovers the order', async () => {
    merchantOrderApi.fetchMerchantOrderDetail.mockRejectedValue(new Error('boom'))

    const wrapper = mountDetail()
    await flushPromises()

    expect(wrapper.find('[data-testid="merchant-order-detail-skeleton"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="merchant-order-detail-error"]').text()).toContain('加载失败')
    merchantOrderApi.fetchMerchantOrderDetail.mockResolvedValue({ order: { order: order(), buyerName: '阿绫' }, events: [] })
    await wrapper.get('[data-testid="merchant-order-detail-retry"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="merchant-order-detail-error"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="merchant-order-detail-panel"]').text()).toContain('EU20260922001')
  })

  it('discards a late detail response after logout and aborts its request', async () => {
    let release!: (value: unknown) => void
    merchantOrderApi.fetchMerchantOrderDetail.mockReturnValue(new Promise((resolve) => { release = resolve }))
    const wrapper = mountDetail()
    const signal = merchantOrderApi.fetchMerchantOrderDetail.mock.calls[0]![1].signal as AbortSignal
    useAuthSession().invalidateSession()
    expect(signal.aborted).toBe(true)
    release({ order: { order: order(), buyerName: '阿绫' }, events: [] })
    await flushPromises()
    expect(wrapper.find('[data-testid="merchant-order-detail-shipment"]').exists()).toBe(false)
    expect(afterSaleApi.fetchMerchantOrderAfterSales).not.toHaveBeenCalled()
  })

  it('does not reload another session or show success after a stale shipment finishes', async () => {
    merchantOrderApi.fetchMerchantOrderDetail.mockResolvedValue({ order: { order: order(), buyerName: '阿绫' }, events: [] })
    let release!: (value: Order) => void
    merchantOrderApi.shipMerchantOrder.mockReturnValue(new Promise((resolve) => { release = resolve }))
    const wrapper = mountDetail()
    await flushPromises()
    await wrapper.get('[data-testid="merchant-order-detail-ship"]').trigger('click')
    await setFieldValue(wrapper, 'merchant-order-detail-carrier', '顺丰')
    await setFieldValue(wrapper, 'merchant-order-detail-tracking-no', 'TEST1')
    await wrapper.get('form').trigger('submit')
    useAuthSession().invalidateSession()
    release(order({ status: 'SHIPPED' }))
    await flushPromises()
    expect(merchantOrderApi.fetchMerchantOrderDetail).toHaveBeenCalledTimes(1)
    expect(merchantOrderApi.fetchMerchantOrderSummary).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="merchant-order-detail-shipment"]').exists()).toBe(false)
  })

  it('says how the buyer paid, and nothing before the order is paid', async () => {
    merchantOrderApi.fetchMerchantOrderDetail.mockResolvedValue({ order: { order: order(), buyerName: '阿绫' }, events: [] })
    const wrapper = mountDetail()
    await flushPromises()

    // 合计列的是成交标价；实际用什么付清的单独写明
    expect(wrapper.get('[data-testid="merchant-order-detail-payment-method"]').text()).toBe('余额')

    merchantOrderApi.fetchMerchantOrderDetail.mockResolvedValue({
      order: { order: order({ status: 'PENDING_PAYMENT', paymentMethod: null, paidAt: null }), buyerName: '阿绫' }, events: []
    })
    const pending = mountDetail()
    await flushPromises()
    expect(pending.find('[data-testid="merchant-order-detail-payment-method"]').exists()).toBe(false)
  })

  it('still lets a suspended shop ship, but not a closed one', async () => {
    suspendShop()
    merchantOrderApi.fetchMerchantOrderDetail.mockResolvedValue({ order: { order: order(), buyerName: '阿绫' }, events: [] })

    const suspended = mountDetail()
    await flushPromises()
    expect(suspended.find('[data-testid="merchant-order-detail-ship"]').exists()).toBe(true)
    expect(suspended.find('[data-testid="merchant-suspended-notice"]').exists()).toBe(true)

    closeShop()
    const closed = mountDetail()
    await flushPromises()
    expect(closed.find('[data-testid="merchant-order-detail-ship"]').exists()).toBe(false)
    expect(closed.get('[data-testid="merchant-suspended-notice"]').attributes('data-restriction')).toBe('closed')
  })

  it('holds shipping while the buyer is waiting on a refund, and links to the request', async () => {
    afterSaleApi.fetchMerchantOrderAfterSales.mockResolvedValue([afterSale()])
    merchantOrderApi.fetchMerchantOrderDetail.mockResolvedValue({ order: { order: order(), buyerName: '阿绫' }, events: [] })

    const wrapper = mountDetail()
    await flushPromises()

    expect(afterSaleApi.fetchMerchantOrderAfterSales).toHaveBeenCalledWith('42', expect.anything())
    expect(wrapper.get('[data-testid="merchant-order-detail-ship"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('[data-testid="merchant-order-detail-after-sale-hold"]').text()).toContain('请先处理售后再发货')
    expect(wrapper.get('[data-testid="merchant-order-detail-after-sale-link"]').attributes('href')).toBe('/merchant/after-sales/5')
    expect(wrapper.get('[data-testid="merchant-order-detail-after-sale-5"]').text()).toContain('待答复')
  })

  it('lets the shop ship again once it has declined the refund', async () => {
    afterSaleApi.fetchMerchantOrderAfterSales.mockResolvedValue([afterSale({ status: 'REJECTED', resolutionNote: '已打包' })])
    merchantOrderApi.fetchMerchantOrderDetail.mockResolvedValue({ order: { order: order(), buyerName: '阿绫' }, events: [] })

    const wrapper = mountDetail()
    await flushPromises()

    expect(wrapper.get('[data-testid="merchant-order-detail-ship"]').attributes('disabled')).toBeUndefined()
    expect(wrapper.find('[data-testid="merchant-order-detail-after-sale-hold"]').exists()).toBe(false)
  })

  it('does not ask for the after-sales of an unpaid order', async () => {
    merchantOrderApi.fetchMerchantOrderDetail.mockResolvedValue({
      order: { order: order({ status: 'PENDING_PAYMENT', paymentMethod: null, paidAt: null }), buyerName: '阿绫' }, events: []
    })
    mountDetail()
    await flushPromises()

    expect(afterSaleApi.fetchMerchantOrderAfterSales).not.toHaveBeenCalled()
  })

  it('reloads and explains when the server refuses to ship because of a fresh refund request', async () => {
    merchantOrderApi.fetchMerchantOrderDetail.mockResolvedValue({ order: { order: order(), buyerName: '阿绫' }, events: [] })
    merchantOrderApi.shipMerchantOrder.mockRejectedValue(afterSalePending())

    const wrapper = mountDetail()
    await flushPromises()
    // 页面打开之后买家才申请的退款：页面这时还以为能发
    afterSaleApi.fetchMerchantOrderAfterSales.mockResolvedValue([afterSale()])
    await wrapper.get('[data-testid="merchant-order-detail-ship"]').trigger('click')
    await setFieldValue(wrapper, 'merchant-order-detail-carrier', '顺丰速运')
    await setFieldValue(wrapper, 'merchant-order-detail-tracking-no', 'SF1')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(feedback.warning).toHaveBeenCalledWith('买家申请了退款，这张订单暂时不能发货，请先处理售后。')
    expect(merchantOrderApi.fetchMerchantOrderDetail).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-testid="merchant-order-detail-ship-dialog"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="merchant-order-detail-ship"]').attributes('disabled')).toBeDefined()
    expect(wrapper.find('[data-testid="merchant-order-detail-after-sale-hold"]').exists()).toBe(true)
  })

  it('labels refunded orders in the audit trail', async () => {
    merchantOrderApi.fetchMerchantOrderDetail.mockResolvedValue({
      order: { order: order({ status: 'REFUNDED' }), buyerName: '阿绫' },
      events: [{ from: 'PAID', to: 'REFUNDED', actor: 'SYSTEM', actorId: null, note: null, refundProgress: null, createdAt: '2026-09-23T08:00:00Z' }]
    })
    const wrapper = mountDetail()
    await flushPromises()

    expect(wrapper.get('[data-testid="merchant-order-detail-panel"]').text()).toContain('已退款')
    expect(wrapper.find('[data-testid="merchant-order-detail-ship"]').exists()).toBe(false)
  })

  it('fetches detail and after-sales concurrently when paid prop is true and isolates after-sales failures', async () => {
    let releaseDetail!: (value: unknown) => void
    merchantOrderApi.fetchMerchantOrderDetail.mockReturnValue(new Promise((resolvePromise) => { releaseDetail = resolvePromise }))
    afterSaleApi.fetchMerchantOrderAfterSales.mockRejectedValue(new ApiError(500, 'after-sales unavailable'))

    const wrapper = mountDetail({ paid: true })
    await flushPromises()

    expect(merchantOrderApi.fetchMerchantOrderDetail).toHaveBeenCalledWith('42', expect.anything())
    expect(afterSaleApi.fetchMerchantOrderAfterSales).toHaveBeenCalledWith('42', expect.anything())

    releaseDetail({ order: { order: order(), buyerName: '阿绫' }, events: [] })
    await flushPromises()

    expect(wrapper.find('[data-testid="merchant-order-detail-error"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="merchant-order-detail-panel"]').text()).toContain('EU20260922001')
    expect(wrapper.find('[data-testid="merchant-order-detail-after-sales"]').exists()).toBe(false)
  })

  it('does not fetch after-sales when paid prop is false for an unpaid order', async () => {
    merchantOrderApi.fetchMerchantOrderDetail.mockResolvedValue({
      order: { order: order({ status: 'PENDING_PAYMENT', paymentMethod: null, paidAt: null }), buyerName: '阿绫' }, events: []
    })

    mountDetail({ paid: false })
    await flushPromises()

    expect(merchantOrderApi.fetchMerchantOrderDetail).toHaveBeenCalledWith('42', expect.anything())
    expect(afterSaleApi.fetchMerchantOrderAfterSales).not.toHaveBeenCalled()
  })
})
