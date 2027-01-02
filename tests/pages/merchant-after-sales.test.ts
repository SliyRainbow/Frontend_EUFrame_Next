import { apiProblem } from '../fixtures/api-problem'
/**
 * 商户平台的售后（列表 + 详情）。
 *
 * 钉住：列表默认落在「待答复」、筛选走服务端、两个待办栏带数量（与侧栏角标同一份计数）、
 * 要动手的给「去处理」；详情的操作只跟着 model 的判定与工作台的 canFulfilOrders（暂停的店照样答复，
 * 关闭的店只能看）；同意、拒绝、确认收货都先说清后果，拒绝必须写原因；同意退货时没设退货地址就地说明
 * 并给去设置的链接；做完整单重拉、刷新待办角标；后端说页面过时（409）时重拉。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import MerchantAfterSalesPage from '../../app/pages/merchant/after-sales/index.vue'
import MerchantAfterSaleDetailPage from '../../app/pages/merchant/after-sales/[id].vue'
import { useMerchantAfterSaleSummary } from '../../app/composables/commerce/useMerchantAfterSaleSummary'
import { useMerchantWorkspace } from '../../app/composables/commerce/useMerchantWorkspace'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import { ApiError } from '../../app/services/http'
import type { AfterSale, AfterSaleDetail, AfterSaleEvent } from '../../app/features/commerce/model/afterSale'
import type { MerchantWorkspace } from '../../app/features/commerce/model/merchantWorkspace'

const api = vi.hoisted(() => ({
  fetchMerchantAfterSales: vi.fn(),
  fetchMerchantAfterSale: vi.fn(),
  approveAfterSale: vi.fn(),
  rejectAfterSale: vi.fn(),
  receiveAfterSaleReturn: vi.fn()
}))
// 只替换发请求的函数；isReturnAddressMissingError 用真的，页面认错误的口径才算被测到
vi.mock('../../app/features/commerce/api/merchantAfterSale', async importOriginal => ({
  ...(await importOriginal<typeof import('../../app/features/commerce/api/merchantAfterSale')>()),
  ...api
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

function afterSale(overrides: Partial<AfterSale> = {}): AfterSale {
  return {
    id: '5', orderId: '9', orderNo: '202610010001', buyerUserId: '21', merchantId: '11', merchantName: '周边小铺',
    type: 'REFUND_ONLY', status: 'REQUESTED', reason: '拍错了', resolutionNote: null, dueAt: '2099-01-01T00:00:00Z',
    returnReceiverName: null, returnReceiverPhone: null, returnReceiverAddress: null, returnCarrier: null,
    returnTrackingNo: null, returnShippedAt: null, paymentMethod: 'BALANCE', refundAmount: '79.8', refundPoints: 0,
    createdAt: '2026-10-01T08:00:00Z', closedAt: null, ...overrides
  }
}

function detail(sale: AfterSale, timeline: AfterSaleEvent[] = []): AfterSaleDetail {
  return {
    afterSale: sale,
    timeline: [{ from: null, to: 'REQUESTED', actor: 'BUYER', actorId: '21', note: null, refundProgress: null, createdAt: '2026-10-01T08:00:00Z' }, ...timeline],
    refunds: []
  }
}

function pageOf(content: AfterSale[], totalElements = content.length) {
  return { content, totalElements, totalPages: 1, number: 0, size: 20 }
}

function shop(overrides: Partial<MerchantWorkspace>): MerchantWorkspace {
  return {
    merchantId: '11', displayName: '周边小铺', summary: null, logoUrl: null, avatarUrl: null,
    status: 'ACTIVE', tierCode: 'STANDARD', active: true, canFulfilOrders: true, ...overrides
  }
}

/** 列表与角标走同一个接口：size=1 的是角标在数「有几张」，其余是列表本身。 */
function serveList(list: AfterSale[], counts: { REQUESTED: number, RETURN_SHIPPED: number } = { REQUESTED: 2, RETURN_SHIPPED: 1 }) {
  api.fetchMerchantAfterSales.mockImplementation(async (params: { status?: string | null, size: number }) =>
    params.size === 1
      ? pageOf([], counts[params.status as 'REQUESTED' | 'RETURN_SHIPPED'] ?? 0)
      : pageOf(list))
}

