/**
 * 首页推荐卡片的「不感兴趣」状态层。
 *
 * 钉住：菜单项同一张卡只问一次、取不到也不挡着；说过的卡片记在跨页面的状态里，撤销后解除；
 * 同一张卡的请求在途时不再接受第二次；换了登录的人全部清空，在途的应答不写回来；
 * 点开一张卡带着理由报一次。预取和点击上报失败不提示，由请求自己声明（silent）。
 */
import { effectScope, nextTick, type Ref } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import { useRecommendationCardFeedback } from '../../app/composables/recommendation/useRecommendationCardFeedback'
import { ApiError } from '../../app/services/http'
import { fetchNotInterestedOptions } from '../../app/features/recommendation/api/recommendation-explanation'
import { markNotInterested, undoNotInterested } from '../../app/features/recommendation/api/not-interested'
import { reportRecommendationExposure } from '../../app/features/recommendation/api/recommendations'
import type { NotInterestedOptions } from '../../app/features/recommendation/model/recommendation'

vi.mock('../../app/composables/auth/useAuthSession', async () => {
  const { ref } = await import('vue')
  const session = { isAuthenticated: ref(true), sessionKey: ref('1:7:USER') }
  return { useAuthSession: () => session }
})
vi.mock('../../app/features/recommendation/api/recommendation-explanation', () => ({
  fetchNotInterestedOptions: vi.fn()
}))
vi.mock('../../app/features/recommendation/api/not-interested', () => ({
  markNotInterested: vi.fn(),
  undoNotInterested: vi.fn()
}))
vi.mock('../../app/features/recommendation/api/recommendations', () => ({
  reportRecommendationExposure: vi.fn()
}))

const session = useAuthSession() as unknown as { sessionKey: Ref<string> }
const fetchOptions = vi.mocked(fetchNotInterestedOptions)
const mark = vi.mocked(markNotInterested)
const undo = vi.mocked(undoNotInterested)
const reportClick = vi.mocked(reportRecommendationExposure)

const TRACKING = { batchId: '11111111-1111-4111-8111-111111111111' }

const OPTIONS: NotInterestedOptions = { articleId: '42', author: { id: '7', name: '小明' }, tags: [{ id: '20', name: '暮光闪闪' }] }

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

