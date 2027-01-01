/**
 * 订单总览与后台订单详情。
 *
 * 钉住：列表按状态筛、按店铺看（地址栏带来的店铺条件可移除）、订单号是全站精确查找（查找时清掉状态与店铺条件）；
 * 金额按实际付款方式显示；「待退回的款项」入口带计数、链到退款核对台那一栏（不另做一份）。
 * 详情里看得到商品、收货、状态变迁、每一笔现金收款的状态说明、这张单的售后（链到售后台）与退款（结果不明的链到核对台）。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { navigateTo, resetNuxtImportMocks, setMockRoute, useRouter } from '#imports'
import OrdersPage from '../../app/pages/admin/commerce/orders/index.vue'
import OrderDetailPage from '../../app/pages/admin/commerce/orders/[id].vue'
import type { Order } from '../../app/features/commerce/model/order'
import type { AdminOrderDetail } from '../../app/features/commerce/model/orderAdmin'

const api = vi.hoisted(() => ({
  fetchAdminOrders: vi.fn(),
  fetchAdminOrder: vi.fn(),
  fetchRefundsDue: vi.fn()
}))
vi.mock('../../app/features/commerce/api/orderAdmin', () => api)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    Teleport: true
  }
}

function order(overrides: Partial<Order> = {}): Order {
  return {
    id: '42',
    orderNo: 'EU20260922001',
    buyerUserId: '7',
    merchantId: '11',
    merchantName: '夜流的小铺',
    merchantAvatarUrl: null,
    status: 'PAID',
    paymentMethod: 'CASH',
    totalAmount: '39.9',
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
      unitPriceAmount: '39.9',
      unitPricePoints: null,
      quantity: 1,
      lineTotalAmount: '39.9',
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
      carrier: '顺丰速运',
      trackingNo: 'SF1234567890',
      shippedAt: '2026-09-23T08:00:00Z',
      merchantNote: null,
      confirmedAt: null
    },
    ...overrides
  }
}

function pageOf(content: Order[]) {
  return { content, totalElements: content.length, totalPages: content.length ? 1 : 0, number: 0, size: 20 }
}

describe('AdminCommerceOrdersPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const mock of Object.values(api)) mock.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    api.fetchAdminOrders.mockResolvedValue(pageOf([
      order(),
      order({ id: '43', orderNo: 'EU20260922002', paymentMethod: 'POINTS', totalAmount: '0', totalPoints: 300, status: 'FULFILLED' }),
      order({
        id: '44', orderNo: 'EU20260922003', status: 'PENDING_PAYMENT', paymentMethod: null, paidAt: null, totalAmount: '10', totalPoints: 100,
        lines: [{ ...order().lines[0]!, unitPriceAmount: '10', unitPricePoints: 100, lineTotalAmount: '10', lineTotalPoints: 100, quantity: 1 }]
      })
    ]))
    api.fetchRefundsDue.mockResolvedValue({ content: [], totalElements: 2, totalPages: 2, number: 0, size: 1 })
  })

  it('lists every order with links, the amount actually paid and the status', async () => {
    const wrapper = mount(OrdersPage, { global })
    await flushPromises()

    expect(api.fetchAdminOrders).toHaveBeenCalledWith(
      { status: null, merchantId: null, orderNo: null, page: 1, size: 20 }, expect.anything())
    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(3)
    expect(rows[0]!.get('a[href="/admin/commerce/orders/42"]').text()).toBe('EU20260922001')
    expect(rows[0]!.get('a[href="/admin/users/7"]').text()).toBe('UID 7')
    expect(rows[0]!.text()).toContain('夜流的小铺')
    expect(rows[0]!.text()).toContain('亚克力立牌 · 共 1 件')
    expect(rows[0]!.text()).toContain('¥39.90')
    expect(rows[0]!.text()).toContain('在线支付')
    expect(rows[0]!.text()).toContain('待发货')
    // 积分付清的单显示积分；没付的写可选的两种标价
    expect(rows[1]!.text()).toContain('300 积分')
    expect(rows[2]!.text()).toContain('¥10.00 或 100 积分')
    expect(rows[2]!.text()).toContain('未付款')
  })

  it('links to the payments waiting to be returned with how many there are', async () => {
    const wrapper = mount(OrdersPage, { global })
    await flushPromises()

    const entry = wrapper.get('[data-testid="admin-orders-refunds-due"]')
    expect(api.fetchRefundsDue).toHaveBeenCalledWith({ page: 1, size: 1 }, expect.anything())
    expect(entry.text()).toContain('待退回款项（2）')

    await entry.trigger('click')
    expect(navigateTo).toHaveBeenCalledWith({ path: '/admin/commerce/refunds', query: { tab: 'due' } })
  })

  it('reads the shop filter from the address bar and lets it be removed', async () => {
    setMockRoute({ path: '/admin/commerce/orders', query: { merchantId: '11', status: 'PAID' } })
    const wrapper = mount(OrdersPage, { global })
    await flushPromises()

    expect(api.fetchAdminOrders).toHaveBeenCalledWith(
      { status: 'PAID', merchantId: '11', orderNo: null, page: 1, size: 20 }, expect.anything())
    expect(wrapper.get('[data-testid="admin-orders-filter-merchant"]').attributes('label')).toBe('店铺：夜流的小铺')

    await wrapper.get('[data-testid="admin-orders-filter-merchant"]').trigger('remove')
    await flushPromises()

    expect(api.fetchAdminOrders).toHaveBeenLastCalledWith(
      { status: 'PAID', merchantId: null, orderNo: null, page: 1, size: 20 }, expect.anything())
    expect(useRouter().replace).toHaveBeenLastCalledWith({ query: expect.objectContaining({ merchantId: undefined }) })
  })

  it('finds an exact order number across the whole site', async () => {
    setMockRoute({ path: '/admin/commerce/orders', query: { merchantId: '11', status: 'PAID' } })
    const wrapper = mount(OrdersPage, { global })
    await flushPromises()

    const search = wrapper.get('[data-testid="admin-orders-toolbar-search"]')
    ;(search.element as HTMLInputElement).value = ' EU20260922001 '
    await search.trigger('input')
    await search.trigger('keydown', { key: 'Enter' })
    await flushPromises()

    // 订单号是精确查找：后端不看状态与店铺，界面上也一并清掉
    expect(api.fetchAdminOrders).toHaveBeenLastCalledWith(
      { status: null, merchantId: null, orderNo: 'EU20260922001', page: 1, size: 20 }, expect.anything())
    expect(useRouter().replace).toHaveBeenLastCalledWith({
      query: expect.objectContaining({ orderNo: 'EU20260922001', status: undefined, merchantId: undefined })
    })
    expect(wrapper.find('[data-testid="admin-orders-filter-merchant"]').exists()).toBe(false)
  })

  it('says which number was not found', async () => {
    setMockRoute({ path: '/admin/commerce/orders', query: { orderNo: 'EU404' } })
    api.fetchAdminOrders.mockResolvedValue(pageOf([]))
    const wrapper = mount(OrdersPage, { global })
    await flushPromises()

    expect(wrapper.get('tbody').text()).toContain('没有订单号为 EU404 的订单')
  })

  it('shows buyer avatar and nickname when provided and opens the slide-over detail drawer in place', async () => {
    api.fetchAdminOrders.mockResolvedValue(pageOf([
      order({ buyerName: '夜流微光', buyerAvatarUrl: 'https://cdn.example.com/buyer.png' })
    ]))
    api.fetchAdminOrder.mockResolvedValue({
      order: order({ buyerName: '夜流微光', buyerAvatarUrl: 'https://cdn.example.com/buyer.png' }),
      timeline: [],
      payments: [],
      afterSales: [],
      refunds: []
    })
    const wrapper = mount(OrdersPage, { global })
    await flushPromises()

    const buyerLink = wrapper.get('tbody tr a[href="/admin/users/7"]')
    expect(buyerLink.find('[data-testid="buyer-avatar"]').exists()).toBe(true)
    expect(buyerLink.text()).toContain('夜流微光')
    expect(buyerLink.text()).toContain('UID 7')
    expect(wrapper.find('[data-testid="admin-order-detail-drawer"]').exists()).toBe(false)

    await wrapper.get('[data-testid="admin-orders-view-42"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(api.fetchAdminOrder).toHaveBeenCalledWith('42', expect.anything())
    expect(useRouter().replace).toHaveBeenLastCalledWith({
      query: expect.objectContaining({ orderId: '42' })
    })
    const drawer = wrapper.get('[data-testid="admin-order-detail-drawer"]')
    expect(drawer.text()).toContain('EU20260922001')
    expect(drawer.text()).toContain('夜流微光')
  })

  it('defers mounting the order detail panel until first open and handles subsequent opens cleanly', async () => {
    api.fetchAdminOrder
      .mockResolvedValueOnce({ order: order({ id: '42', orderNo: 'EU20260922001' }), timeline: [], payments: [], afterSales: [], refunds: [] })
      .mockResolvedValueOnce({ order: order({ id: '43', orderNo: 'EU20260922002' }), timeline: [], payments: [], afterSales: [], refunds: [] })
    const wrapper = mount(OrdersPage, { global })
    await flushPromises()

    expect(wrapper.findComponent({ name: 'AdminOrderDetailPanel' }).exists()).toBe(false)
    expect(api.fetchAdminOrder).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="admin-orders-view-42"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.findComponent({ name: 'AdminOrderDetailPanel' }).exists()).toBe(true)
    expect(api.fetchAdminOrder).toHaveBeenCalledWith('42', expect.anything())
    expect(wrapper.get('[data-testid="admin-order-detail-drawer"]').text()).toContain('EU20260922001')

    await wrapper.get('[data-testid="admin-order-drawer-close"]').trigger('click')
    await flushPromises()
    expect(wrapper.findComponent({ name: 'AdminOrderDetailPanel' }).exists()).toBe(false)

    await wrapper.get('[data-testid="admin-orders-view-43"]').trigger('click')
    await flushPromises()

    expect(wrapper.findComponent({ name: 'AdminOrderDetailPanel' }).exists()).toBe(true)
    expect(api.fetchAdminOrder).toHaveBeenLastCalledWith('43', expect.anything())
    expect(wrapper.get('[data-testid="admin-order-detail-drawer"]').text()).toContain('EU20260922002')
  })
})

describe('AdminCommerceOrderDetailPage', () => {
  function detail(): AdminOrderDetail {
    return {
      order: order({ status: 'REFUNDED' }),
      timeline: [
        { from: null, to: 'PENDING_PAYMENT', actor: 'BUYER', actorId: '7', note: null, createdAt: '2026-09-22T08:00:00Z' },
        { from: 'PENDING_PAYMENT', to: 'PAID', actor: 'SYSTEM', actorId: null, note: null, createdAt: '2026-09-22T08:05:00Z' },
        { from: 'PAID', to: 'PAID', actor: 'SYSTEM', actorId: null, note: '收到了没能入账的付款 39.90 元', createdAt: '2026-09-22T09:00:00Z' }
      ],
      payments: [
        { payNo: 'PAY20260922002', orderId: '42', orderNo: 'EU-42', status: 'UNAPPLIED', amount: '39.9', channelTradeNo: '2026092222009988776655', paidAt: '2026-09-22T09:00:00Z' },
        { payNo: 'PAY20260922001', orderId: '42', orderNo: 'EU-42', status: 'PAID', amount: '39.9', channelTradeNo: '2026092222001412345678', paidAt: '2026-09-22T08:05:00Z' },
        { payNo: 'PAY20260922000', orderId: '42', orderNo: 'EU-42', status: 'CLOSED', amount: '39.9', channelTradeNo: null, paidAt: null }
      ],
      afterSales: [{
        id: '501', orderId: '42', orderNo: 'EU20260922001', buyerUserId: '21', merchantId: '11', merchantName: '夜流的小铺',
        type: 'REFUND_ONLY', status: 'REFUNDED', reason: '不想要了', resolutionNote: null, dueAt: null,
        returnReceiverName: null, returnReceiverPhone: null, returnReceiverAddress: null, returnCarrier: null,
        returnTrackingNo: null, returnShippedAt: null, paymentMethod: 'CASH', refundAmount: '39.9', refundPoints: 0,
        createdAt: '2026-09-23T08:00:00Z', closedAt: '2026-09-23T09:00:00Z'
      }],
      refunds: [
        {
          id: '9002', refundNo: 'RF2', orderId: '42', orderNo: 'EU20260922001', afterSaleId: null, payNo: 'PAY20260922002',
          channelTradeNo: '2026092222009988776655', method: 'CASH', amount: '39.9', points: null, status: 'UNKNOWN',
          failureReason: '通道请求超时', createdAt: '2026-09-24T08:00:00Z', finishedAt: null
        },
        {
          id: '9001', refundNo: 'RF1', orderId: '42', orderNo: 'EU20260922001', afterSaleId: '501', payNo: 'PAY20260922001',
          channelTradeNo: '2026092222001412345678', method: 'CASH', amount: '39.9', points: null, status: 'SUCCEEDED',
          failureReason: null, createdAt: '2026-09-23T09:00:00Z', finishedAt: '2026-09-23T09:00:01Z'
        }
      ]
    }
  }

  beforeEach(() => {
    resetNuxtImportMocks()
    for (const mock of Object.values(api)) mock.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
  })

  it('shows the whole story of one order with links to where it is handled', async () => {
    setMockRoute({ path: '/admin/commerce/orders/42', params: { id: '42' } })
    api.fetchAdminOrder.mockResolvedValue(detail())
    const wrapper = mount(OrderDetailPage, { global })
    await flushPromises()

    expect(api.fetchAdminOrder).toHaveBeenCalledWith('42', expect.anything())
    const summary = wrapper.get('[data-testid="admin-order-detail-summary"]')
    expect(summary.text()).toContain('EU20260922001')
    expect(summary.text()).toContain('已退款')
    expect(summary.find('a[href="/admin/users/7"]').exists()).toBe(true)
    expect(summary.get('a[href="/admin/commerce/orders?merchantId=11"]').text()).toBe('夜流的小铺')
    expect(wrapper.get('[data-testid="admin-order-detail-total"]').text()).toBe('¥39.90')

    expect(wrapper.get('[data-testid="admin-order-detail-line-1001"]').text()).toContain('亚克力立牌')
    expect(wrapper.get('[data-testid="admin-order-detail-shipment"]').text()).toContain('浙江省杭州市西湖区文三路 100 号')
    expect(wrapper.get('[data-testid="admin-order-detail-shipment"]').text()).toContain('顺丰速运 SF1234567890')

    const steps = wrapper.findAll('[data-testid="admin-order-detail-timeline"] [data-testid="admin-commerce-timeline-event"]')
    expect(steps).toHaveLength(3)
    expect(steps[1]!.text()).toContain('待付款 → 待发货')
    // 不换状态的留痕：说出是什么状态下记的、谁记的、记了什么
    expect(steps[2]!.text()).toContain('待发货 · 记录')
    expect(steps[2]!.text()).toContain('系统')
    expect(steps[2]!.text()).toContain('收到了没能入账的付款')

    // 只有异常待退回的收款才提示原路退回；正常已收款/已关闭不重复渲染冗长口语说明
    const unapplied = wrapper.get('[data-testid="admin-order-detail-payment-PAY20260922002"]')
    expect(unapplied.text()).toContain('待退回')
    expect(unapplied.text()).toContain('须原路退回买家')
    expect(unapplied.text()).toContain('2026092222009988776655')
    expect(wrapper.get('[data-testid="admin-order-detail-payment-due-PAY20260922002"]').attributes('href')).toBe('/admin/commerce/refunds?tab=due')
    expect(wrapper.get('[data-testid="admin-order-detail-payment-PAY20260922001"]').text()).not.toContain('结清了这张订单')
    expect(wrapper.get('[data-testid="admin-order-detail-payment-PAY20260922000"]').text()).toContain('已关闭')

    expect(wrapper.get('[data-testid="admin-order-detail-after-sale-501"]').attributes('href')).toBe('/admin/commerce/after-sales?id=501')
    const unknown = wrapper.get('[data-testid="admin-order-detail-refund-9002"]')
    expect(unknown.text()).toContain('结果不明')
    expect(unknown.text()).toContain('未入账收款退回')
    expect(wrapper.get('[data-testid="admin-order-detail-refund-desk-9002"]').attributes('href')).toBe('/admin/commerce/refunds')
    expect(wrapper.find('[data-testid="admin-order-detail-refund-desk-9001"]').exists()).toBe(false)
  })

  it('goes back to the list and says so when the order cannot be found', async () => {
    setMockRoute({ path: '/admin/commerce/orders/abc', params: { id: 'abc' } })
    const wrapper = mount(OrderDetailPage, { global })
    await flushPromises()

    // 不是合法编号就不去查
    expect(api.fetchAdminOrder).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="admin-order-detail-missing"]').exists()).toBe(true)

    await wrapper.get('[data-testid="admin-order-detail-back"]').trigger('click')
    expect(navigateTo).toHaveBeenCalledWith('/admin/commerce/orders')
  })

  it('loads a new route target and discards a slower previous order with private shipping data', async () => {
    setMockRoute({ path: '/admin/commerce/orders/42', params: { id: '42' } })
    let resolve!: (value: ReturnType<typeof detail>) => void
    api.fetchAdminOrder.mockReturnValueOnce(new Promise((res) => { resolve = res }))
    const wrapper = mount(OrderDetailPage, { global })
    await flushPromises()
    api.fetchAdminOrder.mockResolvedValue({ ...detail(), order: { ...detail().order, id: '43', orderNo: 'CURRENT-ORDER' } })
    setMockRoute({ path: '/admin/commerce/orders/43', params: { id: '43' } })
    await flushPromises()
    resolve(detail())
    await flushPromises()
    expect(api.fetchAdminOrder.mock.calls[0]![1].signal.aborted).toBe(true)
    expect(wrapper.get('[data-testid="admin-order-detail-summary"]').text()).toContain('CURRENT-ORDER')
    expect(wrapper.get('[data-testid="admin-order-detail-summary"]').text()).not.toContain('EU20260922001')
    wrapper.unmount()
  })

  it('offers a retry when reading the order fails', async () => {
    setMockRoute({ path: '/admin/commerce/orders/42', params: { id: '42' } })
    api.fetchAdminOrder.mockRejectedValueOnce(new Error('unavailable')).mockResolvedValue(detail())
    const wrapper = mount(OrderDetailPage, { global })
    await flushPromises()
    expect(wrapper.find('[data-testid="admin-order-detail-missing"]').exists()).toBe(false)
    await wrapper.get('[data-testid="admin-order-detail-retry"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="admin-order-detail-summary"]').text()).toContain('EU20260922001')
    wrapper.unmount()
  })
})
