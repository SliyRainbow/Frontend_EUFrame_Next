/**
 * 评价处置台。
 *
 * 钉住：处置台总能看到真实买家（匿名只对公众匿名）、旧站导入标记、掌柜回复与处置人展示名；
 * 支持按可见性、差评/带图重点分档、关键词及指定买家/商品筛选；
 * 屏蔽支持一键填入常见理由或自定义填写，处置后重拉列表。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import CommentsPage from '../../app/pages/admin/comments/index.vue'
import type { ModerationEvaluation } from '../../app/features/commerce/model/evaluation'

const api = vi.hoisted(() => ({
  fetchAdminEvaluations: vi.fn(),
  hideEvaluation: vi.fn(),
  unhideEvaluation: vi.fn()
}))
vi.mock('../../app/features/commerce/api/evaluationModeration', () => api)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    Teleport: true
  }
}

function row(overrides: Partial<ModerationEvaluation> = {}): ModerationEvaluation {
  return {
    id: '9001',
    productId: '113',
    productTitle: '亚克力立牌',
    productCoverUrl: null,
    orderLineId: '1001',
    authorUserId: '7',
    authorName: '夜流',
    authorAvatar: null,
    anonymous: true,
    systemDefault: false,
    score: 1,
    content: '垃圾，加微信 xxx 退款',
    imageUrls: [],
    skuName: '标准款',
    createdAt: '2026-09-20T08:00:00Z',
    replyContent: '如有质量问题可在订单页发起售后处理',
    repliedAt: '2026-09-20T10:00:00Z',
    hiddenBy: null,
    hiddenByName: null,
    hiddenReason: null,
    hiddenAt: null,
    ...overrides
  }
}

function pageOf(content: ModerationEvaluation[]) {
  return { content, totalElements: content.length, totalPages: 1, number: 1, size: 20 }
}

async function settleAsyncPanel() {
  await vi.dynamicImportSettled()
  await flushPromises()
}

async function typeInto(wrapper: ReturnType<typeof mount>, testid: string, value: string) {
  const field = wrapper.get(`[data-testid="${testid}"]`)
  ;(field.element as HTMLInputElement).value = value
  await field.trigger('input')
}

describe('AdminCommerceEvaluationsPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    setMockRoute({ path: '/admin/comments', query: { scope: 'commerce' } })
    for (const mock of Object.values(api)) mock.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    api.fetchAdminEvaluations.mockResolvedValue(pageOf([
      row(),
      row({
        id: '9002',
        orderLineId: null,
        anonymous: false,
        authorName: null,
        score: 5,
        content: '好',
        replyContent: null,
        repliedAt: null,
        hiddenBy: '1',
        hiddenByName: '总编管理',
        hiddenReason: '重复刷评',
        hiddenAt: '2026-09-22T08:00:00Z'
      })
    ]))
  })

  it('always shows the buyer, merchant reply, moderator name, and row actions', async () => {
    const wrapper = mount(CommentsPage, { global })
    await settleAsyncPanel()

    expect(api.fetchAdminEvaluations).toHaveBeenCalledWith(
      expect.objectContaining({ visibility: 'all', page: 1, size: 20 }),
      expect.anything()
    )
    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.text()).toContain('夜流')
    expect(rows[0]!.text()).toContain('掌柜回复')
    expect(rows[0]!.text()).toContain('如有质量问题可在订单页发起售后处理')
    expect(wrapper.find('[data-testid="admin-evaluation-anonymous-9001"]').exists()).toBe(true)
    expect(rows[1]!.text()).toContain('（账号已注销）')
    expect(rows[1]!.text()).toContain('旧站导入')
    expect(rows[1]!.text()).toContain('总编管理')
    expect(rows[1]!.text()).toContain('重复刷评')
    expect(wrapper.find('[data-testid="admin-evaluation-default-9001"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="admin-evaluations-hide-9001"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-evaluations-unhide-9002"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-evaluations-hide-9002"]').exists()).toBe(false)
  })

  it('supports preset reasons or custom reason to hide and reloads afterwards', async () => {
    api.hideEvaluation.mockResolvedValue(row({ hiddenAt: '2026-09-23T08:00:00Z' }))
    const wrapper = mount(CommentsPage, { global })
    await settleAsyncPanel()

    await wrapper.get('[data-testid="admin-evaluations-hide-9001"]').trigger('click')
    const confirm = wrapper.get('[data-testid="admin-evaluations-hide-confirm"]')
    expect(confirm.attributes('disabled')).toBeDefined()

    await wrapper.get('[data-testid="admin-evaluations-preset-advertising"]').trigger('click')
    const reasonField = wrapper.get('[data-testid="admin-evaluations-reason"]')
    const reasonValue = (reasonField.element as HTMLInputElement).value ?? reasonField.attributes('value')
    expect(reasonValue).toContain('广告')
    expect(confirm.attributes('disabled')).toBeUndefined()

    await typeInto(wrapper, 'admin-evaluations-reason', '  含站外引流  ')
    await wrapper.get('[data-testid="admin-evaluations-hide-confirm"]').trigger('click')
    await flushPromises()

    expect(api.hideEvaluation).toHaveBeenCalledWith('9001', '含站外引流', expect.anything())
    expect(api.fetchAdminEvaluations).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-testid="admin-evaluations-hide-dialog"]').exists()).toBe(false)
    expect(feedback.success).toHaveBeenCalledWith('评价已屏蔽')
  })

  it('unhides without a dialog and reloads', async () => {
    api.unhideEvaluation.mockResolvedValue(row({ id: '9002' }))
    const wrapper = mount(CommentsPage, { global })
    await settleAsyncPanel()

    await wrapper.get('[data-testid="admin-evaluations-unhide-9002"]').trigger('click')
    await flushPromises()

    expect(api.unhideEvaluation).toHaveBeenCalledWith('9002', expect.anything())
    expect(api.fetchAdminEvaluations).toHaveBeenCalledTimes(2)
  })

  it('filters by visibility tab, inspection focus, buyer and product', async () => {
    const wrapper = mount(CommentsPage, { global })
    await settleAsyncPanel()

    await wrapper.get('[data-testid="admin-evaluations-toolbar-tab-hidden"]').trigger('click')
    await flushPromises()
    expect(api.fetchAdminEvaluations).toHaveBeenLastCalledWith(
      expect.objectContaining({ visibility: 'hidden', page: 1, size: 20 }),
      expect.anything()
    )

    await wrapper.get('[data-testid="admin-evaluations-focus-negative"]').trigger('click')
    await flushPromises()
    expect(api.fetchAdminEvaluations).toHaveBeenLastCalledWith(
      expect.objectContaining({ visibility: 'hidden', focus: 'negative', page: 1, size: 20 }),
      expect.anything()
    )

    await wrapper.get('[data-testid="admin-evaluations-only-user-9001"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="admin-evaluations-filter-chip-user"]').exists()).toBe(true)
    expect(api.fetchAdminEvaluations).toHaveBeenLastCalledWith(
      expect.objectContaining({ authorUserId: '7', page: 1 }),
      expect.anything()
    )

    await wrapper.get('[data-testid="admin-evaluations-only-product-9001"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="admin-evaluations-filter-chip-product"]').exists()).toBe(true)
    expect(api.fetchAdminEvaluations).toHaveBeenLastCalledWith(
      expect.objectContaining({ authorUserId: '7', productId: '113', page: 1 }),
      expect.anything()
    )
  })
})