describe('useRecommendationCardFeedback', () => {
  let scope: ReturnType<typeof effectScope>

  function setup() {
    scope = effectScope()
    return scope.run(() => useRecommendationCardFeedback())!
  }

  beforeEach(() => {
    resetNuxtImportMocks()
    fetchOptions.mockReset().mockResolvedValue(OPTIONS)
    mark.mockReset().mockResolvedValue()
    undo.mockReset().mockResolvedValue()
    reportClick.mockReset().mockResolvedValue()
  })

  afterEach(() => scope?.stop())

  it('asks for a card\'s options once and remembers them', async () => {
    const feedback = setup()

    feedback.prefetchOptions('42')
    feedback.prefetchOptions('42')
    await vi.waitFor(() => expect(feedback.optionsOf('42')).toEqual(OPTIONS))
    feedback.prefetchOptions('42')

    expect(fetchOptions).toHaveBeenCalledOnce()
  })

  it('bounds the menu cache while the application stays open', async () => {
    const feedback = setup()
    for (let id = 0; id < 205; id++) {
      feedback.prefetchOptions(String(id))
      await Promise.resolve()
    }
    expect(feedback.optionsOf('0')).toBeUndefined()
    expect(feedback.optionsOf('204')).toEqual(OPTIONS)
    feedback.prefetchOptions('0')
    expect(fetchOptions).toHaveBeenCalledTimes(206)
  })

  it('restores every local card sharing the same author feedback when undone', async () => {
    const feedback = setup()
    const target = { kind: 'author' as const, id: '7', name: 'Author' }
    await feedback.markNotInterested('41', target)
    await feedback.markNotInterested('42', target)
    await feedback.undo('41')
    expect(feedback.targetOf('41')).toBeUndefined()
    expect(feedback.targetOf('42')).toBeUndefined()
    expect(undo).toHaveBeenCalledTimes(1)
  })

  it('carries on when the options cannot be loaded: the work itself can still be dismissed', async () => {
    // 不弹提示是请求自己声明的（见 recommendation-preferences-api 用例），这里只管接住拒绝、菜单照常
    fetchOptions.mockRejectedValueOnce(new ApiError(404, 'gone', 'api.recommendation.fetchNotInterestedOptions'))
    const feedback = setup()

    feedback.prefetchOptions('42')

    await vi.waitFor(() => expect(fetchOptions).toHaveBeenCalledOnce())
    await Promise.resolve()
    expect(feedback.optionsOf('42')).toBeUndefined()
  })

  it('covers a card once the server took it, keeps it covered on the next visit and undoes it', async () => {
    const feedback = setup()

    await expect(feedback.markNotInterested('42', { kind: 'author', id: '7', name: '小明' })).resolves.toBe(true)
    expect(feedback.targetOf('42')).toEqual({ kind: 'author', id: '7', name: '小明' })
    // 离开首页再回来：新的一份仍然看得到盖着的卡
    scope.stop()
    const revisited = setup()
    expect(revisited.targetOf('42')).toEqual({ kind: 'author', id: '7', name: '小明' })

    await expect(revisited.undo('42')).resolves.toBe(true)
    expect(undo).toHaveBeenCalledWith({ kind: 'author', id: '7', name: '小明' }, expect.anything())
    expect(revisited.targetOf('42')).toBeUndefined()
  })

  it('leaves the card alone when the server refused, and takes one request per card at a time', async () => {
    const feedback = setup()
    const pending = deferred<void>()
    mark.mockReturnValueOnce(pending.promise)

    const first = feedback.markNotInterested('42', { kind: 'article', id: '42' })
    expect(feedback.isBusy('42')).toBe(true)
    await expect(feedback.markNotInterested('42', { kind: 'article', id: '42' })).resolves.toBe(false)
    pending.reject(new Error('offline'))

    await expect(first).resolves.toBe(false)
    expect(feedback.targetOf('42')).toBeUndefined()
    expect(feedback.isBusy('42')).toBe(false)
    expect(mark).toHaveBeenCalledOnce()
  })

  it('reports opening a card once, with the reason it was shown with, and shrugs off a failure', async () => {
    // 报不上去不提示是请求自己声明的（见 recommendation-api 用例），这里只管接住拒绝
    reportClick.mockRejectedValueOnce(new ApiError(500, 'down', 'api.recommendation.reportRecommendationExposure'))
    const feedback = setup()

    feedback.recordOpen('42', { channel: 'TITLE', subject: '第一话' }, TRACKING)
    feedback.recordOpen('42', { channel: 'TITLE', subject: '第一话' }, TRACKING)
    // 不是个性化推荐的卡片没有理由：不报
    feedback.recordOpen('43', undefined)
    feedback.recordOpen('44', { channel: 'TITLE', subject: null })

    await Promise.resolve()
    expect(reportClick).toHaveBeenCalledOnce()
    expect(reportClick).toHaveBeenCalledWith(TRACKING, ['42'], true, expect.anything())
  })

  it('clears everything for the next viewer and drops the previous viewer\'s late answers', async () => {
    const feedback = setup()
    await feedback.markNotInterested('41', { kind: 'article', id: '41' })
    const late = deferred<void>()
    mark.mockReturnValueOnce(late.promise)
    const pending = feedback.markNotInterested('42', { kind: 'article', id: '42' })

    session.sessionKey.value = '2:8:USER'
    await nextTick()
    late.resolve()

    await expect(pending).resolves.toBe(false)
    expect(feedback.targetOf('41')).toBeUndefined()
    expect(feedback.targetOf('42')).toBeUndefined()
    // 下一个人点开同一张卡，照样报
    feedback.recordOpen('41', { channel: 'FRESH', subject: null }, TRACKING)
    expect(reportClick).toHaveBeenCalledWith(TRACKING, ['41'], true, expect.anything())
    session.sessionKey.value = '1:7:USER'
  })
})
