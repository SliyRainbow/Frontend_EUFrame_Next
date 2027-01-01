/**
 * 售后裁定台。
 *
 * 钉住：默认看待平台裁定的、换栏从第一页查并写进地址栏；地址栏带 id 直接打开那张售后；
 * 详情里看得到订单链接、买家的申请原因、店主的拒绝理由（取自时间线）、退货与退款记录；
 * 只有待裁定的给「支持买家 / 驳回」，驳回必须写理由；只有之前每一笔都没退成才给「重新发起退款」，
 * 有一笔结果不明的指去退款核对台、不给重退；动作都先换成一步确认，成功后重拉列表与详情。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute, useRouter } from '#imports'
import AfterSalesPage from '../../app/pages/admin/commerce/after-sales.vue'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import type { AfterSale, AfterSaleDetail, Refund } from '../../app/features/commerce/model/afterSale'

const api = vi.hoisted(() => ({
  fetchAdminAfterSales: vi.fn(),
  fetchAdminAfterSale: vi.fn(),
  upholdAfterSale: vi.fn(),
  denyAfterSale: vi.fn(),
  retryAfterSaleRefund: vi.fn()
}))
vi.mock('../../app/features/commerce/api/afterSaleAdmin', () => api)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

// Teleport 打桩后弹层内容渲染在 wrapper 内，才能用 data-testid 查询
const global = {
  stubs: {
    ClientOnly: { template: '<slot />' },
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    Teleport: true
  }
}

function afterSale(overrides: Partial<AfterSale> = {}): AfterSale {
  return {
    id: '501',
    orderId: '42',
    orderNo: 'EU20260922001',
    buyerUserId: '21',
    merchantId: '11',
    merchantName: '夜流的小铺',
    type: 'REFUND_ONLY',
    status: 'ESCALATED',
    reason: '一周了还没发货',
    resolutionNote: '已经发货了，单号见订单',
    dueAt: null,
    returnReceiverName: null,
    returnReceiverPhone: null,
    returnReceiverAddress: null,
    returnCarrier: null,
    returnTrackingNo: null,
    returnShippedAt: null,
    paymentMethod: 'CASH',
    refundAmount: '39.9',
    refundPoints: 0,
    createdAt: '2026-09-28T08:00:00Z',
    closedAt: null,
    ...overrides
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
    status: 'FAILED',
    failureReason: '支付通道未配置',
    createdAt: '2026-09-30T08:00:00Z',
    finishedAt: '2026-09-30T08:00:01Z',
    ...overrides
  }
}

function detailOf(sale: AfterSale, refunds: Refund[] = []): AfterSaleDetail {
  return {
    afterSale: sale,
    timeline: [
      { from: null, to: 'REQUESTED', actor: 'BUYER', actorId: '7', note: '一周了还没发货', refundProgress: null, createdAt: '2026-09-28T08:00:00Z' },
      { from: 'REQUESTED', to: 'REJECTED', actor: 'MERCHANT', actorId: '3', note: '已经发货了，单号见订单', refundProgress: null, createdAt: '2026-09-28T09:00:00Z' },
      { from: 'REJECTED', to: 'ESCALATED', actor: 'BUYER', actorId: '7', note: null, refundProgress: null, createdAt: '2026-09-28T10:00:00Z' }
    ],
    refunds
  }
}

function pageOf(content: AfterSale[]) {
  return { content, totalElements: content.length, totalPages: content.length ? 1 : 0, number: 0, size: 20 }
}

beforeEach(() => {
  resetNuxtImportMocks()
  for (const mock of Object.values(api)) mock.mockReset()
  for (const spy of Object.values(feedback)) spy.mockClear()
  useAuthSession().currentUser.value = { id: '10', username: 'review-admin', nickname: '管理员', avatar: '', role: 'ADMIN' }
  useRouter().replace.mockImplementation(async (target: unknown) => {
    const query = (target as { query?: Record<string, string | string[] | undefined> }).query
    if (query) setMockRoute({ query: Object.fromEntries(Object.entries(query).filter((entry): entry is [string, string | string[]] => entry[1] !== undefined)) })
  })
  api.fetchAdminAfterSales.mockResolvedValue(pageOf([
    afterSale(),
    afterSale({ id: '502', orderId: '43', orderNo: 'EU20260922002', paymentMethod: 'POINTS', refundAmount: null, refundPoints: 300, status: 'REFUNDING' })
  ]))
})

async function typeInto(wrapper: ReturnType<typeof mount>, testid: string, value: string) {
  const field = wrapper.get(`[data-testid="${testid}"]`)
  ;(field.element as HTMLInputElement).value = value
  await field.trigger('input')
}

async function settleAsyncDetail() {
  await vi.dynamicImportSettled()
  await flushPromises()
}

async function openFromAddressBar(detail: AfterSaleDetail) {
  setMockRoute({ path: '/admin/commerce/after-sales', query: { id: detail.afterSale.id } })
  api.fetchAdminAfterSale.mockResolvedValue(detail)
  const wrapper = mount(AfterSalesPage, { global })
  await settleAsyncDetail()
  return wrapper
}

it('can retry a failed detail request from the open dialog', async () => {
  setMockRoute({ path: '/admin/commerce/after-sales', query: { id: '501' } })
  api.fetchAdminAfterSales.mockResolvedValue(pageOf([]))
  api.fetchAdminAfterSale.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(detailOf(afterSale()))
  const wrapper = mount(AfterSalesPage, { global })
  await settleAsyncDetail()
  await wrapper.get('[data-testid="admin-after-sale-load-retry"]').trigger('click')
  await flushPromises()
  expect(wrapper.find('[data-testid="admin-after-sale-view"]').exists()).toBe(true)
  wrapper.unmount()
})

it('does not finish an old platform decision in a new session', async () => {
  api.fetchAdminAfterSales.mockResolvedValue(pageOf([]))
  const wrapper = await openFromAddressBar(detailOf(afterSale()))
  let finish!: (value: AfterSale) => void
  api.upholdAfterSale.mockReturnValue(new Promise((resolve) => { finish = resolve }))
  await wrapper.get('[data-testid="admin-after-sale-uphold"]').trigger('click')
  await wrapper.get('[data-testid="admin-after-sale-confirm"]').trigger('click')
  useAuthSession().invalidateSession()
  await flushPromises()
  const loads = api.fetchAdminAfterSale.mock.calls.length
  feedback.success.mockClear()
  finish(afterSale({ status: 'REFUNDED' }))
  await flushPromises()
  expect(feedback.success).not.toHaveBeenCalled()
  expect(api.fetchAdminAfterSale).toHaveBeenCalledTimes(loads)
  expect(wrapper.find('[data-testid="admin-after-sale-view"]').exists()).toBe(false)
  wrapper.unmount()
})

describe('AdminCommerceAfterSalesPage', () => {
  it('lists the after-sales waiting for the platform by default', async () => {
    const wrapper = mount(AfterSalesPage, { global })
    await flushPromises()

    expect(api.fetchAdminAfterSales).toHaveBeenCalledWith({ status: 'ESCALATED', page: 1, size: 20 }, expect.anything())
    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.get('a[href="/admin/commerce/orders/42"]').text()).toBe('EU20260922001')
    expect(rows[0]!.text()).toContain('夜流的小铺')
    expect(rows[0]!.text()).toContain('仅退款')
    expect(rows[0]!.text()).toContain('待平台裁定')
    expect(rows[0]!.text()).toContain('¥39.90')
    // 积分付的单退积分
    expect(rows[1]!.text()).toContain('300 积分')
    expect(wrapper.get('[data-testid="admin-after-sales-view-501"]').text()).toBe('裁定')
    expect(wrapper.get('[data-testid="admin-after-sales-view-502"]').text()).toBe('详情')
  })

  it('switches status from the first page and keeps the filter in the address bar', async () => {
    const wrapper = mount(AfterSalesPage, { global })
    await flushPromises()

    // 第二栏是「全部」
    await wrapper.findAll('[data-testid="admin-after-sales-toolbar"] [role="tab"]')[1]!.trigger('click')
    await flushPromises()

    expect(api.fetchAdminAfterSales).toHaveBeenLastCalledWith({ status: null, page: 1, size: 20 }, expect.anything())
    expect(useRouter().replace).toHaveBeenLastCalledWith({ query: expect.objectContaining({ status: 'ALL' }) })
  })

  it('opens an after-sale straight from the address bar with both sides of the dispute', async () => {
    const wrapper = await openFromAddressBar(detailOf(afterSale()))

    expect(api.fetchAdminAfterSale).toHaveBeenCalledWith('501', expect.anything())
    const dialog = wrapper.get('[data-testid="admin-after-sale-detail"]')
    expect(dialog.get('[data-testid="admin-after-sale-order-link"]').attributes('href')).toBe('/admin/commerce/orders/42')
    expect(dialog.get('[data-testid="admin-after-sale-reason"]').text()).toBe('一周了还没发货')
    expect(dialog.get('[data-testid="admin-after-sale-rejection"]').text()).toBe('已经发货了，单号见订单')
    expect(dialog.find('[data-testid="admin-after-sale-escalated-hint"]').exists()).toBe(true)
    // 时间线标出每一步是谁做的
    const steps = dialog.findAll('[data-testid="admin-commerce-timeline-event"]')
    expect(steps).toHaveLength(3)
    expect(steps[1]!.text()).toContain('待店主答复 → 店主已拒绝')
    expect(steps[1]!.text()).toContain('店主')
    expect(wrapper.find('[data-testid="admin-after-sale-uphold"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-after-sale-deny"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-after-sale-retry"]').exists()).toBe(false)
  })

  it('keeps a deep-linked case open and reloads its data when an authenticated session is revalidated', async () => {
    const auth = useAuthSession()
    const user = { id: '10', username: 'review-admin', nickname: '管理员', avatar: '', role: 'ADMIN' as const }
    auth.currentUser.value = user
    ;(globalThis as Record<string, unknown>).$fetch = vi.fn(async () => ({ data: user }))
    const wrapper = await openFromAddressBar(detailOf(afterSale()))
    try {
      await auth.synchronizeSession()
      await flushPromises()

      expect(wrapper.find('[data-testid="admin-after-sale-detail"]').exists()).toBe(true)
      expect(wrapper.find('[data-testid="admin-after-sale-uphold"]').exists()).toBe(true)
      expect(api.fetchAdminAfterSale).toHaveBeenCalledTimes(2)
      expect(api.fetchAdminAfterSales).toHaveBeenCalledTimes(2)
    } finally {
      wrapper.unmount()
      auth.invalidateSession()
    }
  })

  it('retains the URL intent while authentication is restored and does not show private data in between', async () => {
    const auth = useAuthSession()
    const user = auth.currentUser.value
    const wrapper = await openFromAddressBar(detailOf(afterSale()))
    auth.invalidateSession()
    await flushPromises()
    expect(wrapper.find('[data-testid="admin-after-sale-view"]').exists()).toBe(false)
    expect(useRouter().replace).not.toHaveBeenCalled()
    auth.currentUser.value = user
    await flushPromises()
    expect(wrapper.find('[data-testid="admin-after-sale-uphold"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('opens from a row and writes the id into the address bar, removing it again on close', async () => {
    api.fetchAdminAfterSale.mockResolvedValue(detailOf(afterSale()))
    const wrapper = mount(AfterSalesPage, { global })
    await flushPromises()

    expect(wrapper.findComponent({ name: 'AdminAfterSaleDetailDialog' }).exists()).toBe(false)
    expect(api.fetchAdminAfterSale).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="admin-after-sales-view-501"]').trigger('click')
    await settleAsyncDetail()
    expect(wrapper.findComponent({ name: 'AdminAfterSaleDetailDialog' }).exists()).toBe(true)
    expect(useRouter().replace).toHaveBeenLastCalledWith({ query: expect.objectContaining({ id: '501' }) })
    expect(wrapper.find('[data-testid="admin-after-sale-view"]').exists()).toBe(true)

    await wrapper.get('[data-testid="admin-after-sale-close"]').trigger('click')
    expect(useRouter().replace).toHaveBeenLastCalledWith({ query: expect.objectContaining({ id: undefined }) })
    expect(wrapper.find('[data-testid="admin-after-sale-view"]').exists()).toBe(false)
    expect(wrapper.findComponent({ name: 'AdminAfterSaleDetailDialog' }).exists()).toBe(true)

    api.fetchAdminAfterSale.mockResolvedValueOnce(detailOf(afterSale({ id: '502', orderId: '43', orderNo: 'EU20260922002', status: 'REFUNDING' })))
    await wrapper.get('[data-testid="admin-after-sales-view-502"]').trigger('click')
    await flushPromises()
    expect(api.fetchAdminAfterSale).toHaveBeenLastCalledWith('502', expect.anything())
    expect(wrapper.get('[data-testid="admin-after-sale-detail"]').text()).toContain('EU20260922002')
  })

  it('denies only with a reason written to the buyer, then reloads the list and the detail', async () => {
    const wrapper = await openFromAddressBar(detailOf(afterSale()))
    api.denyAfterSale.mockResolvedValue(afterSale({ status: 'CLOSED', resolutionNote: '物流显示已签收' }))

    await wrapper.get('[data-testid="admin-after-sale-deny"]').trigger('click')
    expect(wrapper.find('[data-testid="admin-after-sale-step-deny"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="admin-after-sale-note"]').attributes('required')).toBeDefined()
    expect(wrapper.get('[data-testid="admin-after-sale-confirm"]').attributes('disabled')).toBeDefined()

    await typeInto(wrapper, 'admin-after-sale-note', '   ')
    expect(wrapper.get('[data-testid="admin-after-sale-confirm"]').attributes('disabled')).toBeDefined()

    await typeInto(wrapper, 'admin-after-sale-note', '  物流显示已签收  ')
    expect(wrapper.get('[data-testid="admin-after-sale-confirm"]').attributes('disabled')).toBeUndefined()
    await wrapper.get('[data-testid="admin-after-sale-confirm"]').trigger('click')
    await flushPromises()

    expect(api.denyAfterSale).toHaveBeenCalledWith('501', '物流显示已签收', expect.anything())
    expect(feedback.success).toHaveBeenCalledWith('已驳回，售后已关闭')
    expect(api.fetchAdminAfterSales).toHaveBeenCalledTimes(2)
    expect(api.fetchAdminAfterSale).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-testid="admin-after-sale-view"]').exists()).toBe(true)
  })

  it('says what siding with the buyer will do and lets the note stay empty', async () => {
    const wrapper = await openFromAddressBar(detailOf(afterSale()))
    api.upholdAfterSale.mockResolvedValue(afterSale({ status: 'REFUNDING' }))

    await wrapper.get('[data-testid="admin-after-sale-uphold"]').trigger('click')
    expect(wrapper.get('[data-testid="admin-after-sale-consequence"]').text()).toContain('立即原路退回 ¥39.90（在线支付）')
    expect(wrapper.get('[data-testid="admin-after-sale-note"]').attributes('required')).toBeUndefined()

    await wrapper.get('[data-testid="admin-after-sale-confirm"]').trigger('click')
    await flushPromises()

    expect(api.upholdAfterSale).toHaveBeenCalledWith('501', null, expect.anything())
    expect(feedback.success).toHaveBeenCalledWith('已支持买家，已发起退款，请查看退款记录')
  })

  it('explains the return path when siding with the buyer on a return-and-refund', async () => {
    const wrapper = await openFromAddressBar(detailOf(afterSale({ type: 'RETURN_AND_REFUND' })))

    await wrapper.get('[data-testid="admin-after-sale-uphold"]').trigger('click')
    expect(wrapper.get('[data-testid="admin-after-sale-consequence"]').text()).toContain('向买家发送店铺退货地址')

    await wrapper.get('[data-testid="admin-after-sale-back"]').trigger('click')
    expect(wrapper.find('[data-testid="admin-after-sale-view"]').exists()).toBe(true)
    expect(api.upholdAfterSale).not.toHaveBeenCalled()
  })

  it('offers a retry only once every refund so far has failed', async () => {
    const wrapper = await openFromAddressBar(detailOf(afterSale({ status: 'REFUNDING' }), [refund()]))
    api.retryAfterSaleRefund.mockResolvedValue(afterSale({ status: 'REFUNDED' }))

    expect(wrapper.find('[data-testid="admin-after-sale-uphold"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="admin-after-sale-refund-failed"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="admin-after-sale-refund-9001"]').text()).toContain('支付通道未配置')

    await wrapper.get('[data-testid="admin-after-sale-retry"]').trigger('click')
    expect(wrapper.find('[data-testid="admin-after-sale-step-retry"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-after-sale-note"]').exists()).toBe(false)
    await wrapper.get('[data-testid="admin-after-sale-confirm"]').trigger('click')
    await flushPromises()

    expect(api.retryAfterSaleRefund).toHaveBeenCalledWith('501', expect.anything())
    expect(feedback.success).toHaveBeenCalledWith('已重新发起退款，款项已原路退回')
  })

  it('never offers a retry while the latest refund is unknown and points to the refund desk', async () => {
    const wrapper = await openFromAddressBar(detailOf(afterSale({ status: 'REFUNDING' }), [
      refund({ id: '9002', status: 'UNKNOWN', failureReason: '通道请求超时', finishedAt: null }),
      refund()
    ]))

    expect(wrapper.find('[data-testid="admin-after-sale-retry"]').exists()).toBe(false)
    const hint = wrapper.get('[data-testid="admin-after-sale-refund-unknown"]')
    expect(hint.text()).toContain('请勿直接重试')
    expect(hint.get('a').attributes('href')).toBe('/admin/commerce/refunds')
    expect(wrapper.get('[data-testid="admin-after-sale-refund-9002"]').text()).toContain('2026092222001412345678')
  })

  it('shows where the return goes and what the buyer sent back', async () => {
    const wrapper = await openFromAddressBar(detailOf(afterSale({
      type: 'RETURN_AND_REFUND',
      status: 'RETURN_SHIPPED',
      returnReceiverName: '夜流',
      returnReceiverPhone: '13800000000',
      returnReceiverAddress: '浙江省杭州市西湖区文三路 100 号',
      returnCarrier: '顺丰速运',
      returnTrackingNo: 'SF1234567890',
      returnShippedAt: '2026-09-29T08:00:00Z'
    })))

    const section = wrapper.get('[data-testid="admin-after-sale-return"]')
    expect(section.text()).toContain('夜流 13800000000')
    expect(section.text()).toContain('浙江省杭州市西湖区文三路 100 号')
    expect(section.text()).toContain('顺丰速运 SF1234567890')
    // 不在待裁定、也不在退款中：只能看，没有动作
    expect(wrapper.find('[data-testid="admin-after-sale-uphold"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="admin-after-sale-retry"]').exists()).toBe(false)
  })

  it('renders timeline evidence thumbnails for buyer and merchant steps and opens the lightbox', async () => {
    const withEvidences = detailOf(afterSale())
    withEvidences.timeline[0] = {
      ...withEvidences.timeline[0]!,
      evidences: [
        { assetId: '1001', url: '/api/v1/media/1001/content', mimeType: 'image/jpeg', byteSize: 3000, width: 800, height: 600 }
      ]
    }
    const wrapper = await openFromAddressBar(withEvidences)

    const thumb = wrapper.get('[data-testid="admin-commerce-timeline-evidence-thumb-0"]')
    expect(thumb.get('img').attributes('src')).toBe('/api/v1/media/1001/content')

    await thumb.trigger('click')
    const { useImageLightbox } = await import('../../app/composables/ui/useImageLightbox')
    expect(useImageLightbox().lightbox.value).toMatchObject({
      open: true,
      index: 0,
      images: [{ id: '1001', src: '/api/v1/media/1001/content' }]
    })
  })
})
