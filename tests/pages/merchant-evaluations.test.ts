/**
 * 商户平台 · 评价。
 *
 * 钉住：回复筛选走服务端、只有没回复过的评价才有「回复」（店铺被停用时一律没有）、
 * 回复框空着不能发、发出后那一条就地显示回复（不重拉、不消失），
 * 以及匿名评价在商户这里同样没有作者。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import MerchantEvaluationsPage from '../../app/pages/merchant/evaluations.vue'
import { useMerchantWorkspace } from '../../app/composables/commerce/useMerchantWorkspace'
import type { PublicEvaluation } from '../../app/features/commerce/model/evaluation'

const api = vi.hoisted(() => ({ fetchMerchantEvaluations: vi.fn(), replyEvaluation: vi.fn() }))
vi.mock('../../app/features/commerce/api/merchant-evaluation', () => api)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' }, Teleport: true } }

function evaluation(overrides: Partial<PublicEvaluation> = {}): PublicEvaluation {
  return {
    id: '9001',
    productId: '31',
    productTitle: '亚克力立牌',
    score: 2,
    sentiment: 'NEGATIVE',
    content: '边角有划痕',
    imageUrls: [],
    anonymous: true,
    systemDefault: false,
    author: null,
    skuName: '标准款',
    createdAt: '2026-09-20T08:00:00Z',
    reply: null,
    ...overrides
  }
}

function pageOf(content: PublicEvaluation[]) {
  return { content, totalElements: content.length, totalPages: 1, number: 1, size: 20 }
}

async function typeInto(wrapper: ReturnType<typeof mount>, testid: string, value: string) {
  const field = wrapper.get(`[data-testid="${testid}"]`)
  ;(field.element as HTMLInputElement).value = value
  await field.trigger('input')
}

describe('MerchantEvaluationsPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    // 商户身份存在共享的 useState 里，不清会让停用用例的店铺状态渗进别的用例
    useMerchantWorkspace().reset()
    for (const mock of Object.values(api)) mock.mockReset()
    for (const spy of Object.values(feedback)) spy.mockClear()
    api.fetchMerchantEvaluations.mockResolvedValue(pageOf([
      evaluation(),
      evaluation({
        id: '9002', score: 5, sentiment: 'POSITIVE', anonymous: false, content: '很喜欢',
        author: { userId: '7', displayName: '夜流', avatar: null },
        reply: { content: '谢谢喜欢', repliedAt: '2026-09-21T08:00:00Z' }
      })
    ]))
  })

  it('lists the shop reviews with the product each one is about, anonymous authors kept anonymous', async () => {
    const wrapper = mount(MerchantEvaluationsPage, { global })
    await flushPromises()

    expect(api.fetchMerchantEvaluations).toHaveBeenCalledWith({ replied: 'all', page: 1, size: 20 }, expect.anything())
    const first = wrapper.get('[data-testid="evaluation-9001"]')
    expect(first.get('[data-testid="evaluation-product"]').text()).toBe('亚克力立牌')
    expect(first.get('[data-testid="evaluation-author"]').text()).toBe('匿名买家')
    // 回复过的不能再回复：一条评价只能回复一次
    expect(wrapper.find('[data-testid="merchant-evaluation-reply-9001"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="merchant-evaluation-reply-9002"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="evaluation-9002"] [data-testid="evaluation-reply"]').text()).toContain('谢谢喜欢')
  })

  it('offers no reply on a system default', async () => {
    api.fetchMerchantEvaluations.mockResolvedValue(pageOf([
      evaluation({ id: '9003', systemDefault: true, anonymous: false, score: 5, sentiment: 'POSITIVE', content: null })
    ]))
    const wrapper = mount(MerchantEvaluationsPage, { global })
    await flushPromises()

    // 买家什么也没说：没有可回复的对象，服务端也不收
    expect(wrapper.get('[data-testid="evaluation-9003"] [data-testid="evaluation-author"]').text()).toBe('系统默认好评')
    expect(wrapper.find('[data-testid="merchant-evaluation-reply-9003"]').exists()).toBe(false)
  })

  it('offers no reply to a suspended shop and says why', async () => {
    // 工作台由守卫在进页前取好，页面只读这份共享状态
    useMerchantWorkspace().workspace.value = {
      merchantId: '11', displayName: '夜流的小铺', summary: null, logoUrl: null, avatarUrl: null,
      status: 'SUSPENDED', tierCode: 'STANDARD', active: false, canFulfilOrders: true
    }
    const wrapper = mount(MerchantEvaluationsPage, { global })
    await flushPromises()

    // 评价照看；回复后端会拒，入口收起并说明原因
    expect(wrapper.find('[data-testid="evaluation-9001"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="merchant-evaluation-reply-9001"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="merchant-suspended-notice"]').exists()).toBe(true)
  })

  it('filters by reply state on the server and starts over from page one', async () => {
    const wrapper = mount(MerchantEvaluationsPage, { global })
    await flushPromises()

    api.fetchMerchantEvaluations.mockResolvedValue(pageOf([]))
    await wrapper.get('[data-testid="merchant-evaluations-filter-unreplied"]').trigger('click')
    await flushPromises()

    expect(api.fetchMerchantEvaluations).toHaveBeenLastCalledWith({ replied: 'unreplied', page: 1, size: 20 }, expect.anything())
    expect(wrapper.get('[data-testid="merchant-evaluations-empty"]').text()).toContain('没有待回复的评价。')
  })

  it('posts a reply and shows it in place', async () => {
    api.replyEvaluation.mockResolvedValue(evaluation({ reply: { content: '已为你补发', repliedAt: '2026-09-22T08:00:00Z' } }))
    const wrapper = mount(MerchantEvaluationsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="merchant-evaluation-reply-9001"]').trigger('click')
    const submit = wrapper.get('[data-testid="merchant-evaluation-reply-submit"]')
    expect(submit.attributes('disabled')).toBeDefined()

    await typeInto(wrapper, 'merchant-evaluation-reply-content', '  已为你补发  ')
    await wrapper.get('[data-testid="merchant-evaluation-reply-form-9001"]').trigger('submit')
    await flushPromises()

    expect(api.replyEvaluation).toHaveBeenCalledWith('9001', '已为你补发', expect.anything())
    expect(wrapper.find('[data-testid="merchant-evaluation-reply-form-9001"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="evaluation-9001"] [data-testid="evaluation-reply"]').text()).toContain('已为你补发')
    expect(api.fetchMerchantEvaluations).toHaveBeenCalledTimes(1)
    expect(feedback.success).toHaveBeenCalledWith('回复已发布')
  })

  it('keeps the draft open when the server refuses the reply', async () => {
    api.replyEvaluation.mockRejectedValue(new Error('这条评价已经回复过了'))
    const wrapper = mount(MerchantEvaluationsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="merchant-evaluation-reply-9001"]').trigger('click')
    await typeInto(wrapper, 'merchant-evaluation-reply-content', '补发')
    await wrapper.get('[data-testid="merchant-evaluation-reply-form-9001"]').trigger('submit')
    await flushPromises()

    expect(wrapper.find('[data-testid="merchant-evaluation-reply-form-9001"]').exists()).toBe(true)
    expect(feedback.success).not.toHaveBeenCalled()
  })
})
