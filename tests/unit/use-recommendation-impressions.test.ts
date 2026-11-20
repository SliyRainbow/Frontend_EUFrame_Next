import { defineComponent, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { useRecommendationImpressions } from '../../app/composables/recommendation/useRecommendationImpressions'
import { reportRecommendationExposure } from '../../app/features/recommendation/api/recommendations'
import type { RecommendedFeedItem } from '../../app/features/recommendation/model/recommendation'

vi.mock('../../app/features/recommendation/api/recommendations', () => ({ reportRecommendationExposure: vi.fn(async () => {}) }))
const auth = vi.hoisted(() => ({ sessionKey: null as ReturnType<typeof ref<string>> | null }))
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => auth }))
const item = { id: '42', recommendationTracking: { batchId: 'batch-1', type: 'game' } } as RecommendedFeedItem
const Harness = defineComponent({
  setup() {
    const root = ref<HTMLElement | null>(null)
    useRecommendationImpressions(root, ref([item]))
    return { root }
  },
  template: '<div ref="root"><div data-testid="content-feedback-card" data-article-id="42">Work</div></div>'
})

describe('recommendation impressions', () => {
  let report: (element: Element, ratio: number) => void
  beforeEach(() => {
    vi.useFakeTimers()
    auth.sessionKey = ref('member:1')
    vi.mocked(reportRecommendationExposure).mockClear()
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: IntersectionObserverCallback) {
        report = (target, ratio) => callback([{ target, isIntersecting: ratio > 0, intersectionRatio: ratio } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
      }
      observe() {}
      disconnect() {}
    })
  })
  afterEach(() => vi.restoreAllMocks())

  it('waits for a sustained visible card and deduplicates repeated observations', async () => {
    const wrapper = mount(Harness)
    const card = wrapper.get('[data-article-id]').element
    report(card, 0.3)
    await vi.advanceTimersByTimeAsync(1500)
    expect(reportRecommendationExposure).not.toHaveBeenCalled()
    report(card, 0.8)
    await vi.advanceTimersByTimeAsync(600)
    report(card, 0)
    await vi.advanceTimersByTimeAsync(1000)
    expect(reportRecommendationExposure).not.toHaveBeenCalled()
    report(card, 0.8)
    await vi.advanceTimersByTimeAsync(1200)
    expect(reportRecommendationExposure).toHaveBeenCalledWith(item.recommendationTracking, ['42'], false, expect.any(Object))
    report(card, 0.8)
    await vi.advanceTimersByTimeAsync(1500)
    expect(reportRecommendationExposure).toHaveBeenCalledTimes(1)
  })

  it('cancels exposure when the account changes or the list unmounts', async () => {
    const wrapper = mount(Harness)
    report(wrapper.get('[data-article-id]').element, 0.8)
    auth.sessionKey!.value = 'guest'
    await flushPromises()
    await vi.advanceTimersByTimeAsync(1500)
    expect(reportRecommendationExposure).not.toHaveBeenCalled()
    report(wrapper.get('[data-article-id]').element, 0.8)
    wrapper.unmount()
    await vi.advanceTimersByTimeAsync(1500)
    expect(reportRecommendationExposure).not.toHaveBeenCalled()
  })
})
