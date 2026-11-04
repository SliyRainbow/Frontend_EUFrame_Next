/**
 * 评价处置台。
 *
 * 钉住：处置台总能看到作者（匿名只对公众匿名）并标出「匿名」、旧站导入的评价有标记、
 * 屏蔽必须填理由（作者会在订单里看到它）、处置后重拉列表，以及单元格插槽真的渲染出了按钮
 * （DataTable 的插槽名是 cell-<key>，写错时整列静默消失）。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import EvaluationsPage from '../../app/pages/admin/commerce/evaluations.vue'
import type { ModerationEvaluation } from '../../app/features/commerce/model/evaluation'

const api = vi.hoisted(() => ({
  fetchAdminEvaluations: vi.fn(),
  hideEvaluation: vi.fn(),
  unhideEvaluation: vi.fn()
}))
vi.mock('../../app/features/commerce/api/evaluation-moderation', () => api)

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
    replyContent: null,
    repliedAt: null,
    hiddenBy: null,
    hiddenReason: null,
    hiddenAt: null,
    ...overrides
  }
}

function pageOf(content: ModerationEvaluation[]) {
  return { content, totalElements: content.length, totalPages: 1, number: 1, size: 20 }
}

async function typeInto(wrapper: ReturnType<typeof mount>, testid: string, value: string) {
  const field = wrapper.get(`[data-testid="${testid}"]`)
  ;(field.element as HTMLInputElement).value = value
  await field.trigger('input')
}

describe('AdminCommerceEvaluationsPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const mock of Object.values(api)) mock.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    api.fetchAdminEvaluations.mockResolvedValue(pageOf([
      row(),
      row({
        id: '9002', orderLineId: null, anonymous: false, authorName: null, score: 5, content: '好',
        hiddenBy: '1', hiddenReason: '重复刷评', hiddenAt: '2026-09-22T08:00:00Z'
      })
    ]))
  })

  it('always shows the author, marks anonymous and imported reviews, and renders the row actions', async () => {
    const wrapper = mount(EvaluationsPage, { global })
    await flushPromises()

    expect(api.fetchAdminEvaluations).toHaveBeenCalledWith({ visibility: 'all', page: 1, size: 20 }, expect.anything())
    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.text()).toContain('夜流')
    expect(wrapper.find('[data-testid="admin-evaluation-anonymous-9001"]').exists()).toBe(true)
    expect(rows[1]!.text()).toContain('（账号已注销）')
    expect(rows[1]!.text()).toContain('旧站导入')
    expect(wrapper.find('[data-testid="admin-evaluation-default-9001"]').exists()).toBe(false)
    expect(rows[1]!.text()).toContain('重复刷评')
    expect(wrapper.find('[data-testid="admin-evaluations-hide-9001"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-evaluations-unhide-9002"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-evaluations-hide-9002"]').exists()).toBe(false)
  })

  it('requires a reason to hide and reloads afterwards', async () => {
    api.hideEvaluation.mockResolvedValue(row({ hiddenAt: '2026-09-23T08:00:00Z' }))
    const wrapper = mount(EvaluationsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-evaluations-hide-9001"]').trigger('click')
    const confirm = wrapper.get('[data-testid="admin-evaluations-hide-confirm"]')
    expect(confirm.attributes('disabled')).toBeDefined()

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
    const wrapper = mount(EvaluationsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-evaluations-unhide-9002"]').trigger('click')
    await flushPromises()

    expect(api.unhideEvaluation).toHaveBeenCalledWith('9002', expect.anything())
    expect(api.fetchAdminEvaluations).toHaveBeenCalledTimes(2)
  })

  it('filters by visibility from the first page', async () => {
    const wrapper = mount(EvaluationsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="admin-evaluations-filter-hidden"]').trigger('click')
    await flushPromises()

    expect(api.fetchAdminEvaluations).toHaveBeenLastCalledWith({ visibility: 'hidden', page: 1, size: 20 }, expect.anything())
  })
})
