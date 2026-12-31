import { flushPromises, mount } from '@vue/test-utils'
import InfiniteScrollSentinel from '../../../app/components/content/common/InfiniteScrollSentinel.vue'

describe('InfiniteScrollSentinel', () => {
  let reportIntersection: (intersecting: boolean) => void
  let lastObserverOptions: IntersectionObserverInit | undefined

  beforeEach(() => {
    vi.useFakeTimers()
    lastObserverOptions = undefined
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        lastObserverOptions = options
        reportIntersection = intersecting => callback(
          [{ isIntersecting: intersecting } as IntersectionObserverEntry],
          this as unknown as IntersectionObserver
        )
      }

      observe() {}
      disconnect() {}
    })
  })

  it('loads the next page after a fast second scroll reaches the bottom during the cooldown', async () => {
    const wrapper = mount(InfiniteScrollSentinel, { props: { hasMore: true, silentLoading: true } })
    await flushPromises()
    reportIntersection(true)
    expect(wrapper.emitted('load-more')).toHaveLength(1)

    await wrapper.setProps({ loadingMore: true })
    reportIntersection(false)
    await wrapper.setProps({ loadingMore: false })
    reportIntersection(true)
    expect(wrapper.emitted('load-more')).toHaveLength(1)

    await vi.advanceTimersByTimeAsync(800)
    expect(wrapper.emitted('load-more')).toHaveLength(2)
    await wrapper.setProps({ loadingMore: true })
    await wrapper.setProps({ loadingMore: false })
    await vi.advanceTimersByTimeAsync(5000)
    expect(wrapper.emitted('load-more')).toHaveLength(2)
  })

  it('does not turn loading layout changes into repeated page requests', async () => {
    const wrapper = mount(InfiniteScrollSentinel, { props: { hasMore: true, silentLoading: true } })
    await flushPromises()
    reportIntersection(true)
    await wrapper.setProps({ loadingMore: true })
    reportIntersection(false)
    reportIntersection(true)
    await wrapper.setProps({ loadingMore: false })
    await vi.advanceTimersByTimeAsync(1600)
    expect(wrapper.emitted('load-more')).toHaveLength(1)

    reportIntersection(false)
    reportIntersection(true)
    expect(wrapper.emitted('load-more')).toHaveLength(2)
  })

  it('cancels a queued trigger when automatic loading ends or the component is removed', async () => {
    const wrapper = mount(InfiniteScrollSentinel, { props: { hasMore: true, silentLoading: true } })
    await flushPromises()
    reportIntersection(true)
    await wrapper.setProps({ loadingMore: true })
    reportIntersection(false)
    await wrapper.setProps({ loadingMore: false })
    reportIntersection(true)
    await wrapper.setProps({ autoLoad: false })
    await vi.advanceTimersByTimeAsync(800)
    expect(wrapper.emitted('load-more')).toHaveLength(1)
    expect(wrapper.get('[data-testid="infinite-scroll-continue"]').isVisible()).toBe(true)

    await wrapper.setProps({ autoLoad: true })
    reportIntersection(true)
    expect(wrapper.emitted('load-more')).toHaveLength(2)
    wrapper.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('offers an explicit next-page action when automatic observation has not fired', async () => {
    const wrapper = mount(InfiniteScrollSentinel, { props: { hasMore: true, silentLoading: true } })
    await wrapper.get('[data-testid="infinite-scroll-load-more"]').trigger('click')
    expect(wrapper.emitted('load-more')).toHaveLength(1)
    await wrapper.setProps({ loadingMore: true })
    expect(wrapper.find('[data-testid="infinite-scroll-load-more"]').exists()).toBe(false)
  })

  it('uses the viewport root with a 200px margin by default and opts into the app-content scroll container when requested', async () => {
    const scroller = document.createElement('main')
    scroller.setAttribute('data-testid', 'app-content')
    document.body.append(scroller)
    const defaultWrapper = mount(InfiniteScrollSentinel, {
      attachTo: scroller,
      props: { hasMore: true, silentLoading: true }
    })
    await flushPromises()
    expect(lastObserverOptions?.root).toBeUndefined()
    expect(lastObserverOptions?.rootMargin).toBe('200px 0px')
    defaultWrapper.unmount()

    const scopedWrapper = mount(InfiniteScrollSentinel, {
      attachTo: scroller,
      props: { hasMore: true, silentLoading: true, useScrollRoot: true, rootMarginPx: 640 }
    })
    await flushPromises()
    expect(lastObserverOptions?.root).toBe(scroller)
    expect(lastObserverOptions?.rootMargin).toBe('640px 0px')
    scopedWrapper.unmount()
    scroller.remove()
  })
})
