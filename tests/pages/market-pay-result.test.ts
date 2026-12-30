/**
 * 易支付回跳落地页。
 *
 * 钉住：进页先主动 sync-payment（异步通知打不到 localhost / 比回跳慢）、
 * 按 sync 回来的订单状态渲染三态、待支付时「刷新状态」再 sync 一次。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { navigateTo, resetNuxtImportMocks, setMockRoute } from '#imports'
import PayResultPage from '../../app/pages/market/pay/result.vue'
import type { Order } from '../../app/features/commerce/model/order'

const orderApi = vi.hoisted(() => ({ syncPayment: vi.fn(), syncPaymentGroup: vi.fn() }))
vi.mock('../../app/features/commerce/api/order', () => orderApi)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' } } }

function order(overrides: Partial<Order> = {}): Order {
  return {
    id: '42',
    orderNo: 'EU20260920001',
    buyerUserId: '7',
    merchantId: '41',
    merchantName: '周边小铺', merchantAvatarUrl: null,
    status: 'PAID',
    paymentMethod: 'CASH',
    totalAmount: '0.00',
    totalPoints: 600,
    shippingAmount: '0',
    shippingPoints: 0,
    discountAmount: '0',
    paidAt: '2026-09-20T08:05:00Z',
    cancelledAt: null,
    cancelReason: null,
    createdAt: '2026-09-20T08:00:00Z',
    lines: [],
    shipment: null,
    ...overrides
  }
}

describe('MarketPayResultPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    orderApi.syncPayment.mockReset()
    orderApi.syncPaymentGroup.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    setMockRoute({ path: '/market/pay/result', query: { orderId: '42' } })
  })

  it('syncs the payment on entry and shows success for a paid order', async () => {
    orderApi.syncPayment.mockResolvedValue(order())
    const wrapper = mount(PayResultPage, { global })
    await flushPromises()

    expect(orderApi.syncPayment).toHaveBeenCalledWith('42', expect.anything())
    expect(wrapper.find('[data-testid="pay-result-success"]').exists()).toBe(true)

    await wrapper.get('[data-testid="pay-result-order-link"]').trigger('click')
    expect(navigateTo).toHaveBeenCalledWith('/account/orders/42')
  })

  it('shows the confirming state for a still-pending order and re-syncs on refresh', async () => {
    orderApi.syncPayment.mockResolvedValue(order({ status: 'PENDING_PAYMENT', paymentMethod: null, paidAt: null }))
    const wrapper = mount(PayResultPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="pay-result-pending"]').exists()).toBe(true)

    await wrapper.get('[data-testid="pay-result-refresh"]').trigger('click')
    await flushPromises()
    expect(orderApi.syncPayment).toHaveBeenCalledTimes(2)
  })

  it('shows the failure state for a cancelled order', async () => {
    orderApi.syncPayment.mockResolvedValue(order({ status: 'CANCELLED', paymentMethod: null, paidAt: null, cancelledAt: '2026-09-20T09:00:00Z', cancelReason: '超时未支付' }))
    const wrapper = mount(PayResultPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="pay-result-failed"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="pay-result-success"]').exists()).toBe(false)
  })

  it('shows the failure state without syncing when the orderId is missing', async () => {
    setMockRoute({ path: '/market/pay/result', query: {} })
    const wrapper = mount(PayResultPage, { global })
    await flushPromises()

    expect(orderApi.syncPayment).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="pay-result-failed"]').exists()).toBe(true)
  })

  it('stays in the confirming state when the sync itself fails, so the user can retry', async () => {
    orderApi.syncPayment.mockRejectedValue(new Error('network down'))
    const wrapper = mount(PayResultPage, { global })
    await flushPromises()

    // 查询错误明确展示，不能一律归咎于回调延迟，更不能要求重新支付。
    expect(feedback.error).toHaveBeenCalledOnce()
    expect(wrapper.find('[data-testid="pay-result-pending"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="pay-result-query-error"]').text()).toContain('请勿重复付款')
    expect(wrapper.get('[data-testid="pay-result-refresh"]').attributes('disabled')).toBeUndefined()

    orderApi.syncPayment.mockResolvedValue(order())
    await wrapper.get('[data-testid="pay-result-refresh"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="pay-result-success"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="pay-result-query-error"]').exists()).toBe(false)
  })

  it('syncs a combined payment group when groupId is present and links to the order center', async () => {
    setMockRoute({ path: '/market/pay/result', query: { groupId: '77' } })
    orderApi.syncPaymentGroup.mockResolvedValue({
      groupId: '77',
      outTradeNo: 'PG202612290001',
      status: 'PAID',
      totalAmount: '79.80',
      paidAt: '2026-12-29T12:00:00Z',
      orderIds: ['42', '43'],
      orders: [order({ id: '42' }), order({ id: '43' })]
    })
    const wrapper = mount(PayResultPage, { global })
    await flushPromises()

    expect(orderApi.syncPaymentGroup).toHaveBeenCalledWith('77', expect.anything())
    expect(orderApi.syncPayment).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="pay-result-success"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('2')

    await wrapper.get('[data-testid="pay-result-order-link"]').trigger('click')
    expect(navigateTo).toHaveBeenCalledWith('/account/orders')
  })

  it('supports paymentGroupId query alias and retries pending payment groups on refresh', async () => {
    setMockRoute({ path: '/market/pay/result', query: { paymentGroupId: '88' } })
    orderApi.syncPaymentGroup.mockResolvedValueOnce({
      groupId: '88',
      outTradeNo: 'PG202612290002',
      status: 'CREATED',
      totalAmount: '79.80',
      paidAt: null,
      orderIds: ['42', '43'],
      orders: [order({ id: '42', status: 'PENDING_PAYMENT' }), order({ id: '43', status: 'PENDING_PAYMENT' })]
    })
    const wrapper = mount(PayResultPage, { global })
    await flushPromises()

    expect(orderApi.syncPaymentGroup).toHaveBeenCalledWith('88', expect.anything())
    expect(wrapper.find('[data-testid="pay-result-pending"]').exists()).toBe(true)

    orderApi.syncPaymentGroup.mockResolvedValueOnce({
      groupId: '88',
      outTradeNo: 'PG202612290002',
      status: 'CANCELLED',
      totalAmount: '79.80',
      paidAt: null,
      orderIds: ['42', '43'],
      orders: [order({ id: '42', status: 'CANCELLED' }), order({ id: '43', status: 'CANCELLED' })]
    })
    await wrapper.get('[data-testid="pay-result-refresh"]').trigger('click')
    await flushPromises()
    expect(orderApi.syncPaymentGroup).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-testid="pay-result-failed"]').exists()).toBe(true)
  })

  it('surfaces error feedback when a manual refresh click fails', async () => {
    orderApi.syncPayment
      .mockResolvedValueOnce(order({ status: 'PENDING_PAYMENT', paymentMethod: null, paidAt: null }))
      .mockRejectedValueOnce(new Error('gateway timeout'))
    const wrapper = mount(PayResultPage, { global })
    await flushPromises()

    expect(feedback.error).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="pay-result-refresh"]').trigger('click')
    await flushPromises()

    expect(feedback.error).toHaveBeenCalledOnce()
    expect(feedback.error).toHaveBeenCalledWith(expect.any(Error))
    expect(wrapper.find('[data-testid="pay-result-query-error"]').exists()).toBe(true)
    wrapper.unmount()
  })
})
