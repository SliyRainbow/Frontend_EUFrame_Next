import { apiProblem } from '../fixtures/api-problem'
/**
 * 我的售后（列表 + 详情）。
 *
 * 钉住：列表写明这一步在等谁、期限、退多少，整卡点进详情；取不到时给重试。
 * 详情：每个状态下按钮的出没只跟着 model 的判定（撤回、申请平台介入、寄回）；期限说明与按钮对得上
 * （介入期限过了不再说「可在某时前申请」）；店主的答复标明作者；寄回地址可一键复制、寄回表单两项必填；
 * 撤回与申请介入都要二次确认，做完整单重拉；退款记录不给通道的失败原因；后端说页面过时（409）时重拉。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { navigateTo, resetNuxtImportMocks, setMockRoute } from '#imports'
import AfterSalesPage from '../../app/pages/account/after-sales/index.vue'
import AfterSaleDetailPage from '../../app/pages/account/after-sales/[id].vue'
import { ApiError } from '../../app/services/http'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import type { AfterSale, AfterSaleDetail, AfterSaleEvent, Refund } from '../../app/features/commerce/model/afterSale'

const afterSaleApi = vi.hoisted(() => ({
  fetchMyAfterSales: vi.fn(),
  fetchMyAfterSale: vi.fn(),
  withdrawAfterSale: vi.fn(),
  escalateAfterSale: vi.fn(),
  shipAfterSaleReturn: vi.fn()
}))
// 只替换发请求的函数；isAfterSaleConflict 用真的，页面认错误的口径才算被测到
vi.mock('../../app/features/commerce/api/afterSale', async importOriginal => ({
  ...(await importOriginal<typeof import('../../app/features/commerce/api/afterSale')>()),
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

const FUTURE = '2099-01-01T00:00:00Z'
const PAST = '2020-01-01T00:00:00Z'

function afterSale(overrides: Partial<AfterSale> = {}): AfterSale {
  return {
    id: '5', orderId: '9', orderNo: '202610010001', buyerUserId: '21', merchantId: '11', merchantName: '周边小铺',
    type: 'REFUND_ONLY', status: 'REQUESTED', reason: '拍错了', resolutionNote: null, dueAt: FUTURE,
    returnReceiverName: null, returnReceiverPhone: null, returnReceiverAddress: null, returnCarrier: null,
    returnTrackingNo: null, returnShippedAt: null, paymentMethod: 'BALANCE', refundAmount: '79.8', refundPoints: 0,
    createdAt: '2026-10-01T08:00:00Z', closedAt: null, ...overrides
  }
}

function event(overrides: Partial<AfterSaleEvent> = {}): AfterSaleEvent {
  return { from: null, to: 'REQUESTED', actor: 'BUYER', actorId: '21', note: null, refundProgress: null, createdAt: '2026-10-01T08:00:00Z', ...overrides }
}

function refund(overrides: Partial<Refund> = {}): Refund {
  return {
    id: '3', refundNo: 'RF1', orderId: '9', orderNo: '202610010001', afterSaleId: '5', payNo: null,
    channelTradeNo: null, method: 'BALANCE', amount: '79.8', points: null, status: 'SUCCEEDED', failureReason: null,
    createdAt: '2026-10-02T08:00:00Z', finishedAt: '2026-10-02T08:00:01Z', ...overrides
  }
}

function detail(sale: AfterSale, timeline: AfterSaleEvent[] = [event()], refunds: Refund[] = []): AfterSaleDetail {
  return { afterSale: sale, timeline, refunds }
}

function pageOf(content: AfterSale[]) {
  return { content, totalElements: content.length, totalPages: 1, number: 0, size: 20 }
}

async function fill(wrapper: ReturnType<typeof mount>, testid: string, value: string) {
  const field = wrapper.get(`[data-testid="${testid}"]`)
  ;(field.element as HTMLInputElement).value = value
  await field.trigger('input')
}

describe('AccountAfterSalesPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const mock of Object.values(afterSaleApi)) mock.mockReset()
  })

  it('does not restore private requests from a list finishing after logout', async () => {
    let finish!: (value: ReturnType<typeof pageOf>) => void
    afterSaleApi.fetchMyAfterSales.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
    const wrapper = mount(AfterSalesPage, { global })
    useAuthSession().invalidateSession()
    finish(pageOf([afterSale()]))
    await flushPromises()
    expect(wrapper.find('[data-testid="after-sales-card-5"]').exists()).toBe(false)
    expect(afterSaleApi.fetchMyAfterSales.mock.calls[0]![1].signal.aborted).toBe(true)
    wrapper.unmount()
  })

  it('lists each request with who it is waiting on, the deadline and the refund', async () => {
    afterSaleApi.fetchMyAfterSales.mockResolvedValue(pageOf([
      afterSale(),
      afterSale({ id: '4', status: 'REFUNDED', dueAt: null, paymentMethod: 'POINTS', refundAmount: null, refundPoints: 600 })
    ]))
    const wrapper = mount(AfterSalesPage, { global })
    await flushPromises()

    expect(afterSaleApi.fetchMyAfterSales).toHaveBeenCalledWith({ page: 1, size: 20 }, expect.anything())
    const card = wrapper.get('[data-testid="after-sales-card-5"]')
    expect(card.text()).toContain('订单号 202610010001')
    expect(card.text()).toContain('周边小铺')
    expect(card.text()).toContain('仅退款 · 拍错了')
    expect(card.text()).toContain('¥79.80')
    expect(wrapper.get('[data-testid="after-sales-status-5"]').text()).toBe('等待店主处理')
    expect(wrapper.get('[data-testid="after-sales-deadline-5"]').text()).toContain('逾期未处理将视为同意')
    expect(wrapper.get('[data-testid="after-sales-detail-5"]').attributes('href')).toBe('/account/after-sales/5')
    // 办完的没有期限
    expect(wrapper.find('[data-testid="after-sales-deadline-4"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="after-sales-card-4"]').text()).toContain('600 积分')
  })

  it('says where to start when there are none', async () => {
    afterSaleApi.fetchMyAfterSales.mockResolvedValue(pageOf([]))
    const wrapper = mount(AfterSalesPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="empty-state-message"]').text()).toContain('在订单详情里点「申请售后」')
  })

  it('offers a retry when the list cannot be loaded', async () => {
    afterSaleApi.fetchMyAfterSales.mockRejectedValueOnce(new ApiError(500, 'boom', 'api.unavailable')).mockResolvedValue(pageOf([afterSale()]))
    const wrapper = mount(AfterSalesPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="after-sales-error"]').exists()).toBe(true)
    await wrapper.get('[data-testid="after-sales-retry"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="after-sales-card-5"]').exists()).toBe(true)
  })
})

describe('AccountAfterSaleDetailPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const mock of Object.values(afterSaleApi)) mock.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    setMockRoute({ params: { id: '5' }, path: '/account/after-sales/5' })
  })

  async function mountWith(value: AfterSaleDetail) {
    afterSaleApi.fetchMyAfterSale.mockResolvedValue(value)
    const wrapper = mount(AfterSaleDetailPage, { global })
    await flushPromises()
    return wrapper
  }

  it('does not reload or notify after a withdrawal crosses an account change', async () => {
    let finish!: (value: AfterSale) => void
    afterSaleApi.withdrawAfterSale.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
    const wrapper = await mountWith(detail(afterSale()))
    await wrapper.get('[data-testid="after-sale-detail-withdraw"]').trigger('click')
    await wrapper.get('[data-testid="after-sale-withdraw-confirm"]').trigger('click')
    useAuthSession().invalidateSession()
    finish(afterSale({ status: 'WITHDRAWN' }))
    await flushPromises()
    expect(afterSaleApi.fetchMyAfterSale).toHaveBeenCalledTimes(1)
    expect(feedback.success).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="after-sale-detail-reason"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('shows a fresh request: whom it waits on, the deadline, the refund and the request itself', async () => {
    const wrapper = await mountWith(detail(afterSale()))

    expect(afterSaleApi.fetchMyAfterSale).toHaveBeenCalledWith('5', expect.anything())
    expect(wrapper.get('[data-testid="after-sale-detail-status"]').text()).toBe('等待店主处理')
    expect(wrapper.get('[data-testid="after-sale-detail-deadline"]').text()).toContain('逾期未处理将视为同意')
    expect(wrapper.get('[data-testid="after-sale-detail-refund-value"]').text()).toBe('¥79.80')
    expect(wrapper.get('[data-testid="after-sale-detail-refund-route"]').text()).toBe('退回 ¥79.80 到你的余额')
    expect(wrapper.get('[data-testid="after-sale-detail-reason"]').text()).toBe('拍错了')
    expect(wrapper.get('[data-testid="after-sale-detail-order"]').attributes('href')).toBe('/account/orders/9')
    // 刚申请：能撤回，不能申请介入，也不用寄回
    expect(wrapper.find('[data-testid="after-sale-detail-withdraw"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="after-sale-detail-escalate"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="after-sale-detail-ship-return"]').exists()).toBe(false)
  })

  it('withdraws only after a second confirmation, then reloads', async () => {
    afterSaleApi.withdrawAfterSale.mockResolvedValue(afterSale({ status: 'WITHDRAWN' }))
    const wrapper = await mountWith(detail(afterSale()))

    await wrapper.get('[data-testid="after-sale-detail-withdraw"]').trigger('click')
    expect(afterSaleApi.withdrawAfterSale).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="after-sale-withdraw-dialog"]').text()).toContain('每张订单最多申请 3 次')

    afterSaleApi.fetchMyAfterSale.mockResolvedValue(detail(afterSale({ status: 'WITHDRAWN', dueAt: null })))
    await wrapper.get('[data-testid="after-sale-withdraw-confirm"]').trigger('click')
    await flushPromises()

    expect(afterSaleApi.withdrawAfterSale).toHaveBeenCalledWith('5', expect.anything())
    expect(feedback.success).toHaveBeenCalledWith('已撤回售后申请')
    expect(afterSaleApi.fetchMyAfterSale).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-testid="after-sale-withdraw-dialog"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="after-sale-detail-status"]').text()).toBe('已撤回')
    expect(wrapper.find('[data-testid="after-sale-detail-withdraw"]').exists()).toBe(false)
  })

  it('shows the shop\'s refusal and lets the buyer ask the platform before the deadline', async () => {
    afterSaleApi.escalateAfterSale.mockResolvedValue(afterSale({ status: 'ESCALATED' }))
    const rejected = afterSale({ status: 'REJECTED', resolutionNote: '商品已拆封，不影响二次销售的才能退' })
    const wrapper = await mountWith(detail(rejected, [
      event(),
      event({ from: 'REQUESTED', to: 'REJECTED', actor: 'MERCHANT', actorId: '11', note: '商品已拆封，不影响二次销售的才能退' })
    ]))

    const resolution = wrapper.get('[data-testid="after-sale-detail-resolution"]')
    expect(resolution.text()).toContain('店主的答复')
    expect(resolution.text()).toContain('商品已拆封')
    expect(wrapper.get('[data-testid="after-sale-detail-deadline"]').text()).toContain('申请平台介入')
    // 答复已经单独摆出来了，时间线里不再写一遍
    expect(wrapper.findAll('[data-testid="after-sale-event-note"]')).toHaveLength(0)

    await wrapper.get('[data-testid="after-sale-detail-escalate"]').trigger('click')
    expect(wrapper.get('[data-testid="after-sale-escalate-dialog"]').text()).toContain('平台会查看订单记录')
    await wrapper.get('[data-testid="after-sale-escalate-confirm"]').trigger('click')
    await flushPromises()

    expect(afterSaleApi.escalateAfterSale).toHaveBeenCalledWith('5', expect.anything())
    expect(afterSaleApi.fetchMyAfterSale).toHaveBeenCalledTimes(2)
  })

  it('stops offering the platform once the deadline has passed, and says so', async () => {
    const wrapper = await mountWith(detail(afterSale({ status: 'REJECTED', dueAt: PAST, resolutionNote: '不支持' })))

    expect(wrapper.find('[data-testid="after-sale-detail-escalate"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="after-sale-detail-deadline"]').text()).toBe('申请平台介入的期限已过，这次售后即将关闭。')
  })

  it('shows where to send a return, copies it in one go, and records the shipment', async () => {
    const writeText = vi.fn(async () => undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    afterSaleApi.shipAfterSaleReturn.mockResolvedValue(afterSale({ status: 'RETURN_SHIPPED' }))
    const wrapper = await mountWith(detail(afterSale({
      type: 'RETURN_AND_REFUND', status: 'AWAITING_RETURN',
      returnReceiverName: '夜流', returnReceiverPhone: '13800000000', returnReceiverAddress: '浙江省杭州市西湖区文三路 100 号'
    })))

    expect(wrapper.get('[data-testid="after-sale-detail-return-address"]').text()).toContain('浙江省杭州市西湖区文三路 100 号')
    expect(wrapper.get('[data-testid="after-sale-detail-deadline"]').text()).toContain('逾期售后将关闭')
    // 还没寄出：仍可撤回
    expect(wrapper.find('[data-testid="after-sale-detail-withdraw"]').exists()).toBe(true)

    await wrapper.get('[data-testid="after-sale-detail-copy-address"]').trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith('夜流 13800000000 浙江省杭州市西湖区文三路 100 号')
    expect(feedback.success).toHaveBeenCalledWith('收件信息已复制')

    // 承运商与运单号都要填：只给单号，店主不知道去哪查
    expect(wrapper.get('[data-testid="after-sale-detail-return-submit"]').attributes('disabled')).toBeDefined()
    await fill(wrapper, 'after-sale-detail-return-carrier', ' 顺丰速运 ')
    expect(wrapper.get('[data-testid="after-sale-detail-return-submit"]').attributes('disabled')).toBeDefined()
    await fill(wrapper, 'after-sale-detail-return-tracking-no', 'SF123 ')
    await wrapper.get('[data-testid="after-sale-detail-ship-return"] form').trigger('submit')
    await flushPromises()

    expect(afterSaleApi.shipAfterSaleReturn).toHaveBeenCalledWith('5', { carrier: '顺丰速运', trackingNo: 'SF123' }, expect.anything())
    expect(feedback.success).toHaveBeenCalledWith('寄回信息已提交')
  })

  it('shows the parcel once it is on its way back, with nothing left to withdraw', async () => {
    const wrapper = await mountWith(detail(afterSale({
      type: 'RETURN_AND_REFUND', status: 'RETURN_SHIPPED', returnReceiverName: '夜流', returnReceiverPhone: '13800000000',
      returnReceiverAddress: '浙江省杭州市西湖区文三路 100 号', returnCarrier: '顺丰速运', returnTrackingNo: 'SF123',
      returnShippedAt: '2026-10-02T08:00:00Z'
    }), [event(), event({ from: 'AWAITING_RETURN', to: 'RETURN_SHIPPED', note: '顺丰速运 SF123' })]))

    expect(wrapper.get('[data-testid="after-sale-detail-return-shipment"]').text()).toContain('顺丰速运 SF123')
    expect(wrapper.get('[data-testid="after-sale-detail-deadline"]').text()).toContain('视为已经收到并退款')
    expect(wrapper.find('[data-testid="after-sale-detail-withdraw"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="after-sale-detail-ship-return"]').exists()).toBe(false)
    // 运单号已经单独摆出来了
    expect(wrapper.findAll('[data-testid="after-sale-event-note"]')).toHaveLength(0)
  })

  it('lists refunds without the provider\'s failure reason', async () => {
    const wrapper = await mountWith(detail(afterSale({ status: 'REFUNDING', dueAt: null, paymentMethod: 'CASH' }), [event()], [
      refund({ id: '7', method: 'CASH', status: 'FAILED', failureReason: '通道余额不足', finishedAt: null })
    ]))

    expect(wrapper.get('[data-testid="after-sale-refund-status-7"]').text()).toBe('没退成')
    expect(wrapper.get('[data-testid="after-sale-refund-problem-7"]').text()).toContain('平台正在处理')
    expect(wrapper.text()).not.toContain('通道余额不足')
    expect(wrapper.find('[data-testid="after-sale-detail-deadline"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="after-sale-detail-withdraw"]').exists()).toBe(false)
  })

  it('reloads instead of acting on a stale screen when the server says the request moved on', async () => {
    afterSaleApi.withdrawAfterSale.mockRejectedValue(new ApiError(409, '当前状态的售后不能撤回', 'commerce.after_sale.invalid_transition', apiProblem(409, 'commerce.after_sale.invalid_transition', '当前状态的售后不能撤回')))
    const wrapper = await mountWith(detail(afterSale()))
    afterSaleApi.fetchMyAfterSale.mockResolvedValue(detail(afterSale({ status: 'REFUNDING', dueAt: null })))

    await wrapper.get('[data-testid="after-sale-detail-withdraw"]').trigger('click')
    await wrapper.get('[data-testid="after-sale-withdraw-confirm"]').trigger('click')
    await flushPromises()

    expect(afterSaleApi.fetchMyAfterSale).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-testid="after-sale-withdraw-dialog"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="after-sale-detail-status"]').text()).toBe('退款中')
    expect(feedback.success).not.toHaveBeenCalled()
  })

  it('offers a retry when the request cannot be loaded', async () => {
    afterSaleApi.fetchMyAfterSale.mockRejectedValueOnce(new ApiError(404, 'not found', 'api.not_found')).mockResolvedValue(detail(afterSale()))
    const wrapper = mount(AfterSaleDetailPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="after-sale-detail-error"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="after-sale-detail-skeleton"]').exists()).toBe(false)
    await wrapper.get('[data-testid="after-sale-detail-retry"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="after-sale-detail-status"]').text()).toBe('等待店主处理')
  })

  it('submits escalation with optional rebuttal note and private evidence photos', async () => {
    afterSaleApi.escalateAfterSale.mockResolvedValue(afterSale({ status: 'ESCALATED' }))
    const rejected = afterSale({ status: 'REJECTED', resolutionNote: '商品已拆封' })
    const wrapper = await mountWith(detail(rejected, [
      event(),
      event({ from: 'REQUESTED', to: 'REJECTED', actor: 'MERCHANT', actorId: '11', note: '商品已拆封' })
    ]))

    expect(wrapper.findComponent({ name: 'AfterSaleEvidenceUploader' }).exists()).toBe(false)

    await wrapper.get('[data-testid="after-sale-detail-escalate"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    await fill(wrapper, 'after-sale-escalate-note', '  外盒到手时就已破裂  ')
    expect(wrapper.find('[data-testid="after-sale-escalate-evidence-uploader"]').exists()).toBe(true)
    const uploader = wrapper.findComponent({ name: 'AfterSaleEvidenceUploader' })
    expect(uploader.exists()).toBe(true)
    uploader.vm.$emit('update:modelValue', ['801', '802'])
    await flushPromises()

    await wrapper.get('[data-testid="after-sale-escalate-confirm"]').trigger('click')
    await flushPromises()

    expect(afterSaleApi.escalateAfterSale).toHaveBeenCalledWith(
      '5',
      { rebuttalNote: '外盒到手时就已破裂', evidenceAssetIds: ['801', '802'] },
      expect.anything()
    )
    expect(afterSaleApi.fetchMyAfterSale).toHaveBeenCalledTimes(2)
  })

  it('shows Contact Shop button even on settled requests and navigates with shop and order query params', async () => {
    const closed = afterSale({ status: 'CLOSED', merchantId: '11', orderId: '9' })
    const wrapper = await mountWith(detail(closed))

    const button = wrapper.get('[data-testid="after-sale-detail-contact-shop"]')
    expect(button.text()).toContain('联系店铺')
    await button.trigger('click')
    expect(navigateTo).toHaveBeenCalledWith('/messages?shop=11&order=9')
  })
})