function listCalls() {
  return api.fetchMerchantAfterSales.mock.calls.filter(([params]) => params.size !== 1).map(([params]) => params)
}

describe('MerchantAfterSalesPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    useMerchantWorkspace().reset()
    useMerchantAfterSaleSummary().reset()
    for (const mock of Object.values(api)) mock.mockReset()
    setMockRoute({ path: '/merchant/after-sales', query: {} })
  })

  it('opens on the requests waiting for an answer, with counts on the to-do tabs', async () => {
    serveList([afterSale()])
    const wrapper = mount(MerchantAfterSalesPage, { global })
    await flushPromises()

    expect(listCalls()).toEqual([{ status: 'REQUESTED', page: 1, size: 20 }])
    expect(wrapper.get('[data-testid="merchant-after-sales-filter-requested"]').attributes('label')).toBe('待答复（2）')
    expect(wrapper.get('[data-testid="merchant-after-sales-filter-return_shipped"]').attributes('label')).toBe('待确认收货（1）')
    expect(wrapper.get('[data-testid="merchant-after-sales-filter-all"]').attributes('label')).toBe('全部')

    const card = wrapper.get('[data-testid="merchant-after-sale-5"]')
    expect(card.text()).toContain('202610010001')
    expect(card.text()).toContain('买家说明：拍错了')
    expect(card.text()).toContain('¥79.80')
    expect(wrapper.get('[data-testid="merchant-after-sale-status-5"]').text()).toBe('待答复')
    expect(wrapper.get('[data-testid="merchant-after-sale-deadline-5"]').text()).toContain('逾期未答复将视为同意')
    const open = wrapper.get('[data-testid="merchant-after-sale-open-5"]')
    expect(open.text()).toBe('去处理')
    expect(open.attributes('href')).toBe('/merchant/after-sales/5')
  })

  it('filters on the server and drops the status for "all"', async () => {
    serveList([afterSale({ status: 'REFUNDED', dueAt: null })])
    const wrapper = mount(MerchantAfterSalesPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="merchant-after-sales-filter-all"]').trigger('click')
    await flushPromises()

    expect(listCalls().at(-1)).toEqual({ status: null, page: 1, size: 20 })
    // 办完了的不用再动手
    expect(wrapper.get('[data-testid="merchant-after-sale-open-5"]').text()).toBe('查看')
  })

  it('lands on the tab a link asked for', async () => {
    serveList([])
    setMockRoute({ path: '/merchant/after-sales', query: { status: 'return_shipped' } })
    const wrapper = mount(MerchantAfterSalesPage, { global })
    await flushPromises()

    expect(listCalls()).toEqual([{ status: 'RETURN_SHIPPED', page: 1, size: 20 }])
    expect(wrapper.get('[data-testid="merchant-after-sales-empty"]').classes()).toContain('ui-empty-state--plain')
    expect(wrapper.get('[data-testid="empty-state-message"]').text()).toBe('没有等你确认收货的退货。')
  })

  it('only offers to view when the shop is closed', async () => {
    useMerchantWorkspace().workspace.value = shop({ status: 'CLOSED', active: false, canFulfilOrders: false })
    serveList([afterSale()])
    const wrapper = mount(MerchantAfterSalesPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="merchant-after-sale-open-5"]').text()).toBe('查看')
    expect(wrapper.get('[data-testid="merchant-suspended-notice"]').attributes('data-restriction')).toBe('closed')
  })
})

describe('MerchantAfterSaleDetailPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    useMerchantWorkspace().reset()
    useMerchantAfterSaleSummary().reset()
    for (const mock of Object.values(api)) mock.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    serveList([])
    setMockRoute({ path: '/merchant/after-sales/5', params: { id: '5' } })
  })

  async function mountWith(value: AfterSaleDetail) {
    api.fetchMerchantAfterSale.mockResolvedValue(value)
    const wrapper = mount(MerchantAfterSaleDetailPage, { global })
    await flushPromises()
    return wrapper
  }

  it('shows what the buyer wants and links back to the order', async () => {
    const wrapper = await mountWith(detail(afterSale()))

    expect(api.fetchMerchantAfterSale).toHaveBeenCalledWith('5', expect.anything())
    expect(wrapper.get('[data-testid="merchant-after-sale-status"]').text()).toBe('待答复')
    expect(wrapper.get('[data-testid="merchant-after-sale-order"]').attributes('href')).toBe('/merchant/orders?orderId=9')
    expect(wrapper.get('[data-testid="merchant-after-sale-reason"]').text()).toBe('拍错了')
    expect(wrapper.get('[data-testid="merchant-after-sale-refund-value"]').text()).toBe('¥79.80')
    expect(wrapper.get('[data-testid="merchant-after-sale-refund"]').text()).toContain('退回买家的余额')
    expect(wrapper.get('[data-testid="merchant-after-sale-deadline"]').text()).toContain('逾期未答复将视为同意')
    expect(wrapper.find('[data-testid="merchant-after-sale-approve"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="merchant-after-sale-reject"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="merchant-after-sale-receive"]').exists()).toBe(false)
  })

  it('warns that agreeing to a refund pays the buyer back right away, then reloads and refreshes the badge', async () => {
    api.approveAfterSale.mockResolvedValue(afterSale({ status: 'REFUNDING' }))
    const wrapper = await mountWith(detail(afterSale()))

    await wrapper.get('[data-testid="merchant-after-sale-approve"]').trigger('click')
    expect(api.approveAfterSale).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="merchant-after-sale-approve-dialog"]').text())
      .toContain('同意后将立即原路退款给买家：¥79.80（退回买家的余额）')

    api.fetchMerchantAfterSale.mockResolvedValue(detail(afterSale({ status: 'REFUNDING', dueAt: null })))
    await wrapper.get('[data-testid="merchant-after-sale-approve-confirm"]').trigger('click')
    await flushPromises()

    expect(api.approveAfterSale).toHaveBeenCalledWith('5', expect.anything())
    expect(feedback.success).toHaveBeenCalledWith('已同意这次售后')
    expect(api.fetchMerchantAfterSale).toHaveBeenCalledTimes(2)
    // 侧栏的待办角标跟着刷新
    expect(api.fetchMerchantAfterSales).toHaveBeenCalledWith({ status: 'REQUESTED', page: 1, size: 1 }, expect.anything())
    expect(wrapper.find('[data-testid="merchant-after-sale-approve"]').exists()).toBe(false)
  })

  it('explains that agreeing to a return hands the buyer the return address', async () => {
    const wrapper = await mountWith(detail(afterSale({ type: 'RETURN_AND_REFUND' })))

    await wrapper.get('[data-testid="merchant-after-sale-approve"]').trigger('click')
    expect(wrapper.get('[data-testid="merchant-after-sale-approve-dialog"]').text()).toContain('买家会看到你的退货地址并把商品寄回')
  })

  it('points the shop to its settings when it has no return address yet', async () => {
    const missing = new ApiError(409, '请先在售后设置里填写退货地址', 'commerce.after_sale.return_address_missing', apiProblem(409, 'commerce.after_sale.return_address_missing', '请先在售后设置里填写退货地址'))
    api.approveAfterSale.mockRejectedValue(missing)
    const wrapper = await mountWith(detail(afterSale({ type: 'RETURN_AND_REFUND' })))

    await wrapper.get('[data-testid="merchant-after-sale-approve"]').trigger('click')
    await wrapper.get('[data-testid="merchant-after-sale-approve-confirm"]').trigger('click')
    await flushPromises()

    const alert = wrapper.get('[data-testid="merchant-after-sale-address-missing"]')
    expect(alert.text()).toContain('还没有设置退货地址')
    expect(wrapper.get('[data-testid="merchant-after-sale-go-settings"]').attributes('href')).toBe('/merchant/settings#return-address')
    // 页面自己说了，就不再让全局钩子弹一条后端原话
    expect(missing.silent).toBe(true)
    expect(wrapper.find('[data-testid="merchant-after-sale-approve-dialog"]').exists()).toBe(false)
  })

  it('needs a reason to decline and tells the shop the buyer can go to the platform', async () => {
    api.rejectAfterSale.mockResolvedValue(afterSale({ status: 'REJECTED' }))
    const wrapper = await mountWith(detail(afterSale()))

    await wrapper.get('[data-testid="merchant-after-sale-reject"]').trigger('click')
    const dialog = wrapper.get('[data-testid="merchant-after-sale-reject-dialog"]')
    expect(dialog.text()).toContain('7 天内申请平台介入')
    expect(wrapper.get('[data-testid="merchant-after-sale-reject-confirm"]').attributes('disabled')).toBeDefined()

    const note = wrapper.get('[data-testid="merchant-after-sale-reject-note"]')
    ;(note.element as HTMLInputElement).value = '  商品已拆封  '
    await note.trigger('input')
    await wrapper.get('[data-testid="merchant-after-sale-reject-confirm"]').trigger('click')
    await flushPromises()

    expect(api.rejectAfterSale).toHaveBeenCalledWith('5', '商品已拆封', expect.anything())
    expect(feedback.success).toHaveBeenCalledWith('已拒绝这次售后')
  })

  it('confirms a received return only after warning that the refund goes out at once', async () => {
    api.receiveAfterSaleReturn.mockResolvedValue(afterSale({ status: 'REFUNDING' }))
    const wrapper = await mountWith(detail(afterSale({
      type: 'RETURN_AND_REFUND', status: 'RETURN_SHIPPED', paymentMethod: 'POINTS', refundAmount: null, refundPoints: 600,
      returnReceiverName: '夜流', returnReceiverPhone: '13800000000', returnReceiverAddress: '浙江省杭州市西湖区文三路 100 号',
      returnCarrier: '顺丰速运', returnTrackingNo: 'SF123', returnShippedAt: '2026-10-02T08:00:00Z'
    })))

    expect(wrapper.find('[data-testid="merchant-after-sale-approve"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="merchant-after-sale-return"]').text()).toContain('浙江省杭州市西湖区文三路 100 号')
    expect(wrapper.get('[data-testid="merchant-after-sale-return-shipment"]').text()).toContain('顺丰速运 SF123')

    await wrapper.get('[data-testid="merchant-after-sale-receive"]').trigger('click')
    expect(wrapper.get('[data-testid="merchant-after-sale-receive-dialog"]').text())
      .toContain('确认后将立即原路退款给买家：600 积分（退回买家的积分账户）')
    await wrapper.get('[data-testid="merchant-after-sale-receive-confirm"]').trigger('click')
    await flushPromises()

    expect(api.receiveAfterSaleReturn).toHaveBeenCalledWith('5', expect.anything())
  })

  it('still lets a suspended shop answer, but leaves a closed shop read-only', async () => {
    useMerchantWorkspace().workspace.value = shop({ status: 'SUSPENDED', active: false, canFulfilOrders: true })
    const suspended = await mountWith(detail(afterSale()))
    expect(suspended.find('[data-testid="merchant-after-sale-approve"]').exists()).toBe(true)
    expect(suspended.get('[data-testid="merchant-suspended-notice"]').text()).toContain('售后申请也要照常答复')

    useMerchantWorkspace().workspace.value = shop({ status: 'CLOSED', active: false, canFulfilOrders: false })
    const closed = await mountWith(detail(afterSale()))
    expect(closed.find('[data-testid="merchant-after-sale-approve"]').exists()).toBe(false)
    expect(closed.find('[data-testid="merchant-after-sale-reject"]').exists()).toBe(false)
  })

  it('offers nothing while the platform decides', async () => {
    const wrapper = await mountWith(detail(afterSale({ status: 'ESCALATED', dueAt: null, resolutionNote: '商品已拆封' }), [
      { from: 'REQUESTED', to: 'REJECTED', actor: 'MERCHANT', actorId: '11', note: '商品已拆封', refundProgress: null, createdAt: '2026-10-02T08:00:00Z' },
      { from: 'REJECTED', to: 'ESCALATED', actor: 'BUYER', actorId: '21', note: null, refundProgress: null, createdAt: '2026-10-03T08:00:00Z' }
    ]))

    expect(wrapper.find('[data-testid="merchant-after-sale-approve"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="merchant-after-sale-receive"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('等平台裁定')
    expect(wrapper.get('[data-testid="merchant-after-sale-resolution"]').text()).toContain('店主的答复')
  })

  it('reloads instead of acting on a stale screen', async () => {
    api.approveAfterSale.mockRejectedValue(new ApiError(409, '当前状态的售后不能同意', 'commerce.after_sale.invalid_transition', apiProblem(409, 'commerce.after_sale.invalid_transition', '当前状态的售后不能同意')))
    const wrapper = await mountWith(detail(afterSale()))
    api.fetchMerchantAfterSale.mockResolvedValue(detail(afterSale({ status: 'WITHDRAWN', dueAt: null })))

    await wrapper.get('[data-testid="merchant-after-sale-approve"]').trigger('click')
    await wrapper.get('[data-testid="merchant-after-sale-approve-confirm"]').trigger('click')
    await flushPromises()

    expect(api.fetchMerchantAfterSale).toHaveBeenCalledTimes(2)
    expect(wrapper.get('[data-testid="merchant-after-sale-status"]').text()).toBe('买家已撤回')
    expect(wrapper.find('[data-testid="merchant-after-sale-approve"]').exists()).toBe(false)
  })

  it('offers a retry when the request cannot be loaded', async () => {
    api.fetchMerchantAfterSale.mockRejectedValueOnce(new Error('boom')).mockResolvedValue(detail(afterSale()))
    const wrapper = mount(MerchantAfterSaleDetailPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="merchant-after-sale-detail-skeleton"]').exists()).toBe(false)
    await wrapper.get('[data-testid="merchant-after-sale-detail-retry"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="merchant-after-sale-status"]').text()).toBe('待答复')
  })

  it('does not restore a private detail from a read completing after logout', async () => {
    let finish!: (value: AfterSaleDetail) => void
    api.fetchMerchantAfterSale.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
    const wrapper = mount(MerchantAfterSaleDetailPage, { global })
    useAuthSession().invalidateSession()
    finish(detail(afterSale()))
    await flushPromises()
    expect(wrapper.find('[data-testid="merchant-after-sale-reason"]').exists()).toBe(false)
    expect(api.fetchMerchantAfterSale.mock.calls[0]![1].signal.aborted).toBe(true)
    wrapper.unmount()
  })

  it('does not reload or report an approval from a previous account', async () => {
    let finish!: (value: AfterSale) => void
    api.approveAfterSale.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
    const wrapper = await mountWith(detail(afterSale()))
    await wrapper.get('[data-testid="merchant-after-sale-approve"]').trigger('click')
    await wrapper.get('[data-testid="merchant-after-sale-approve-confirm"]').trigger('click')
    useAuthSession().invalidateSession()
    finish(afterSale({ status: 'REFUNDING' }))
    await flushPromises()
    expect(feedback.success).not.toHaveBeenCalled()
    expect(api.fetchMerchantAfterSale).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[data-testid="merchant-after-sale-reason"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('submits merchant counter-evidence photos alongside the rejection note', async () => {
    api.rejectAfterSale.mockResolvedValue(afterSale({ status: 'REJECTED' }))
    const wrapper = await mountWith(detail(afterSale()))

    expect(wrapper.findComponent({ name: 'AfterSaleEvidenceUploader' }).exists()).toBe(false)

    await wrapper.get('[data-testid="merchant-after-sale-reject"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    const note = wrapper.get('[data-testid="merchant-after-sale-reject-note"]')
    ;(note.element as HTMLInputElement).value = '发货打包视频截图完好'
    await note.trigger('input')

    expect(wrapper.find('[data-testid="merchant-after-sale-reject-evidence-uploader"]').exists()).toBe(true)
    const uploader = wrapper.findComponent({ name: 'AfterSaleEvidenceUploader' })
    expect(uploader.exists()).toBe(true)
    uploader.vm.$emit('update:modelValue', ['901', '902'])
    await flushPromises()

    await wrapper.get('[data-testid="merchant-after-sale-reject-confirm"]').trigger('click')
    await flushPromises()

    expect(api.rejectAfterSale).toHaveBeenCalledWith('5', '发货打包视频截图完好', ['901', '902'], expect.anything())
    expect(feedback.success).toHaveBeenCalledWith('已拒绝这次售后')
  })
})
