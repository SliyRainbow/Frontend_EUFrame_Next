import { mount } from '@vue/test-utils'
import { defineComponent, nextTick, ref } from 'vue'
import HomeFeedPanel from '../../../app/components/content/home/HomeFeedPanel.vue'
import type { ContentFeedHandle } from '../../../app/composables/content/useContentFeed'
import type { ContentFeedItem } from '../../../app/features/content/model/feed'
import type { RecommendedFeedItem } from '../../../app/features/recommendation/model/recommendation'

const relayout = vi.fn()
const MasonryGridStub = defineComponent({
  name: 'MasonryGrid',
  inheritAttrs: false,
  props: { items: { type: Array, required: true }, columnBreakpoints: { type: Array, default: () => [] } },
  emits: ['layout-ready'],
  setup(_, { expose }) {
    expose({ relayout })
  },
  template: `
    <div v-bind="$attrs" :data-breakpoints="JSON.stringify(columnBreakpoints)" @click="$emit('layout-ready')">
      <div v-for="item in items" :key="item.id" data-testid="masonry-stub-item">
        <slot :item="item" />
      </div>
    </div>
  `
})

const global = {
  stubs: {
    MasonryGrid: MasonryGridStub,
    MixedContentCard: {
      props: ['item'],
      template: '<div data-testid="mixed-content-card-stub">{{ item.title }}</div>'
    },
    MixedContentCardSkeleton: {
      props: ['index', 'item', 'showReason'],
      template: '<div data-testid="mixed-content-card-skeleton" :data-item-id="item?.id ?? \'\'" :data-item-type="item?.type ?? \'\'" :data-show-reason="String(Boolean(showReason))">skeleton {{ index }}</div>'
    },
    InfiniteScrollSentinel: {
      props: ['hasMore', 'loadingMore'],
      emits: ['load-more'],
      template: '<button data-testid="sentinel-stub" @click="$emit(\'load-more\')">more</button>'
    },
    EmptyState: { template: '<div data-testid="empty-state" />' },
    UIcon: { props: ['name'], template: '<span :name="name" />' }
  }
}

function content(id: number): ContentFeedItem {
  return {
    id,
    authorId: id,
    title: `内容 ${id}`,
    coverUrl: null,
    summary: null,
    type: 'VIDEO',
    viewCount: id,
    likeCount: id,
    commentCount: 0,
    favoriteCount: 0,
    createdAt: null,
    authorNickname: null,
    authorAvatar: null,
    tags: [],
    preview: { kind: 'VIDEO', durationMs: null }
  }
}

function createFeed(overrides: Partial<{
  items: ContentFeedItem[]
  error: unknown
  loaded: boolean
  loadingMore: boolean
  hasMore: boolean
}> = {}): ContentFeedHandle {
  return {
    items: ref(overrides.items ?? []),
    pending: ref(false),
    error: ref(overrides.error),
    nextCursor: ref('cursor'),
    hasMore: ref(overrides.hasMore ?? true),
    loaded: ref(overrides.loaded ?? false),
    updatedAt: ref(0),
    personalized: ref(false),
    loadingMore: ref(overrides.loadingMore ?? false),
    refreshing: ref(false),
    loadInitial: vi.fn(async () => undefined),
    softRefresh: vi.fn(async () => undefined),
    loadMore: vi.fn(async () => undefined),
    autoLoadExhausted: ref(false),
    continueAutoLoad: vi.fn(async () => undefined),
    ensureLoaded: vi.fn(async () => undefined),
    isStale: ref(false),
    invalidate: vi.fn(),
    clear: vi.fn(),
    reshuffle: vi.fn(async () => undefined)
  }
}

function mountPanel(feed: ContentFeedHandle, active = true, channel: 'recommended' | 'latest' = 'recommended') {
  return mount(HomeFeedPanel, {
    props: { feed, active, channel },
    global
  })
}

