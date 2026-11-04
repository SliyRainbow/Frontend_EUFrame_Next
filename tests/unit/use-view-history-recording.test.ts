/**
 * 详情页的浏览上报：只有「实际看了」够久才报，一次访问只报一次。
 * 这决定了浏览历史和兴趣画像里有没有噪声——点开就走、开在后台没看的，都不该算。
 */
import { effectScope, nextTick, ref, type EffectScope, type Ref } from 'vue'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import { useViewHistoryRecording, type ViewHistoryRecordingOptions } from '../../app/composables/recommendation/useViewHistoryRecording'
import { recordArticleView } from '../../app/features/recommendation/api/view-history'
import { VIEW_DWELL_MS } from '../../app/features/recommendation/model/recommendation'
import { ApiError } from '../../app/services/http'

vi.mock('../../app/composables/auth/useAuthSession', async () => {
  const { ref } = await import('vue')
  const session = { currentUser: ref<{ id: string } | null>(null) }
  return { useAuthSession: () => session }
})
vi.mock('../../app/features/recommendation/api/view-history', () => ({ recordArticleView: vi.fn() }))

const session = useAuthSession() as unknown as { currentUser: Ref<{ id: string } | null> }
const record = vi.mocked(recordArticleView)

let visibility: DocumentVisibilityState = 'visible'
Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility })

async function setVisibility(next: DocumentVisibilityState) {
  visibility = next
  document.dispatchEvent(new Event('visibilitychange'))
  await nextTick()
}

async function show(articleId: Ref<string | null>, next: string | null) {
  articleId.value = next
  await nextTick()
}

const reported = () => record.mock.calls.map(([articleId]) => articleId)

let scope: EffectScope | undefined
function track(articleId: Ref<string | null>, options?: ViewHistoryRecordingOptions) {
  scope = effectScope()
  scope.run(() => useViewHistoryRecording(articleId, options))
  return () => scope!.stop()
}

describe('useViewHistoryRecording', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    record.mockReset()
    record.mockResolvedValue(true)
    session.currentUser.value = { id: '7' }
    visibility = 'visible'
  })

  afterEach(() => {
    scope?.stop()
    vi.useRealTimers()
  })

  it('records a view once the work has been on screen for the dwell time, and only once', () => {
    track(ref('42'))

    vi.advanceTimersByTime(VIEW_DWELL_MS - 1)
    expect(record).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    vi.advanceTimersByTime(VIEW_DWELL_MS * 10)

    expect(record).toHaveBeenCalledOnce()
    expect(record).toHaveBeenCalledWith('42', { apiBase: 'http://localhost:8080' })
  })

  it('does not count the time the page spends in the background', async () => {
    track(ref('42'))
    vi.advanceTimersByTime(3_000)

    await setVisibility('hidden')
    vi.advanceTimersByTime(60_000)
    expect(record).not.toHaveBeenCalled()

    // 回到前台接着计，不从头来
    await setVisibility('visible')
    vi.advanceTimersByTime(VIEW_DWELL_MS - 3_000 - 1)
    expect(record).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(record).toHaveBeenCalledOnce()
  })

  it('keeps counting in the background while the work is playing', async () => {
    const playing = ref(false)
    visibility = 'hidden'
    track(ref('42'), { playing })
    vi.advanceTimersByTime(60_000)
    expect(record).not.toHaveBeenCalled()

    playing.value = true
    await nextTick()
    vi.advanceTimersByTime(VIEW_DWELL_MS)

    expect(record).toHaveBeenCalledOnce()
  })

  it('never reports for guests, or while no work is on screen', async () => {
    session.currentUser.value = null
    const articleId = ref<string | null>('42')
    track(articleId)
    vi.advanceTimersByTime(VIEW_DWELL_MS * 2)

    // 登录了，但这时页面上是分级拦截 / 还在加载
    session.currentUser.value = { id: '7' }
    await show(articleId, null)
    vi.advanceTimersByTime(VIEW_DWELL_MS * 2)

    expect(record).not.toHaveBeenCalled()
  })

  it('times every visit on its own and does not report the same visit twice', async () => {
    const articleId = ref<string | null>('1')
    track(articleId)
    vi.advanceTimersByTime(VIEW_DWELL_MS)

    // 重新加载时短暂看不到，回来还是同一次访问
    await show(articleId, null)
    await show(articleId, '1')
    vi.advanceTimersByTime(VIEW_DWELL_MS)
    expect(reported()).toEqual(['1'])

    // 没看够就换了一部：前一部不算，也不把时长带给下一部
    await show(articleId, '2')
    vi.advanceTimersByTime(VIEW_DWELL_MS - 1)
    await show(articleId, '3')
    vi.advanceTimersByTime(VIEW_DWELL_MS - 1)
    expect(reported()).toEqual(['1'])
    vi.advanceTimersByTime(1)

    // 看过别的再回到第一部，是新的一次访问
    await show(articleId, '1')
    vi.advanceTimersByTime(VIEW_DWELL_MS)
    expect(reported()).toEqual(['1', '3', '1'])
  })

  it('starts over when someone else signs in on the same page', async () => {
    track(ref('42'))
    vi.advanceTimersByTime(VIEW_DWELL_MS)

    session.currentUser.value = { id: '8' }
    await nextTick()
    vi.advanceTimersByTime(VIEW_DWELL_MS)

    expect(reported()).toEqual(['42', '42'])
  })

  it('stops the clock when the page goes away', () => {
    const leave = track(ref('42'))
    vi.advanceTimersByTime(VIEW_DWELL_MS - 1)

    leave()
    vi.advanceTimersByTime(VIEW_DWELL_MS)

    expect(record).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('shrugs off a failed report', async () => {
    // 不弹提示是请求自己声明的（见 recommendation-api 用例），这里只管接住拒绝、不再重报
    record.mockRejectedValue(new ApiError(503, 'unavailable'))
    track(ref('42'))

    vi.advanceTimersByTime(VIEW_DWELL_MS)
    await nextTick()

    expect(record).toHaveBeenCalledOnce()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('does nothing during server rendering', () => {
    const originalDocument = globalThis.document
    Reflect.deleteProperty(globalThis, 'document')
    try {
      expect(() => track(ref('42'))).not.toThrow()
    } finally {
      Object.defineProperty(globalThis, 'document', { configurable: true, value: originalDocument })
    }
    vi.advanceTimersByTime(VIEW_DWELL_MS)
    expect(record).not.toHaveBeenCalled()
  })
})
