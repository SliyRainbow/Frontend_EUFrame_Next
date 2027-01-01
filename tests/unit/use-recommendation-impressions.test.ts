import { defineComponent, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { useRecommendationImpressions } from '../../app/composables/recommendation/useRecommendationImpressions'
import { reportRecommendationExposure } from '../../app/features/recommendation/api/recommendations'
import type { RecommendedFeedItem } from '../../app/features/recommendation/model/recommendation'

vi.mock('../../app/features/recommendation/api/recommendations', () => ({ reportRecommendationExposure: vi.fn(async () => {}) }))
const auth = vi.hoisted(() => ({ sessionKey: null as ReturnType<typeof ref<string>> | null }))
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => auth }))

function makeItem(id: string, batchId = 'batch-1'): RecommendedFeedItem {
  return { id, recommendationTracking: { batchId, type: 'game' } } as RecommendedFeedItem
}

const item = makeItem('42')
const Harness = defineComponent({
  setup() {
    const root = ref<HTMLElement | null>(null)
    useRecommendationImpressions(root, ref([item]))
    return { root }
  },
  template: '<div ref="root"><div data-testid="content-feedback-card" data-article-id="42">Work</div></div>'
})

function createDynamicHarness(initialItems: RecommendedFeedItem[], initialActive = true) {
  const items = ref<RecommendedFeedItem[]>(initialItems)
  const active = ref(initialActive)
  const Component = defineComponent({
    setup() {
      const root = ref<HTMLElement | null>(null)
      useRecommendationImpressions(root, () => active.value ? items.value : [])
      return { root, items }
    },
    template: '<div ref="root"><div v-for="entry in items" :key="entry.id" data-testid="content-feedback-card" :data-article-id="entry.id">Work {{ entry.id }}</div></div>'
  })
  return { Component, items, active }
}