describe('HomeFeedPanel', () => {
  beforeEach(() => relayout.mockClear())

  it('keeps initial skeleton and layout readiness independent per panel', async () => {
    const recommended = mountPanel(createFeed({ items: [content(1)], loaded: true }), true, 'recommended')
    const latest = mountPanel(createFeed(), false, 'latest')

    expect(recommended.findAll('[data-testid="mixed-content-card-skeleton"]')).toHaveLength(12)
    expect(latest.findAll('[data-testid="mixed-content-card-skeleton"]')).toHaveLength(12)

    await recommended.get('[data-testid="home-card-waterfall-recommended"]').trigger('click')

    expect(recommended.findAll('[data-testid="mixed-content-card-skeleton"]')).toHaveLength(0)
    expect(latest.findAll('[data-testid="mixed-content-card-skeleton"]')).toHaveLength(12)
    expect(recommended.get('[data-testid="home-card-waterfall-stage-recommended"]').classes()).toContain('relative')
  })

  it('uses the shared card width thresholds, caps desktop at four, uses two columns on mobile, and falls back to one on ultra-narrow panels', () => {
    const breakpoints = (columns?: number) => JSON.parse(mount(HomeFeedPanel, {
      props: { feed: createFeed({ items: [content(1)], loaded: true }), active: true, channel: 'recommended', columns },
      global
    }).get('[data-testid="home-card-waterfall-recommended"]').attributes('data-breakpoints')!)

    expect(breakpoints()).toEqual([
      { minWidth: 1168, columns: 4 },
      { minWidth: 872, columns: 3 },
      { minWidth: 304, columns: 2 },
      { minWidth: 0, columns: 1 }
    ])
    expect(breakpoints(6)).toEqual([{ minWidth: 1360, columns: 5 }, ...breakpoints()])
    expect(breakpoints(3)[0]).toEqual({ minWidth: 872, columns: 3 })
    expect(breakpoints(9)).toEqual(breakpoints())
  })

  it('adds six tail skeletons for loadMore and only mounts the active sentinel', () => {
    const active = mountPanel(createFeed({ items: [content(1), content(2)], loaded: true, loadingMore: true }), true)
    const hidden = mountPanel(createFeed({ items: [content(3)], loaded: true }), false, 'latest')

    expect(active.findAll('[data-testid="mixed-content-card-stub"]')).toHaveLength(2)
    expect(active.findAll('[data-testid="mixed-content-card-skeleton"]')).toHaveLength(18)
    expect(active.find('[data-testid="home-feed-sentinel-recommended"]').exists()).toBe(true)
    expect(hidden.find('[data-testid="home-feed-sentinel-latest"]').exists()).toBe(false)
  })

  it('relayouts when a v-show-hidden panel becomes active', async () => {
    const wrapper = mountPanel(createFeed({ items: [content(1)], loaded: true }), false, 'latest')
    relayout.mockClear()

    await wrapper.setProps({ active: true })
    await nextTick()

    expect(relayout).toHaveBeenCalledTimes(1)
  })

  it('retries an initial error through ensureLoaded and never invokes random behavior', async () => {
    const feed = createFeed({ error: new Error('initial failed'), loaded: false })
    const wrapper = mountPanel(feed)

    await wrapper.get('[data-testid="home-feed-retry-recommended"]').trigger('click')

    expect(feed.ensureLoaded).toHaveBeenCalledTimes(1)
    expect(feed.loadInitial).not.toHaveBeenCalled()
    expect(feed.softRefresh).not.toHaveBeenCalled()
  })

  it('keeps content on loadMore error and offers a lightweight retry', async () => {
    const feed = createFeed({ items: [content(1)], loaded: true, error: new Error('more failed') })
    const wrapper = mountPanel(feed)

    expect(wrapper.find('[data-testid="mixed-content-card-stub"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="home-feed-load-more-error-recommended"]').exists()).toBe(true)

    await wrapper.get('[data-testid="home-feed-load-more-retry-recommended"]').trigger('click')

    expect(feed.error.value).toBeUndefined()
    expect(feed.loadMore).toHaveBeenCalledTimes(1)
    expect(feed.loadInitial).not.toHaveBeenCalled()
  })

  it.each(['recommended', 'latest'] as const)('uses the shared content cards for %s', (channel) => {
    const feed = createFeed({ items: [content(1), content(2)], loaded: true })
    const wrapper = mount(HomeFeedPanel, { props: { feed, active: true, channel }, global })
    expect(wrapper.findAll('[data-testid="mixed-content-card-stub"]')).toHaveLength(2)
  })

  it('shows the shimmer skeleton waterfall instead of an opacity mask during shuffling, pre-layouts new items, and recovers immediately on failed shuffle', async () => {
    vi.useFakeTimers()
    const feed = createFeed({ items: [content(1), content(2)], loaded: true })
    const wrapper = mount(HomeFeedPanel, {
      props: { feed, active: true, channel: 'recommended', shuffling: false },
      global
    })

    try {
      // 完成首屏瀑布流就绪，收起初始骨架屏
      await wrapper.get('[data-testid="home-card-waterfall-recommended"]').trigger('click')
      expect(wrapper.find('[data-testid="home-card-waterfall-skeleton-recommended"]').exists()).toBe(false)
      expect(wrapper.get('[data-testid="home-card-waterfall-stage-recommended"]').classes()).toContain('relative')
      relayout.mockClear()

      // 触发「换一换」：不使用 opacity-50 灰蒙遮罩，而是切换至原位流光骨架屏并暂停底部加载哨兵
      await wrapper.setProps({ shuffling: true })
      const panelSection = wrapper.get('[data-testid="home-feed-panel-recommended"]')
      expect(panelSection.classes()).not.toContain('opacity-50')
      expect(panelSection.attributes('data-shuffling')).toBe('true')
      expect(wrapper.find('[data-testid="home-card-waterfall-skeleton-recommended"]').exists()).toBe(true)
      expect(wrapper.findAll('[data-testid="mixed-content-card-skeleton"]')).toHaveLength(12)
      expect(wrapper.get('[data-testid="home-card-waterfall-stage-recommended"]').classes()).toContain('invisible')
      expect(wrapper.find('[data-testid="home-feed-sentinel-recommended"]').exists()).toBe(false)

      // 模拟新批次数据返回并结束 shuffling：经最小防闪驻留与后台 relayout 后揭开新卡片
      ;(feed.items as { value: ContentFeedItem[] }).value = [content(10), content(11)]
      ;(feed.updatedAt as { value: number }).value = 100
      await wrapper.setProps({ shuffling: false })

      await vi.advanceTimersByTimeAsync(220)
      await nextTick()
      await nextTick()

      expect(relayout).toHaveBeenCalled()
      expect(wrapper.find('[data-testid="home-card-waterfall-skeleton-recommended"]').exists()).toBe(false)
      expect(wrapper.get('[data-testid="home-card-waterfall-stage-recommended"]').classes()).toContain('relative')
      expect(wrapper.find('[data-testid="home-feed-sentinel-recommended"]').exists()).toBe(true)

      // 若下一次「换一换」请求失败（快照与 updatedAt 均未变），立即恢复原有卡片而不卡在骨架屏
      await wrapper.setProps({ shuffling: true })
      expect(wrapper.find('[data-testid="home-card-waterfall-skeleton-recommended"]').exists()).toBe(true)

      await wrapper.setProps({ shuffling: false })
      await nextTick()
      expect(wrapper.find('[data-testid="home-card-waterfall-skeleton-recommended"]').exists()).toBe(false)
      expect(wrapper.get('[data-testid="home-card-waterfall-stage-recommended"]').classes()).toContain('relative')
    } finally {
      wrapper.unmount()
      vi.useRealTimers()
    }
  })

  it('resets masonryLayoutReady when loadInitial clears items on viewer login, keeping the skeleton mounted until the new MasonryGrid finishes layout', async () => {
    vi.useFakeTimers()
    const feed = createFeed({ items: [content(1)], loaded: true })
    const wrapper = mountPanel(feed, true, 'recommended')

    try {
      // 游客首屏完成首次排版
      await wrapper.get('[data-testid="home-card-waterfall-recommended"]').trigger('click')
      expect(wrapper.find('[data-testid="home-card-waterfall-skeleton-recommended"]').exists()).toBe(false)

      // 模拟登录后 loadInitial 清空旧快照并发起个性化拉取
      ;(feed.loaded as { value: boolean }).value = false
      ;(feed.items as { value: ContentFeedItem[] }).value = []
      await nextTick()

      expect(wrapper.find('[data-testid="home-card-waterfall-skeleton-recommended"]').exists()).toBe(true)
      expect(wrapper.find('[data-testid="home-card-waterfall-stage-recommended"]').exists()).toBe(false)

      // 个性化新批次返回、新 MasonryGrid 刚挂载尚未完成高度测量时，骨架屏继续托底防止 0px 高度坍缩闪屏
      ;(feed.items as { value: ContentFeedItem[] }).value = [content(42), content(43)]
      ;(feed.loaded as { value: boolean }).value = true
      await nextTick()

      expect(wrapper.find('[data-testid="home-card-waterfall-skeleton-recommended"]').exists()).toBe(true)
      expect(wrapper.get('[data-testid="home-card-waterfall-stage-recommended"]').classes()).toContain('invisible')

      // 新 MasonryGrid 发出 layout-ready 并完成最小防闪驻留后，卸下骨架揭开新瀑布流
      await vi.advanceTimersByTimeAsync(200)
      await wrapper.get('[data-testid="home-card-waterfall-recommended"]').trigger('click')
      await nextTick()

      expect(wrapper.find('[data-testid="home-card-waterfall-skeleton-recommended"]').exists()).toBe(false)
      expect(wrapper.get('[data-testid="home-card-waterfall-stage-recommended"]').classes()).toContain('relative')
    } finally {
      wrapper.unmount()
      vi.useRealTimers()
    }
  })

  it('binds known SSR items to isomorphic skeletons before layout-ready and switches to reason-aligned neutral tracks during personalized shuffle', async () => {
    const items: RecommendedFeedItem[] = Array.from({ length: 12 }, (_, idx) => ({
      ...content(idx + 1),
      type: idx === 0 ? 'MUSIC' : idx === 5 ? 'LITERATURE' : 'VIDEO',
      recommendationReason: { channel: 'INTEREST', subject: '同人' }
    }))
    const feed = createFeed({ items, loaded: true })
    ;(feed.personalized as { value: boolean }).value = true

    const wrapper = mount(HomeFeedPanel, {
      props: { feed, active: true, channel: 'recommended', shuffling: false },
      global
    })

    // 模拟客户端测得桌面 4 列容器宽度后切换为横向最矮列分轨
    const rootEl = wrapper.get('[data-testid="home-feed-panel-recommended"]').element as HTMLElement
    Object.defineProperty(rootEl, 'clientWidth', { configurable: true, value: 1280 })
    await wrapper.setProps({ active: false })
    await wrapper.setProps({ active: true })
    await nextTick()
    await nextTick()

    const tracks = wrapper.findAll('[data-testid="home-skeleton-column-track"]')
    expect(tracks).toHaveLength(4)
    // 首行横向依次放置前 4 个已知真实作品条目（第 1 列首张即为 MUSIC 条目 1，第 2~4 列首张为条目 2~4）
    expect(tracks[0]!.findAll('[data-testid="mixed-content-card-skeleton"]')[0]!.attributes('data-item-id')).toBe('1')
    expect(tracks[0]!.findAll('[data-testid="mixed-content-card-skeleton"]')[0]!.attributes('data-item-type')).toBe('MUSIC')
    expect(tracks[1]!.findAll('[data-testid="mixed-content-card-skeleton"]')[0]!.attributes('data-item-id')).toBe('2')
    expect(tracks[2]!.findAll('[data-testid="mixed-content-card-skeleton"]')[0]!.attributes('data-item-id')).toBe('3')
    expect(tracks[3]!.findAll('[data-testid="mixed-content-card-skeleton"]')[0]!.attributes('data-item-id')).toBe('4')

    // 完成首屏排版后触发「换一换」：在途阶段切换为中性盲态骨架，但继续保留个性化推荐理由顶栏占位
    await wrapper.get('[data-testid="home-card-waterfall-recommended"]').trigger('click')
    await wrapper.setProps({ shuffling: true })

    const shuffleSkeletons = wrapper.findAll('[data-testid="mixed-content-card-skeleton"]')
    expect(shuffleSkeletons).toHaveLength(12)
    expect(shuffleSkeletons.every(node => node.attributes('data-item-id') === '')).toBe(true)
    expect(shuffleSkeletons.every(node => node.attributes('data-show-reason') === 'true')).toBe(true)
    wrapper.unmount()
  })

  it('coalesces ResizeObserver notifications into a single animation frame and cancels pending frames on unmount', async () => {
    let resizeCallback: ResizeObserverCallback | null = null
    const observe = vi.fn()
    const disconnect = vi.fn()
    class MockResizeObserver {
      constructor(callback: ResizeObserverCallback) {
        resizeCallback = callback
      }

      observe = observe
      unobserve = vi.fn()
      disconnect = disconnect
    }

    const scheduledFrames = new Map<number, FrameRequestCallback>()
    let nextFrameId = 1
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb: FrameRequestCallback) => {
      const id = nextFrameId++
      scheduledFrames.set(id, cb)
      return id
    })
    const cancelRafSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id: number) => {
      scheduledFrames.delete(id)
    })
    vi.stubGlobal('ResizeObserver', MockResizeObserver)

    try {
      const wrapper = mountPanel(createFeed(), true, 'recommended')
      const rootEl = wrapper.get('[data-testid="home-feed-panel-recommended"]').element as HTMLElement
      let width = 900
      Object.defineProperty(rootEl, 'clientWidth', { configurable: true, get: () => width })

      expect(observe).toHaveBeenCalledWith(rootEl)
      expect(resizeCallback).not.toBeNull()

      // 同一帧内多次 ResizeObserver 通知仅调度一次 rAF
      resizeCallback!([], {} as ResizeObserver)
      width = 1280
      resizeCallback!([], {} as ResizeObserver)
      expect(rafSpy).toHaveBeenCalledTimes(1)
      expect(wrapper.findAll('[data-testid="home-skeleton-column-track"]')).toHaveLength(0)

      // 执行该帧回调后同步为最新宽度（1280 -> 4 列）
      const firstFrameId = Array.from(scheduledFrames.keys())[0]!
      scheduledFrames.get(firstFrameId)!(16)
      scheduledFrames.delete(firstFrameId)
      await nextTick()
      expect(wrapper.findAll('[data-testid="home-skeleton-column-track"]')).toHaveLength(4)

      // 再次触发 resize 后在帧执行前卸载组件：必须取消待执行帧并断开 observer
      resizeCallback!([], {} as ResizeObserver)
      expect(rafSpy).toHaveBeenCalledTimes(2)
      const pendingFrameId = Array.from(scheduledFrames.keys())[0]!

      wrapper.unmount()
      expect(cancelRafSpy).toHaveBeenCalledWith(pendingFrameId)
      expect(disconnect).toHaveBeenCalledTimes(1)
    } finally {
      rafSpy.mockRestore()
      cancelRafSpy.mockRestore()
      vi.unstubAllGlobals()
    }
  })
})

