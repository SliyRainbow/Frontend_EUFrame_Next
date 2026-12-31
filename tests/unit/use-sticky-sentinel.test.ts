/**
 * 吸顶哨兵观察（useStickySentinel）与滚动布局读取回归测试。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import { useStickySentinel } from '../../app/composables/ui/useStickySentinel'
import ContentDiscoveryFeed from '../../app/components/content/common/ContentDiscoveryFeed.vue'
import StorefrontCatalog from '../../app/components/commerce/StorefrontCatalog.vue'
import type { ContentFeedHandle } from '../../app/composables/content/useContentFeed'
import type { ContentFeedItem } from '../../app/features/content/model/feed'
import type { Fetcher } from '../../app/services/http'

interface FakeEntryInput {
  isIntersecting: boolean
  top: number
  rootTop?: number | null
}

class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = []
  observed: Element[] = []
  disconnected = false

  constructor(
    readonly callback: IntersectionObserverCallback,
    readonly options?: IntersectionObserverInit
  ) {
    FakeIntersectionObserver.instances.push(this)
  }

  observe(element: Element) {
    this.observed.push(element)
  }

  unobserve(element: Element) {
    this.observed = this.observed.filter(item => item !== element)
  }

  disconnect() {
    this.disconnected = true
  }

  takeRecords(): IntersectionObserverEntry[] {
    return []
  }

  trigger(entries: FakeEntryInput[]) {
    const target = this.observed[0] ?? document.createElement('div')
    const mapped = entries.map(item => ({
      isIntersecting: item.isIntersecting,
      boundingClientRect: { top: item.top } as DOMRectReadOnly,
      rootBounds: item.rootTop === null ? null : ({ top: item.rootTop ?? 64 } as DOMRectReadOnly),
      target
    })) as unknown as IntersectionObserverEntry[]
    this.callback(mapped, this as unknown as IntersectionObserver)
  }
}

function createFakeFeed(): ContentFeedHandle {
  return {
    items: ref<ContentFeedItem[]>([]),
    pending: ref(false),
    loadingMore: ref(false),
    loaded: ref(true),
    error: ref<unknown>(null),
    hasMore: ref(false),
    autoLoadExhausted: ref(false),
    loadInitial: vi.fn(async () => {}),
    loadMore: vi.fn(async () => {}),
    continueAutoLoad: vi.fn(async () => {}),
    softRefresh: vi.fn(async () => {}),
    reshuffle: vi.fn(async () => {})
  } as unknown as ContentFeedHandle
}

describe('useStickySentinel', () => {
  const originalIntersectionObserver = globalThis.IntersectionObserver

  beforeEach(() => {
    FakeIntersectionObserver.instances = []
    globalThis.IntersectionObserver = FakeIntersectionObserver as unknown as typeof IntersectionObserver
  })

  afterEach(() => {
    globalThis.IntersectionObserver = originalIntersectionObserver
  })

  it('observes sentinel against nearest app-content root and toggles isStuck only above the top edge', async () => {
    let stuck!: ReturnType<typeof useStickySentinel>
    const wrapper = mount(defineComponent({
      setup() {
        const sentinel = ref<HTMLElement | null>(null)
        stuck = useStickySentinel(sentinel)
        return () => h('main', { 'data-testid': 'app-content' }, [
          h('div', { 'ref': sentinel, 'data-testid': 'sentinel' })
        ])
      }
    }))
    await nextTick()

    expect(FakeIntersectionObserver.instances).toHaveLength(1)
    const observer = FakeIntersectionObserver.instances[0]!
    expect(observer.options).toEqual({
      root: wrapper.get('[data-testid="app-content"]').element,
      threshold: 0,
      rootMargin: '-1px 0px 0px 0px'
    })
    expect(observer.observed).toEqual([wrapper.get('[data-testid="sentinel"]').element])
    expect(stuck.value).toBe(false)

    // Scrolled above top edge -> stuck
    observer.trigger([{ isIntersecting: false, top: 63, rootTop: 64 }])
    expect(stuck.value).toBe(true)

    // Back in view -> not stuck
    observer.trigger([{ isIntersecting: true, top: 80, rootTop: 64 }])
    expect(stuck.value).toBe(false)

    // Below viewport -> not stuck even though isIntersecting is false
    observer.trigger([{ isIntersecting: false, top: 900, rootTop: 64 }])
    expect(stuck.value).toBe(false)

    // Null rootBounds falls back to 0
    observer.trigger([{ isIntersecting: false, top: 10, rootTop: null }])
    expect(stuck.value).toBe(false)
    observer.trigger([{ isIntersecting: false, top: -1, rootTop: null }])
    expect(stuck.value).toBe(true)
  })

  it('attaches cleanly to late-mounted sentinels and disconnects previous observers on toggle or unmount', async () => {
    const visible = ref(false)
    let stuck!: ReturnType<typeof useStickySentinel>
    const wrapper = mount(defineComponent({
      setup() {
        const sentinel = ref<HTMLElement | null>(null)
        stuck = useStickySentinel(sentinel)
        return () => h('main', { 'data-testid': 'app-content' }, [
          visible.value ? h('div', { 'ref': sentinel, 'data-testid': 'sentinel' }) : null
        ])
      }
    }))

    expect(FakeIntersectionObserver.instances).toHaveLength(0)
    expect(stuck.value).toBe(false)

    visible.value = true
    await nextTick()
    expect(FakeIntersectionObserver.instances).toHaveLength(1)
    const firstObserver = FakeIntersectionObserver.instances[0]!
    firstObserver.trigger([{ isIntersecting: false, top: -5, rootTop: 0 }])
    expect(stuck.value).toBe(true)

    // Unmounting sentinel disconnects observer and resets stuck to false
    visible.value = false
    await nextTick()
    expect(firstObserver.disconnected).toBe(true)
    expect(stuck.value).toBe(false)

    // Remounting attaches a fresh observer
    visible.value = true
    await nextTick()
    expect(FakeIntersectionObserver.instances).toHaveLength(2)
    const secondObserver = FakeIntersectionObserver.instances[1]!
    expect(secondObserver.disconnected).toBe(false)

    wrapper.unmount()
    expect(secondObserver.disconnected).toBe(true)
  })

  it('defaults isStuck to false without throwing when IntersectionObserver is unavailable', async () => {
    globalThis.IntersectionObserver = undefined as unknown as typeof IntersectionObserver
    let stuck!: ReturnType<typeof useStickySentinel>
    expect(() => mount(defineComponent({
      setup() {
        const sentinel = ref<HTMLElement | null>(null)
        stuck = useStickySentinel(sentinel)
        return () => h('main', { 'data-testid': 'app-content' }, [h('div', { ref: sentinel })])
      }
    }))).not.toThrow()
    await nextTick()
    expect(stuck.value).toBe(false)
  })

  it('defaults isStuck to false without throwing when no app-content ancestor exists', async () => {
    let stuck!: ReturnType<typeof useStickySentinel>
    expect(() => mount(defineComponent({
      setup() {
        const sentinel = ref<HTMLElement | null>(null)
        stuck = useStickySentinel(sentinel)
        return () => h('div', [h('div', { ref: sentinel })])
      }
    }))).not.toThrow()
    await nextTick()
    expect(FakeIntersectionObserver.instances).toHaveLength(0)
    expect(stuck.value).toBe(false)
  })
})

describe('Sticky sentinel scroll layout-read regression', () => {
  const originalIntersectionObserver = globalThis.IntersectionObserver
  const originalFetch = (globalThis as { $fetch?: Fetcher }).$fetch

  beforeEach(() => {
    resetNuxtImportMocks()
    FakeIntersectionObserver.instances = []
    globalThis.IntersectionObserver = FakeIntersectionObserver as unknown as typeof IntersectionObserver
  })

  afterEach(() => {
    globalThis.IntersectionObserver = originalIntersectionObserver
    if (originalFetch === undefined) {
      delete (globalThis as { $fetch?: Fetcher }).$fetch
    } else {
      ;(globalThis as { $fetch?: Fetcher }).$fetch = originalFetch
    }
  })

  it('ContentDiscoveryFeed updates data-stuck via IntersectionObserver and performs zero getBoundingClientRect calls on scroll', async () => {
    const feed = createFakeFeed()
    const wrapper = mount(defineComponent({
      setup() {
        return () => h('main', { 'data-testid': 'app-content' }, [
          h(ContentDiscoveryFeed, { type: 'VIDEO', feed })
        ])
      }
    }), {
      global: {
        stubs: {
          UIcon: { props: ['name'], template: '<span :name="name" />' },
          NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
          InfiniteScrollSentinel: true
        }
      }
    })
    await flushPromises()

    const appContent = wrapper.get('[data-testid="app-content"]').element as HTMLElement
    const header = wrapper.get('[data-testid="content-feed-header"]')
    expect(header.attributes('data-stuck')).toBe('false')

    const stickyObserver = FakeIntersectionObserver.instances.find(
      instance => instance.options?.root === appContent && instance.options?.rootMargin === '-1px 0px 0px 0px'
    )
    expect(stickyObserver).toBeDefined()

    stickyObserver!.trigger([{ isIntersecting: false, top: 50, rootTop: 64 }])
    await nextTick()
    expect(header.attributes('data-stuck')).toBe('true')

    stickyObserver!.trigger([{ isIntersecting: true, top: 100, rootTop: 64 }])
    await nextTick()
    expect(header.attributes('data-stuck')).toBe('false')

    const rectSpy = vi.spyOn(Element.prototype, 'getBoundingClientRect')
    for (let i = 0; i < 5; i++) {
      appContent.dispatchEvent(new Event('scroll'))
    }
    expect(rectSpy).not.toHaveBeenCalled()
    rectSpy.mockRestore()
  })

  it('StorefrontCatalog updates data-stuck via IntersectionObserver, recovers after initial error, and performs zero getBoundingClientRect calls on scroll', async () => {
    let failInitial = true
    const mockFetch = vi.fn(async (url: string) => {
      if (url === '/api/v1/commerce/storefront/products') {
        if (failInitial) throw new Error('network error')
        return { data: { content: [], totalElements: 0, totalPages: 0, number: 0, size: 20 } }
      }
      if (url === '/api/v1/commerce/storefront/categories') {
        return { data: [] }
      }
      throw new Error(`Unexpected request: ${url}`)
    })
    ;(globalThis as { $fetch?: Fetcher }).$fetch = mockFetch as unknown as Fetcher

    const wrapper = mount(defineComponent({
      setup() {
        return () => h('main', { 'data-testid': 'app-content' }, [
          h(StorefrontCatalog)
        ])
      }
    }), {
      global: {
        stubs: {
          UIcon: { props: ['name'], template: '<span :name="name" />' },
          NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
          StorefrontDiscovery: true,
          InfiniteScrollSentinel: true
        }
      }
    })
    await flushPromises()

    // Initial load failed -> error screen shown, filter bar not yet mounted
    expect(wrapper.find('[data-testid="market-load-error"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="market-filter-bar"]').exists()).toBe(false)

    // Recover from error -> filter bar & sentinel mount late
    failInitial = false
    await wrapper.get('[data-testid="market-load-error"] md-filled-button').trigger('click')
    await flushPromises()
    await nextTick()

    const appContent = wrapper.get('[data-testid="app-content"]').element as HTMLElement
    const filterBar = wrapper.get('[data-testid="market-filter-bar"]')
    expect(filterBar.attributes('data-stuck')).toBe('false')

    const stickyObserver = FakeIntersectionObserver.instances.find(
      instance => instance.options?.root === appContent && instance.options?.rootMargin === '-1px 0px 0px 0px'
    )
    expect(stickyObserver).toBeDefined()

    // Below viewport stays unstuck
    stickyObserver!.trigger([{ isIntersecting: false, top: 800, rootTop: 64 }])
    await nextTick()
    expect(filterBar.attributes('data-stuck')).toBe('false')

    // Above top edge becomes stuck
    stickyObserver!.trigger([{ isIntersecting: false, top: 40, rootTop: 64 }])
    await nextTick()
    expect(filterBar.attributes('data-stuck')).toBe('true')

    const rectSpy = vi.spyOn(Element.prototype, 'getBoundingClientRect')
    for (let i = 0; i < 5; i++) {
      appContent.dispatchEvent(new Event('scroll'))
    }
    expect(rectSpy).not.toHaveBeenCalled()
    rectSpy.mockRestore()
  })
})