describe('recommendation impressions', () => {
  let report: (element: Element, ratio: number) => void
  let observerConstructs: number
  let observeSpy: ReturnType<typeof vi.fn<(target: Element) => void>>
  let unobserveSpy: ReturnType<typeof vi.fn<(target: Element) => void>>
  let disconnectSpy: ReturnType<typeof vi.fn<() => void>>

  beforeEach(() => {
    vi.useFakeTimers()
    auth.sessionKey = ref('member:1')
    vi.mocked(reportRecommendationExposure).mockClear()
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    observerConstructs = 0
    observeSpy = vi.fn<(target: Element) => void>()
    unobserveSpy = vi.fn<(target: Element) => void>()
    disconnectSpy = vi.fn<() => void>()
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: IntersectionObserverCallback) {
        observerConstructs += 1
        report = (target, ratio) => callback([{ target, isIntersecting: ratio > 0, intersectionRatio: ratio } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
      }

      observe(target: Element) {
        observeSpy(target)
      }

      unobserve(target: Element) {
        unobserveSpy(target)
      }

      disconnect() {
        disconnectSpy()
      }
    })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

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
    expect(disconnectSpy).toHaveBeenCalledTimes(1)
    expect(observerConstructs).toBe(2)
    await vi.advanceTimersByTimeAsync(1500)
    expect(reportRecommendationExposure).not.toHaveBeenCalled()
    report(wrapper.get('[data-article-id]').element, 0.8)
    wrapper.unmount()
    expect(disconnectSpy).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(1500)
    expect(reportRecommendationExposure).not.toHaveBeenCalled()
  })

  it('reuses one observer, observes only appended cards, and preserves active dwell timers during pagination', async () => {
    const page1 = [makeItem('42'), makeItem('43')]
    const page2 = [makeItem('44'), makeItem('45')]
    const { Component, items } = createDynamicHarness(page1)
    const wrapper = mount(Component)

    expect(observerConstructs).toBe(1)
    expect(observeSpy).toHaveBeenCalledTimes(2)

    const card42 = wrapper.get('[data-article-id="42"]').element
    report(card42, 0.8)
    await vi.advanceTimersByTimeAsync(600)

    items.value = [...items.value, ...page2]
    await flushPromises()

    expect(observerConstructs).toBe(1)
    expect(disconnectSpy).not.toHaveBeenCalled()
    expect(observeSpy).toHaveBeenCalledTimes(4)
    expect(observeSpy.mock.calls.slice(2).map(([el]) => el.getAttribute('data-article-id'))).toEqual(['44', '45'])

    // Card 42 already dwelled 600ms before append; 600ms more completes 1000ms dwell + 200ms batch flush.
    await vi.advanceTimersByTimeAsync(600)
    expect(reportRecommendationExposure).toHaveBeenCalledWith(page1[0]!.recommendationTracking, ['42'], false, expect.any(Object))

    const card44 = wrapper.get('[data-article-id="44"]').element
    report(card44, 0.8)
    await vi.advanceTimersByTimeAsync(1200)
    expect(reportRecommendationExposure).toHaveBeenCalledWith(page2[0]!.recommendationTracking, ['44'], false, expect.any(Object))
    wrapper.unmount()
  })

  it('unobserves stale cards and cancels timers on empty-list transitions, then re-observes on restore', async () => {
    const { Component, active } = createDynamicHarness([makeItem('42')])
    const wrapper = mount(Component)
    const card42 = wrapper.get('[data-article-id="42"]').element

    expect(observeSpy).toHaveBeenCalledTimes(1)
    report(card42, 0.8)
    await vi.advanceTimersByTimeAsync(600)

    // Simulate inactive tab / transition skeleton: items becomes [] while card stays in DOM.
    active.value = false
    await flushPromises()

    expect(disconnectSpy).not.toHaveBeenCalled()
    expect(unobserveSpy).toHaveBeenCalledWith(card42)
    await vi.advanceTimersByTimeAsync(1500)
    expect(reportRecommendationExposure).not.toHaveBeenCalled()

    // Restoring active state re-observes the card on the same persistent observer.
    active.value = true
    await flushPromises()
    expect(observerConstructs).toBe(1)
    expect(observeSpy).toHaveBeenCalledTimes(2)
    expect(observeSpy).toHaveBeenLastCalledWith(card42)

    report(card42, 0.8)
    await vi.advanceTimersByTimeAsync(1200)
    expect(reportRecommendationExposure).toHaveBeenCalledWith(item.recommendationTracking, ['42'], false, expect.any(Object))
    wrapper.unmount()
  })

  it('reconciles observed cards and cancels old timers on reshuffles and batch ID changes', async () => {
    const { Component, items } = createDynamicHarness([makeItem('42', 'batch-1'), makeItem('43', 'batch-1')])
    const wrapper = mount(Component)
    const card42 = wrapper.get('[data-article-id="42"]').element
    const card43 = wrapper.get('[data-article-id="43"]').element

    report(card42, 0.8)
    report(card43, 0.8)
    await vi.advanceTimersByTimeAsync(600)

    // Reshuffle replaces card 43 with 99 and changes batchId on reused card 42.
    const nextBatch42 = makeItem('42', 'batch-2')
    const nextBatch99 = makeItem('99', 'batch-2')
    items.value = [nextBatch42, nextBatch99]
    await flushPromises()

    expect(observerConstructs).toBe(1)
    expect(disconnectSpy).not.toHaveBeenCalled()
    expect(unobserveSpy).toHaveBeenCalledWith(card42)
    expect(unobserveSpy).toHaveBeenCalledWith(card43)

    // Pending batch-1 timers must not fire after reshuffle.
    await vi.advanceTimersByTimeAsync(1500)
    expect(reportRecommendationExposure).not.toHaveBeenCalled()

    const card99 = wrapper.get('[data-article-id="99"]').element
    expect(observeSpy).toHaveBeenCalledWith(card42)
    expect(observeSpy).toHaveBeenCalledWith(card99)

    report(card42, 0.8)
    report(card99, 0.8)
    await vi.advanceTimersByTimeAsync(1200)
    expect(reportRecommendationExposure).toHaveBeenCalledWith(nextBatch42.recommendationTracking, ['42', '99'], false, expect.any(Object))
    wrapper.unmount()
  })

  it('falls back to querying root on pagination appends when MutationObserver is unavailable', async () => {
    vi.stubGlobal('MutationObserver', undefined)
    const first = makeItem('42')
    const second = makeItem('43')
    const { Component, items } = createDynamicHarness([first])
    const wrapper = mount(Component)

    expect(observerConstructs).toBe(1)
    expect(observeSpy).toHaveBeenCalledTimes(1)

    const card42 = wrapper.get('[data-article-id="42"]').element
    report(card42, 0.8)
    await vi.advanceTimersByTimeAsync(600)

    items.value = [first, second]
    await flushPromises()

    expect(observerConstructs).toBe(1)
    expect(disconnectSpy).not.toHaveBeenCalled()
    expect(observeSpy).toHaveBeenCalledTimes(2)
    expect(observeSpy.mock.calls[1]![0].getAttribute('data-article-id')).toBe('43')

    await vi.advanceTimersByTimeAsync(600)
    expect(reportRecommendationExposure).toHaveBeenCalledWith(first.recommendationTracking, ['42'], false, expect.any(Object))

    const card43 = wrapper.get('[data-article-id="43"]').element
    report(card43, 0.8)
    await vi.advanceTimersByTimeAsync(1200)
    expect(reportRecommendationExposure).toHaveBeenCalledWith(second.recommendationTracking, ['43'], false, expect.any(Object))
    wrapper.unmount()
  })

  it('skips querySelectorAll on childless leaf mutations while observing direct, container, and nested matching cards', async () => {
    const { Component } = createDynamicHarness([makeItem('42'), makeItem('43'), makeItem('44'), makeItem('45'), makeItem('46')])
    const wrapper = mount(Component)
    const rootEl = wrapper.element as HTMLElement

    observeSpy.mockClear()
    unobserveSpy.mockClear()

    // 1. Childless non-matching leaf element skips querySelectorAll on add and remove.
    const leaf = document.createElement('span')
    leaf.textContent = 'meta'
    const leafQuerySpy = vi.spyOn(leaf, 'querySelectorAll')
    rootEl.append(leaf)
    await flushPromises()
    leaf.remove()
    await flushPromises()
    expect(leafQuerySpy).not.toHaveBeenCalled()
    expect(observeSpy).not.toHaveBeenCalled()

    // 2. Direct childless card insertion and removal skips querySelectorAll while still observing/unobserving.
    const directCard = document.createElement('div')
    directCard.setAttribute('data-testid', 'content-feedback-card')
    directCard.setAttribute('data-article-id', '43')
    directCard.textContent = 'Direct'
    const directCardQuerySpy = vi.spyOn(directCard, 'querySelectorAll')
    rootEl.append(directCard)
    await flushPromises()
    expect(observeSpy).toHaveBeenCalledWith(directCard)
    expect(directCardQuerySpy).not.toHaveBeenCalled()

    directCard.remove()
    await flushPromises()
    expect(unobserveSpy).toHaveBeenCalledWith(directCard)
    expect(directCardQuerySpy).not.toHaveBeenCalled()

    // 3. Non-matching container subtree observes and unobserves nested cards.
    const container = document.createElement('section')
    const subtreeCard = document.createElement('div')
    subtreeCard.setAttribute('data-testid', 'content-feedback-card')
    subtreeCard.setAttribute('data-article-id', '44')
    container.append(subtreeCard)
    const containerQuerySpy = vi.spyOn(container, 'querySelectorAll')
    rootEl.append(container)
    await flushPromises()
    expect(containerQuerySpy).toHaveBeenCalledTimes(1)
    expect(observeSpy).toHaveBeenCalledWith(subtreeCard)

    container.remove()
    await flushPromises()
    expect(containerQuerySpy).toHaveBeenCalledTimes(2)
    expect(unobserveSpy).toHaveBeenCalledWith(subtreeCard)

    // 4. Matching element that also contains a nested matching element visits both.
    const outerCard = document.createElement('div')
    outerCard.setAttribute('data-testid', 'content-feedback-card')
    outerCard.setAttribute('data-article-id', '45')
    const innerCard = document.createElement('div')
    innerCard.setAttribute('data-testid', 'content-feedback-card')
    innerCard.setAttribute('data-article-id', '46')
    outerCard.append(innerCard)
    rootEl.append(outerCard)
    await flushPromises()
    expect(observeSpy).toHaveBeenCalledWith(outerCard)
    expect(observeSpy).toHaveBeenCalledWith(innerCard)

    outerCard.remove()
    await flushPromises()
    expect(unobserveSpy).toHaveBeenCalledWith(outerCard)
    expect(unobserveSpy).toHaveBeenCalledWith(innerCard)

    wrapper.unmount()
  })
})