describe('HomeFeedPanel lazy GSAP loading', () => {
  const MasonryGridCellStub = defineComponent({
    name: 'MasonryGrid',
    inheritAttrs: false,
    props: { items: { type: Array, required: true }, columnBreakpoints: { type: Array, default: () => [] } },
    emits: ['layout-ready'],
    setup(_, { expose }) {
      expose({ relayout })
    },
    template: `
      <div v-bind="$attrs" @click="$emit('layout-ready')">
        <div v-for="item in items" :key="item.id" data-masonry-cell>
          <slot :item="item" />
        </div>
      </div>
    `
  })

  const cellGlobal = {
    stubs: {
      ...global.stubs,
      MasonryGrid: MasonryGridCellStub
    }
  }

  afterEach(() => {
    vi.doUnmock('gsap')
    vi.unstubAllGlobals()
  })

  it('skips loading gsap when prefers-reduced-motion is enabled and clears entering state', async () => {
    vi.resetModules()
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true })))
    const gsapFactory = vi.fn(() => ({
      gsap: { fromTo: vi.fn(), killTweensOf: vi.fn(), set: vi.fn() }
    }))
    vi.doMock('gsap', gsapFactory)

    const { flushPromises } = await import('@vue/test-utils')
    const { default: LazyHomeFeedPanel } = await import('../../../app/components/content/home/HomeFeedPanel.vue')
    const feed = createFeed({ items: [content(1), content(2)], loaded: true })
    const wrapper = mount(LazyHomeFeedPanel, {
      props: { feed, active: true, channel: 'recommended' },
      global: cellGlobal
    })

    await wrapper.get('[data-testid="home-card-waterfall-recommended"]').trigger('click')
    await flushPromises()
    await nextTick()

    expect(gsapFactory).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="home-card-waterfall-stage-recommended"]').classes()).not.toContain('feed-stage-entering')
    wrapper.unmount()
  })

  it('cancels stale entrance animation if a shuffle begins while gsap is loading', async () => {
    vi.resetModules()
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })))
    const gsapMocks = { fromTo: vi.fn(), killTweensOf: vi.fn(), set: vi.fn() }
    let resolveGsap!: (mod: { gsap: typeof gsapMocks }) => void
    const gsapFactory = vi.fn(() => new Promise<{ gsap: typeof gsapMocks }>((resolve) => {
      resolveGsap = resolve
    }))
    vi.doMock('gsap', gsapFactory)

    const { flushPromises } = await import('@vue/test-utils')
    const { default: LazyHomeFeedPanel } = await import('../../../app/components/content/home/HomeFeedPanel.vue')
    const feed = createFeed({ items: [content(1), content(2)], loaded: true })
    const wrapper = mount(LazyHomeFeedPanel, {
      props: { feed, active: true, channel: 'recommended', shuffling: false },
      global: cellGlobal
    })

    await wrapper.get('[data-testid="home-card-waterfall-recommended"]').trigger('click')
    await vi.waitFor(() => expect(gsapFactory).toHaveBeenCalledTimes(1))

    // Rapid update (shuffle starts) while dynamic import is still pending
    await wrapper.setProps({ shuffling: true })
    resolveGsap({ gsap: gsapMocks })
    await flushPromises()
    await nextTick()

    expect(gsapMocks.fromTo).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="home-card-waterfall-stage-recommended"]').classes()).not.toContain('feed-stage-entering')
    wrapper.unmount()
  })

  it('cancels in-flight gsap entrance animation on unmount', async () => {
    vi.resetModules()
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })))
    const gsapMocks = { fromTo: vi.fn(), killTweensOf: vi.fn(), set: vi.fn() }
    let resolveGsap!: (mod: { gsap: typeof gsapMocks }) => void
    const gsapFactory = vi.fn(() => new Promise<{ gsap: typeof gsapMocks }>((resolve) => {
      resolveGsap = resolve
    }))
    vi.doMock('gsap', gsapFactory)

    const { flushPromises } = await import('@vue/test-utils')
    const { default: LazyHomeFeedPanel } = await import('../../../app/components/content/home/HomeFeedPanel.vue')
    const feed = createFeed({ items: [content(1)], loaded: true })
    const wrapper = mount(LazyHomeFeedPanel, {
      props: { feed, active: true, channel: 'recommended' },
      global: cellGlobal
    })

    await wrapper.get('[data-testid="home-card-waterfall-recommended"]').trigger('click')
    await vi.waitFor(() => expect(gsapFactory).toHaveBeenCalledTimes(1))

    wrapper.unmount()
    resolveGsap({ gsap: gsapMocks })
    await flushPromises()

    expect(gsapMocks.fromTo).not.toHaveBeenCalled()
  })

  it('resets feedEntering when dynamic gsap import fails so cards never stay hidden', async () => {
    vi.resetModules()
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false })))
    const gsapFactory = vi.fn(() => Promise.reject(new Error('chunk load failed')))
    vi.doMock('gsap', gsapFactory)

    const { flushPromises } = await import('@vue/test-utils')
    const { default: LazyHomeFeedPanel } = await import('../../../app/components/content/home/HomeFeedPanel.vue')
    const feed = createFeed({ items: [content(1)], loaded: true })
    const wrapper = mount(LazyHomeFeedPanel, {
      props: { feed, active: true, channel: 'recommended' },
      global: cellGlobal
    })

    await wrapper.get('[data-testid="home-card-waterfall-recommended"]').trigger('click')
    await flushPromises()
    await nextTick()

    expect(gsapFactory).toHaveBeenCalledTimes(1)
    expect(wrapper.get('[data-testid="home-card-waterfall-stage-recommended"]').classes()).not.toContain('feed-stage-entering')
    wrapper.unmount()
  })
})
