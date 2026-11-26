/**
 * 退款核对台。
 *
 * 钉住：默认看结果不明的，并醒目写明「绝不能直接重退、先到通道后台按流水号核对」；每行链到订单与售后，
 * 通道流水号可复制；记核对结论必须选结论、写依据，结论不预选；没退成的只给「已在通道后台手工退掉」；
 * 409 superseded 留着对话框；待退回的款项要二次确认，确认框写明系统会自动退回、手动只在自动失败且核对清楚后用。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute, useRouter } from '#imports'
import RefundsPage from '../../app/pages/admin/commerce/refunds.vue'
import type { Refund } from '../../app/features/commerce/model/after-sale'
import type { CashPayment } from '../../app/features/commerce/model/order-admin'
import { ApiError } from '../../app/services/http'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'

const refundApi = vi.hoisted(() => ({
  fetchAdminRefunds: vi.fn(),
  resolveRefund: vi.fn(),
  returnUnappliedPayment: vi.fn()
}))
vi.mock('../../app/features/commerce/api/refund-admin', () => refundApi)

const orderApi = vi.hoisted(() => ({
  fetchAdminOrders: vi.fn(),
  fetchAdminOrder: vi.fn(),
  fetchRefundsDue: vi.fn()
}))
vi.mock('../../app/features/commerce/api/order-admin', () => orderApi)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    Teleport: true
  }
}

function refund(overrides: Partial<Refund> = {}): Refund {
  return {
    id: '9001',
    refundNo: 'RF20260930080000abcd1234',
    orderId: '42',
    orderNo: 'EU20260922001',
    afterSaleId: '501',
    payNo: 'PAY20260922001',
    channelTradeNo: '2026092222001412345678',
    method: 'CASH',
    amount: '39.9',
    points: null,
    status: 'UNKNOWN',
    failureReason: '通道请求超时',
    createdAt: '2026-09-30T08:00:00Z',
    finishedAt: null,
    ...overrides
  }
}

function payment(overrides: Partial<CashPayment> = {}): CashPayment {
  return {
    payNo: 'PAY20260922002',
    orderId: '43',
    orderNo: 'EU-43',
    status: 'UNAPPLIED',
    amount: '12.5',
    channelTradeNo: '2026092222009988776655',
    paidAt: '2026-09-22T09:00:00Z',
    ...overrides
  }
}

function pageOf<T>(content: T[]) {
  return { content, totalElements: content.length, totalPages: content.length ? 1 : 0, number: 0, size: 20 }
}

async function typeInto(wrapper: ReturnType<typeof mount>, testid: string, value: string) {
  const field = wrapper.get(`[data-testid="${testid}"]`)
  ;(field.element as HTMLInputElement).value = value
  await field.trigger('input')
}

async function choose(wrapper: ReturnType<typeof mount>, conclusion: 'refunded' | 'notRefunded') {
  await wrapper.get(`[data-testid="admin-refunds-conclusion-${conclusion}"] md-radio`).trigger('change')
}

async function switchTab(wrapper: ReturnType<typeof mount>, index: number) {
  const tabs = wrapper.get('[data-testid="admin-refunds-toolbar"] md-tabs')
  ;(tabs.element as HTMLElement & { activeTabIndex: number }).activeTabIndex = index
  await tabs.trigger('change')
  await flushPromises()
}

describe('AdminCommerceRefundsPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const mock of [...Object.values(refundApi), ...Object.values(orderApi)]) mock.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    refundApi.fetchAdminRefunds.mockResolvedValue(pageOf([refund()]))
    orderApi.fetchRefundsDue.mockResolvedValue(pageOf([payment()]))
  })

  it('opens on the unknown refunds and says plainly they must never simply be retried', async () => {
    const wrapper = mount(RefundsPage, { global })
    await flushPromises()

    expect(refundApi.fetchAdminRefunds).toHaveBeenCalledWith({ status: 'UNKNOWN', page: 1, size: 20 }, expect.anything())
    expect(wrapper.get('[data-testid="admin-refunds-banner-unknown"]').text()).toContain('请勿直接重试')
    expect(wrapper.get('[data-testid="admin-refunds-banner-unknown"]').text()).toContain('通道流水号')

    const row = wrapper.get('tbody tr')
    expect(row.text()).toContain('RF20260930080000abcd1234')
    expect(row.text()).toContain('¥39.90')
    expect(row.text()).toContain('PAY20260922001')
    expect(row.text()).toContain('通道请求超时')
    expect(row.get('[data-testid="admin-refunds-order-9001"]').attributes('href')).toBe('/admin/commerce/orders/42')
    expect(row.find('a[href="/admin/commerce/after-sales?id=501"]').exists()).toBe(true)
    // 通道流水号是拿去通道后台查的：可复制
    expect(row.get('[data-testid="admin-refunds-trade-no-9001"]').text()).toContain('2026092222001412345678')
    expect(row.find('[data-testid="admin-refunds-trade-no-9001-copy"]').exists()).toBe(true)
  })

  it('records an unknown refund only after a conclusion is chosen and evidence written', async () => {
    refundApi.resolveRefund.mockResolvedValue(refund({ status: 'FAILED' }))
    const wrapper = mount(RefundsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-refunds-resolve-9001"]').trigger('click')
    const warning = wrapper.get('[data-testid="admin-refunds-resolve-warning"]')
    expect(warning.text()).toContain('支付通道后台核实')
    expect(warning.text()).toContain('2026092222001412345678')
    // 结果不明的两种结论都能记，但都不预选
    expect(wrapper.find('[data-testid="admin-refunds-conclusion-refunded"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-refunds-conclusion-notRefunded"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid="admin-refunds-resolve-dialog"] md-radio[checked]')).toHaveLength(0)
    expect(wrapper.get('[data-testid="admin-refunds-resolve-note"]').attributes('maxlength')).toBe('200')

    const confirm = () => wrapper.get('[data-testid="admin-refunds-resolve-confirm"]')
    expect(confirm().attributes('disabled')).toBeDefined()
    await typeInto(wrapper, 'admin-refunds-resolve-note', '通道后台查不到这笔退款')
    expect(confirm().attributes('disabled')).toBeDefined()

    await choose(wrapper, 'notRefunded')
    expect(wrapper.get('[data-testid="admin-refunds-resolve-consequence"]').text()).toContain('重新发起退款')
    expect(confirm().attributes('disabled')).toBeUndefined()
    await confirm().trigger('click')
    await flushPromises()

    expect(refundApi.resolveRefund).toHaveBeenCalledWith('9001', { refunded: false, note: '通道后台查不到这笔退款' }, expect.anything())
    expect(feedback.success).toHaveBeenCalledWith('已登记为未退款，可前往售后详情重新发起退款')
    expect(refundApi.fetchAdminRefunds).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-testid="admin-refunds-resolve-dialog"]').exists()).toBe(false)
  })

  it('warns that recording a refund as paid finishes the order and cannot be undone', async () => {
    refundApi.resolveRefund.mockResolvedValue(refund({ status: 'SUCCEEDED' }))
    const wrapper = mount(RefundsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-refunds-resolve-9001"]').trigger('click')
    await choose(wrapper, 'refunded')
    expect(wrapper.get('[data-testid="admin-refunds-resolve-consequence"]').text()).toContain('不可撤销')
    await typeInto(wrapper, 'admin-refunds-resolve-note', '  通道后台有 09-30 08:00 的退款记录  ')
    await wrapper.get('[data-testid="admin-refunds-resolve-confirm"]').trigger('click')
    await flushPromises()

    expect(refundApi.resolveRefund).toHaveBeenCalledWith('9001',
      { refunded: true, note: '通道后台有 09-30 08:00 的退款记录' }, expect.anything())
  })

  it('offers only "refunded by hand" for a failed refund and links the after-sale to retry from', async () => {
    setMockRoute({ path: '/admin/commerce/refunds', query: { tab: 'failed' } })
    refundApi.fetchAdminRefunds.mockResolvedValue(pageOf([
      refund({ status: 'FAILED', failureReason: '支付通道未配置' }),
      refund({ id: '9002', status: 'FAILED', afterSaleId: null })
    ]))
    const wrapper = mount(RefundsPage, { global })
    await flushPromises()

    expect(refundApi.fetchAdminRefunds).toHaveBeenCalledWith({ status: 'FAILED', page: 1, size: 20 }, expect.anything())
    expect(wrapper.find('[data-testid="admin-refunds-banner-failed"]').exists()).toBe(true)
    // 售后退款到售后里重新发起；没能入账的现金到「待退回的款项」里重新退
    expect(wrapper.get('[data-testid="admin-refunds-retry-link-9001"]').attributes('href')).toBe('/admin/commerce/after-sales?id=501')
    expect(wrapper.find('[data-testid="admin-refunds-to-due-9002"]').exists()).toBe(true)

    await wrapper.get('[data-testid="admin-refunds-resolve-9001"]').trigger('click')
    expect(wrapper.find('[data-testid="admin-refunds-conclusion-notRefunded"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="admin-refunds-conclusion-refunded"]').text()).toBe('已在通道后台人工退款')
  })

  it('keeps the dialog open when the money was refunded again later', async () => {
    const superseded = new ApiError(409, '这笔钱之后又发起过退款（RF2），不能再把这一笔记为已退', {
      code: 409,
      message: '这笔钱之后又发起过退款（RF2），不能再把这一笔记为已退',
      messageKey: 'commerce.refund.superseded',
      data: null
    }, 'api.commerce.resolveRefund')
    refundApi.resolveRefund.mockRejectedValue(superseded)
    const wrapper = mount(RefundsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-refunds-resolve-9001"]').trigger('click')
    await choose(wrapper, 'refunded')
    await typeInto(wrapper, 'admin-refunds-resolve-note', '通道后台手工退了')
    await wrapper.get('[data-testid="admin-refunds-resolve-confirm"]').trigger('click')
    await flushPromises()

    expect(feedback.error).toHaveBeenCalledWith(superseded)
    // 页面自己提示了，全局错误插件不再弹第二次
    expect(superseded.silent).toBe(true)
    expect(wrapper.find('[data-testid="admin-refunds-resolve-dialog"]').exists()).toBe(true)
    expect(refundApi.fetchAdminRefunds).toHaveBeenCalledTimes(1)
  })

  it('returns an unapplied payment only after confirming, and says when the outcome is unknown', async () => {
    refundApi.returnUnappliedPayment.mockResolvedValue(refund({ afterSaleId: null, status: 'UNKNOWN', payNo: 'PAY20260922002' }))
    const wrapper = mount(RefundsPage, { global })
    await flushPromises()

    await switchTab(wrapper, 2)
    expect(orderApi.fetchRefundsDue).toHaveBeenCalledWith({ page: 1, size: 20 }, expect.anything())
    expect(useRouter().replace).toHaveBeenLastCalledWith({ query: expect.objectContaining({ tab: 'due' }) })
    expect(wrapper.find('[data-testid="admin-refunds-banner-due"]').text()).toContain('每 5 分钟')

    const row = wrapper.get('[data-testid="admin-refunds-due-table"] tbody tr')
    expect(row.text()).toContain('PAY20260922002')
    expect(row.text()).toContain('¥12.50')
    expect(row.get('a[href="/admin/commerce/orders/43"]').text()).toBe('EU-43')

    await wrapper.get('[data-testid="admin-refunds-return-PAY20260922002"]').trigger('click')
    // 二次确认：先说清系统会自动退、手动只在自动失败且核对清楚之后用
    expect(refundApi.returnUnappliedPayment).not.toHaveBeenCalled()
    const warning = wrapper.get('[data-testid="admin-refunds-return-warning"]').text()
    expect(warning).toContain('自动退回')
    expect(warning).toContain('核实该笔款项尚未退回')

    await wrapper.get('[data-testid="admin-refunds-return-confirm"]').trigger('click')
    await flushPromises()

    expect(refundApi.returnUnappliedPayment).toHaveBeenCalledWith('PAY20260922002', expect.anything())
    expect(feedback.warning).toHaveBeenCalledWith('退款结果不明，已转入「结果不明」栏目，请前往支付通道后台核实后登记结果。')
    expect(orderApi.fetchRefundsDue).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-testid="admin-refunds-return-dialog"]').exists()).toBe(false)
  })

  it('clears a refund decision on logout and ignores its late completion', async () => {
    let resolve!: (value: Refund) => void
    refundApi.resolveRefund.mockReturnValue(new Promise(res => { resolve = res }))
    const wrapper = mount(RefundsPage, { global })
    await flushPromises()
    await wrapper.get('[data-testid="admin-refunds-resolve-9001"]').trigger('click')
    await choose(wrapper, 'refunded')
    await typeInto(wrapper, 'admin-refunds-resolve-note', '已核对支付通道')
    await wrapper.get('[data-testid="admin-refunds-resolve-confirm"]').trigger('click')
    useAuthSession().invalidateSession()
    resolve(refund({ status: 'SUCCEEDED' }))
    await flushPromises()
    expect(refundApi.resolveRefund.mock.calls[0]![2].signal.aborted).toBe(true)
    expect(wrapper.find('[data-testid="admin-refunds-resolve-dialog"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('RF20260930080000abcd1234')
    expect(feedback.success).not.toHaveBeenCalled()
    expect(refundApi.fetchAdminRefunds).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })
})
