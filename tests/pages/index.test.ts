/**
 * 首页三个频道：推荐（登录且开着个性化的按兴趣推荐，其余是随时间衰减的热度）/ 最新 / 关注。
 *
 * 钉住：推荐与最新各自一份 feed、最新懒加载；推荐走推荐接口、带着会话种子翻页；换了查看者，正在看的频道立刻重取；
 * 关注频道点开过才挂载、不走 useContentFeed；
 * 「换一换」只属于推荐——交给 feed 的 reshuffle（服务端按新种子打乱、之后能接着翻），
 * 在「最新」「关注」上不出现（以前在最新上点它会把列表换成热门、还断了翻页）；
 * 卡片上的「不感兴趣」只给按他本人兴趣排的推荐，兴趣引导只给登录的人、选好后重取推荐；
 * 三个频道各记各的滚动位置，切回来还在原处。
 * 用户主题里的首页：频道的先后与显隐、横幅的样子、每行几列都跟着主题走；正看着的频道被藏了就换到第一个看得见的。
 */
import { mount } from '@vue/test-utils'
import { defineComponent, nextTick, ref } from 'vue'
import { resetNuxtImportMocks, useState } from '#imports'
import IndexPage from '../../app/pages/index.vue'
import type { ContentFeedHandle, UseContentFeedOptions } from '../../app/composables/content/useContentFeed'
import type { ContentFeedItem } from '../../app/features/content/model/feed'
import { normalizeThemeSettings } from '../../app/features/theme/model/settings'

const mocks = vi.hoisted(() => ({
  useContentFeed: vi.fn(),
  fetchRecommendations: vi.fn()
}))

vi.mock('../../app/composables/content/useContentFeed', () => ({
  useContentFeed: mocks.useContentFeed
}))
vi.mock('../../app/features/recommendation/api/recommendations', () => ({
  fetchRecommendations: mocks.fetchRecommendations
}))

const HomeFeedPanelStub = defineComponent({
  name: 'HomeFeedPanel',
  props: ['channel', 'feed', 'active', 'shuffling', 'columns'],
  template: '<section :data-testid="`home-feed-panel-${channel}`" :data-active="String(active)" :data-columns="columns" :data-shuffling="String(Boolean(shuffling))">{{ feed.items.value.map(item => item.title).join(",") }}</section>'
})

const InterestOnboardingStub = defineComponent({
  name: 'InterestOnboarding',
  emits: ['completed'],
  template: '<section data-testid="interest-onboarding-stub" @click="$emit(\'completed\')" />'
})

const HomeFollowingPanelStub = defineComponent({
  name: 'HomeFollowingPanel',
  props: ['active'],
  template: '<section data-testid="home-following-panel" :data-active="String(active)" />'
})

const global = {
  stubs: {
    HomeFeedPanel: HomeFeedPanelStub,
    HomeFollowingPanel: HomeFollowingPanelStub,
    InterestOnboarding: InterestOnboardingStub,
    NuxtLink: {
      props: ['to'],
      template: '<a :href="to"><slot /></a>'
    },
    UIcon: {
      props: ['name'],
      template: '<span :name="name" />'
    }
  }
}

function content(id: number, title = `首页资源 ${id}`): ContentFeedItem {
  return {
    id,
    authorId: id,
    title,
    coverUrl: `/covers/home-${id}.jpg`,
    summary: null,
    type: 'VIDEO',
    viewCount: id * 10,
    likeCount: id,
    commentCount: 0,
    favoriteCount: 0,
    createdAt: `2026-07-${String(id).padStart(2, '0')}T12:00:00`,
    authorNickname: `作者 ${id}`,
    authorAvatar: null,
    tags: [],
    preview: { kind: 'VIDEO', durationMs: 83000 }
  }
}

function createFeed(items: ContentFeedItem[] = []): ContentFeedHandle {
  return {
    items: ref(items),
    pending: ref(false),
    error: ref<unknown>(undefined),
    nextCursor: ref<string | null>('cursor-before-random'),
    hasMore: ref(true),
    loaded: ref(items.length > 0),
    updatedAt: ref(0),
    personalized: ref(false),
    loadingMore: ref(false),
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

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('IndexPage home channels', () => {
  let recommendedFeed: ContentFeedHandle
  let latestFeed: ContentFeedHandle

  beforeEach(() => {
    resetNuxtImportMocks()
    useState<'recommended' | 'latest' | 'following'>('home-active-feed-tab', () => 'recommended').value = 'recommended'
    recommendedFeed = createFeed([content(1, '推荐缓存')])
    latestFeed = createFeed()
    mocks.useContentFeed.mockReset()
    mocks.useContentFeed.mockImplementation((options: UseContentFeedOptions) => (
      options.sort === 'trending' ? recommendedFeed : latestFeed
    ))
  })

  it('labels the channels 推荐 / 最新 / 关注 and backs 推荐 with the trending ranking', () => {
    const wrapper = mount(IndexPage, { global })

    expect(wrapper.get('[data-testid="home-recommended-button"]').text()).toContain('推荐')
    expect(wrapper.get('[data-testid="home-latest-button"]').text()).toContain('最新')
    expect(wrapper.get('[data-testid="home-following-button"]').text()).toContain('关注')
    expect(mocks.useContentFeed).toHaveBeenNthCalledWith(1, expect.objectContaining({
      cacheKey: 'home-feed:recommended', sort: 'trending', immediate: true
    }))
    expect(mocks.useContentFeed).toHaveBeenNthCalledWith(2, expect.objectContaining({
      cacheKey: 'home-feed:latest', sort: 'latest', immediate: false
    }))
    expect(latestFeed.ensureLoaded).not.toHaveBeenCalled()
    expect(wrapper.findAllComponents(HomeFeedPanelStub)).toHaveLength(1)
    expect(wrapper.get('[data-testid="home-feed-panel-recommended"]').attributes('data-active')).toBe('true')
    expect(wrapper.find('[data-testid="home-feed-stage-latest"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="home-feed-panel-latest"]').exists()).toBe(false)
  })

  it('defers mounting the hidden latest feed panel until activated and retains it afterwards', async () => {
    const wrapper = mount(IndexPage, { global })

    expect(wrapper.findAllComponents(HomeFeedPanelStub)).toHaveLength(1)
    expect(wrapper.find('[data-testid="home-feed-stage-recommended"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="home-feed-stage-latest"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="home-feed-stage-following"]').exists()).toBe(false)

    await wrapper.get('[data-testid="home-latest-button"]').trigger('click')
    await nextTick()

    expect(wrapper.findAllComponents(HomeFeedPanelStub)).toHaveLength(2)
    expect(wrapper.find('[data-testid="home-feed-stage-latest"]').exists()).toBe(true)
    const latestPanel = wrapper.findAllComponents(HomeFeedPanelStub)[1]!
    expect(wrapper.get('[data-testid="home-feed-panel-latest"]').attributes('data-active')).toBe('true')
    expect(wrapper.get('[data-testid="home-feed-panel-recommended"]').attributes('data-active')).toBe('false')

    await wrapper.get('[data-testid="home-recommended-button"]').trigger('click')
    await nextTick()

    // 激活过一次后保持常驻，不卸载重建
    expect(wrapper.findAllComponents(HomeFeedPanelStub)).toHaveLength(2)
    expect(wrapper.find('[data-testid="home-feed-stage-latest"]').exists()).toBe(true)
    expect(wrapper.findAllComponents(HomeFeedPanelStub)[1]!.vm).toBe(latestPanel.vm)
    expect(wrapper.get('[data-testid="home-feed-panel-latest"]').attributes('data-active')).toBe('false')
    expect(wrapper.get('[data-testid="home-feed-panel-recommended"]').attributes('data-active')).toBe('true')
  })

  it('plays channel-specific MD3 micro-FX on click without outer pulse waves on 最新 or startup animations on mount', async () => {
    vi.useFakeTimers()
    const wrapper = mount(IndexPage, { global })
    try {
      const recommendedBtn = wrapper.get('[data-testid="home-recommended-button"]')
      const latestBtn = wrapper.get('[data-testid="home-latest-button"]')
      const followingBtn = wrapper.get('[data-testid="home-following-button"]')

      // 首屏挂载：推荐为静态实心三芒星，最新/关注为静态线框，均带水波纹且不自动播放动效或火花粒子
      expect(recommendedBtn.find('md-ripple').exists()).toBe(true)
      expect(latestBtn.find('md-ripple').exists()).toBe(true)
      expect(followingBtn.find('md-ripple').exists()).toBe(true)
      expect(recommendedBtn.get('.home-tab-icon-slot').attributes('data-filled')).toBe('true')
      expect(recommendedBtn.get('.home-tab-icon-slot').attributes('data-animating')).toBe('false')
      expect(recommendedBtn.findAll('[data-testid="home-tab-spark-particle"]')).toHaveLength(0)
      expect(latestBtn.get('.home-tab-icon-slot').attributes('data-filled')).toBe('false')
      expect(followingBtn.get('.home-tab-icon-slot').attributes('data-filled')).toBe('false')

      // 点击「最新」：表盘与镂空分针播放快拨归位动效，不渲染外围光波环，旧频道平静退回线框
      await latestBtn.trigger('click')
      await nextTick()
      expect(latestBtn.get('.home-tab-icon-slot').attributes('data-filled')).toBe('true')
      expect(latestBtn.get('.home-tab-icon-slot').attributes('data-animating')).toBe('true')
      expect(latestBtn.find('.clock-body').exists()).toBe(true)
      expect(latestBtn.find('.clock-minute-hand').exists()).toBe(true)
      expect(latestBtn.findAll('[data-testid="home-tab-spark-particle"]')).toHaveLength(0)
      expect(recommendedBtn.get('.home-tab-icon-slot').attributes('data-filled')).toBe('false')
      expect(recommendedBtn.get('.home-tab-icon-slot').attributes('data-animating')).toBe('false')

      // 点击「关注」：前景主人物与左右伙伴分组渲染并播放错位聚拢动效
      await followingBtn.trigger('click')
      await nextTick()
      expect(followingBtn.get('.home-tab-icon-slot').attributes('data-filled')).toBe('true')
      expect(followingBtn.get('.home-tab-icon-slot').attributes('data-animating')).toBe('true')
      expect(followingBtn.find('.person-center').exists()).toBe(true)
      expect(followingBtn.find('.person-left').exists()).toBe(true)
      expect(followingBtn.find('.person-right').exists()).toBe(true)

      // 点击「推荐」：三颗星错峰弹跳并迸出 3 颗微火花，播放结束后自动卸载粒子节点
      await recommendedBtn.trigger('click')
      await nextTick()
      expect(recommendedBtn.get('.home-tab-icon-slot').attributes('data-animating')).toBe('true')
      expect(recommendedBtn.findAll('[data-testid="home-tab-spark-particle"]')).toHaveLength(3)

      await vi.advanceTimersByTimeAsync(560)
      await nextTick()
      expect(recommendedBtn.get('.home-tab-icon-slot').attributes('data-animating')).toBe('false')
      expect(recommendedBtn.findAll('[data-testid="home-tab-spark-particle"]')).toHaveLength(0)

      // 重复点击当前已激活的「推荐」仍可重播一次微火花反馈，但不重复触发拉取
      vi.mocked(recommendedFeed.ensureLoaded).mockClear()
      await recommendedBtn.trigger('click')
      await nextTick()
      expect(recommendedBtn.findAll('[data-testid="home-tab-spark-particle"]')).toHaveLength(3)
      expect(recommendedFeed.ensureLoaded).not.toHaveBeenCalled()
    } finally {
      wrapper.unmount()
      vi.useRealTimers()
    }
  })

  it('pages 推荐 through the recommendation api with the session seed and the abort signal', async () => {
    const page = { items: [], nextCursor: null, hasMore: false, size: 20, seed: 5 }
    mocks.fetchRecommendations.mockResolvedValue(page)
    mount(IndexPage, { global })
    const options = mocks.useContentFeed.mock.calls[0]![0] as UseContentFeedOptions
    const controller = new AbortController()

    const result = await options.fetchFeed!(
      { sort: 'trending', size: 20, seed: 5, apiBase: 'https://api.example' },
      { signal: controller.signal }
    )

    expect(result).toBe(page)
    expect(mocks.fetchRecommendations).toHaveBeenCalledWith(
      { cursor: undefined, size: 20, seed: 5 },
      { apiBase: 'https://api.example', fetcher: undefined, signal: controller.signal }
    )
  })

  it('reloads the channel on screen when the viewer changes, so nobody keeps the previous viewer feed', async () => {
    const viewer = useState<{ id: string } | null>('auth-session-user', () => null)
    viewer.value = null
    const wrapper = mount(IndexPage, { global })

    viewer.value = { id: '7' }
    await nextTick()
    expect(recommendedFeed.loadInitial).toHaveBeenCalledOnce()

    // 在别的频道时只重取那个频道
    await wrapper.get('[data-testid="home-latest-button"]').trigger('click')
    viewer.value = null
    await nextTick()
    expect(latestFeed.loadInitial).toHaveBeenCalledOnce()
    expect(recommendedFeed.loadInitial).toHaveBeenCalledOnce()
  })

  it('reloads after login completes the viewer role and after the same account session changes', async () => {
    const viewer = useState<{ id: string, role: string } | null>('auth-session-user', () => null)
    const revision = useState<number>('auth-session-revision', () => 0)
    viewer.value = null
    const wrapper = mount(IndexPage, { global })

    viewer.value = { id: '7', role: '' }
    await nextTick()
    expect(recommendedFeed.loadInitial).toHaveBeenCalledTimes(1)

    viewer.value = { id: '7', role: 'USER' }
    await nextTick()
    expect(recommendedFeed.loadInitial).toHaveBeenCalledTimes(2)

    viewer.value = { id: '7', role: 'USER' }
    await nextTick()
    expect(recommendedFeed.loadInitial).toHaveBeenCalledTimes(2)

    await wrapper.get('[data-testid="home-latest-button"]').trigger('click')
    revision.value++
    await nextTick()
    expect(latestFeed.loadInitial).toHaveBeenCalledOnce()
    expect(recommendedFeed.loadInitial).toHaveBeenCalledTimes(2)
  })

  it('mounts the following panel only after that tab is opened, and never treats it as a content feed', async () => {
    const wrapper = mount(IndexPage, { global })
    // 没点开过就不该挂载：关注动态要登录才有数据，不能让每个访客都为它付一次请求
    expect(wrapper.find('[data-testid="home-feed-stage-following"]').exists()).toBe(false)

    await wrapper.get('[data-testid="home-following-button"]').trigger('click')

    expect(wrapper.find('[data-testid="home-feed-stage-following"]').exists()).toBe(true)
    expect(wrapper.getComponent(HomeFollowingPanelStub).props('active')).toBe(true)
    // 关注频道不走 useContentFeed，也就没有第三次调用
    expect(mocks.useContentFeed).toHaveBeenCalledTimes(2)
    expect(recommendedFeed.ensureLoaded).not.toHaveBeenCalled()
    expect(latestFeed.ensureLoaded).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="home-recommended-button"]').trigger('click')
    expect(wrapper.getComponent(HomeFollowingPanelStub).props('active')).toBe(false)
  })

  it('mounts the following panel immediately when the homepage opens on the following tab', () => {
    useState<'recommended' | 'latest' | 'following'>('home-active-feed-tab', () => 'recommended').value = 'following'
    const wrapper = mount(IndexPage, { global })

    expect(wrapper.find('[data-testid="home-feed-stage-following"]').exists()).toBe(true)
    expect(wrapper.getComponent(HomeFollowingPanelStub).props('active')).toBe(true)
    expect(mocks.useContentFeed).toHaveBeenNthCalledWith(1, expect.objectContaining({
      cacheKey: 'home-feed:recommended', immediate: false
    }))
    expect(mocks.useContentFeed).toHaveBeenNthCalledWith(2, expect.objectContaining({
      cacheKey: 'home-feed:latest', immediate: false
    }))
  })

  it('switches immediately, loads latest on demand, and returns to the cached panel', async () => {
    const latestRequest = deferred<void>()
    vi.mocked(latestFeed.ensureLoaded).mockReturnValueOnce(latestRequest.promise)
    const wrapper = mount(IndexPage, { global })
    const panels = wrapper.findAllComponents(HomeFeedPanelStub)

    void wrapper.get('[data-testid="home-latest-button"]').trigger('click')
    await nextTick()

    expect(wrapper.get('[data-testid="home-feed-panel-latest"]').attributes('data-active')).toBe('true')
    expect(latestFeed.ensureLoaded).toHaveBeenCalledTimes(1)

    latestRequest.resolve()
    await nextTick()
    await wrapper.get('[data-testid="home-recommended-button"]').trigger('click')

    expect(recommendedFeed.ensureLoaded).toHaveBeenCalledTimes(1)
    expect(wrapper.get('[data-testid="home-feed-panel-recommended"]').text()).toContain('推荐缓存')
    expect(wrapper.findAllComponents(HomeFeedPanelStub)[0]!.vm).toBe(panels[0]!.vm)
    expect(recommendedFeed.loadInitial).not.toHaveBeenCalled()
    expect(latestFeed.loadInitial).not.toHaveBeenCalled()
  })

  it('remembers where each channel was scrolled to and returns there', async () => {
    vi.useFakeTimers()
    const host = document.createElement('div')
    host.dataset.testid = 'app-content'
    document.body.appendChild(host)
    let scrollTop = 0
    Object.defineProperty(host, 'scrollTop', { configurable: true, get: () => scrollTop, set: (value: number) => { scrollTop = value } })
    const wrapper = mount(IndexPage, { global, attachTo: host })
    // 哨兵在内容里的位置固定：滚动时它相对容器往上走
    const sentinel = wrapper.get('[data-testid="home-channel-sentinel"]').element as HTMLElement
    vi.spyOn(sentinel, 'getBoundingClientRect').mockImplementation(() => ({ top: 300 - scrollTop }) as DOMRect)
    Object.defineProperty(sentinel, 'offsetHeight', { configurable: true, get: () => 1 })

    async function switchTo(testId: string) {
      await wrapper.get(`[data-testid="${testId}"]`).trigger('click')
      await vi.advanceTimersByTimeAsync(300)
      await nextTick()
    }

    try {
      scrollTop = 2000
      await switchTo('home-latest-button')
      // 没去过的「最新」从头看，吸顶栏贴合视口顶沿不留头图缝隙：300 + 1
      expect(scrollTop).toBe(301)

      scrollTop = 900
      await switchTo('home-recommended-button')
      expect(scrollTop).toBe(2000)

      await switchTo('home-latest-button')
      expect(scrollTop).toBe(900)
    } finally {
      wrapper.unmount()
      host.remove()
      vi.useRealTimers()
    }
  })

  it('offers 换一换 only on 推荐', async () => {
    const wrapper = mount(IndexPage, { global })
    expect(wrapper.find('[data-testid="home-refresh-button"]').exists()).toBe(true)

    await wrapper.get('[data-testid="home-latest-button"]').trigger('click')
    expect(wrapper.find('[data-testid="home-refresh-button"]').exists()).toBe(false)

    await wrapper.get('[data-testid="home-following-button"]').trigger('click')
    expect(wrapper.find('[data-testid="home-refresh-button"]').exists()).toBe(false)

    await wrapper.get('[data-testid="home-recommended-button"]').trigger('click')
    expect(wrapper.find('[data-testid="home-refresh-button"]').exists()).toBe(true)
  })

  it('hands 换一换 to the recommended feed and spins until it settles, leaving 最新 alone', async () => {
    const shuffle = deferred<void>()
    vi.mocked(recommendedFeed.reshuffle).mockReturnValueOnce(shuffle.promise)
    const wrapper = mount(IndexPage, { global })

    void wrapper.get('[data-testid="home-refresh-button"]').trigger('click')
    await nextTick()
    expect(recommendedFeed.reshuffle).toHaveBeenCalledTimes(1)
    expect(wrapper.get('[data-testid="home-refresh-button"]').attributes('aria-busy')).toBe('true')
    expect(wrapper.get('[data-testid="home-feed-panel-recommended"]').attributes('data-shuffling')).toBe('true')

    shuffle.resolve()
    await vi.waitFor(() => expect(wrapper.get('[data-testid="home-refresh-button"]').attributes('aria-busy')).toBe('false'))
    expect(latestFeed.reshuffle).not.toHaveBeenCalled()
  })

  it('does not refetch a channel whose first page is still fresh', async () => {
    // 推荐是 SSR 刚下发的；最新在点开时才第一次加载
    const recommendedUpdatedAt = ref(Date.now())
    recommendedFeed = { ...createFeed([content(1, '推荐缓存')]), updatedAt: recommendedUpdatedAt }
    const latestLoaded = ref(false)
    const latestUpdatedAt = ref(0)
    latestFeed = {
      ...createFeed(),
      loaded: latestLoaded,
      updatedAt: latestUpdatedAt,
      ensureLoaded: vi.fn(async () => {
        latestLoaded.value = true
        latestUpdatedAt.value = Date.now()
      })
    }
    const wrapper = mount(IndexPage, { global })

    await wrapper.get('[data-testid="home-latest-button"]').trigger('click')
    await vi.waitFor(() => expect(latestLoaded.value).toBe(true))
    await wrapper.get('[data-testid="home-recommended-button"]').trigger('click')
    await nextTick()

    // 以前切过去会紧接着再取一遍刚取回的第一页；且即便快照已停留很久，切回窗口聚焦也绝不能静默换掉用户正在浏览的卡片
    recommendedUpdatedAt.value = 1
    window.dispatchEvent(new Event('focus'))
    document.dispatchEvent(new Event('visibilitychange'))
    await nextTick()

    expect(latestFeed.softRefresh).not.toHaveBeenCalled()
    expect(recommendedFeed.softRefresh).not.toHaveBeenCalled()
  })

  it('keeps the current batch and stops spinning when 换一换 fails', async () => {
    vi.mocked(recommendedFeed.reshuffle).mockRejectedValueOnce(new Error('offline'))
    const wrapper = mount(IndexPage, { global })

    await wrapper.get('[data-testid="home-refresh-button"]').trigger('click')
    await vi.waitFor(() => expect(wrapper.get('[data-testid="home-refresh-button"]').attributes('aria-busy')).toBe('false'))

    expect(wrapper.get('[data-testid="home-feed-panel-recommended"]').text()).toContain('推荐缓存')
  })

  it('offers signed-in viewers the interest onboarding and the recommendation settings, and reloads 推荐 once interests are picked', async () => {
    const viewer = useState<{ id: string } | null>('auth-session-user', () => null)
    viewer.value = null
    const wrapper = mount(IndexPage, { global })
    expect(wrapper.find('[data-testid="interest-onboarding-stub"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="home-manage-recommendations"]').exists()).toBe(false)

    viewer.value = { id: '7' }
    await nextTick()
    vi.mocked(recommendedFeed.loadInitial).mockClear()
    expect(wrapper.get('[data-testid="home-manage-recommendations"]').attributes('href')).toBe('/account/recommendation')

    await wrapper.get('[data-testid="interest-onboarding-stub"]').trigger('click')
    expect(recommendedFeed.loadInitial).toHaveBeenCalledOnce()

    // 推荐设置的入口只跟着「推荐」
    await wrapper.get('[data-testid="home-latest-button"]').trigger('click')
    expect(wrapper.find('[data-testid="home-manage-recommendations"]').exists()).toBe(false)
    viewer.value = null
  })

  it('keeps spinning for the newer click when an older 换一换 settles first', async () => {
    const older = deferred<void>()
    const newer = deferred<void>()
    vi.mocked(recommendedFeed.reshuffle).mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise)
    const wrapper = mount(IndexPage, { global })

    void wrapper.get('[data-testid="home-refresh-button"]').trigger('click')
    void wrapper.get('[data-testid="home-refresh-button"]').trigger('click')
    older.resolve()
    await nextTick()
    await nextTick()
    expect(wrapper.get('[data-testid="home-refresh-button"]').attributes('aria-busy')).toBe('true')

    newer.resolve()
    await vi.waitFor(() => expect(wrapper.get('[data-testid="home-refresh-button"]').attributes('aria-busy')).toBe('false'))
  })

  it('smoothly scrolls back to the flush sticky toolbar top (including mt-2 margin) before shuffling when deep in the feed', async () => {
    const host = document.createElement('div')
    host.dataset.testid = 'app-content'
    document.body.appendChild(host)
    let scrollTop = 120
    Object.defineProperty(host, 'scrollTop', { configurable: true, get: () => scrollTop, set: (value: number) => { scrollTop = value } })
    Object.defineProperty(host, 'scrollHeight', { configurable: true, get: () => 4000 })
    Object.defineProperty(host, 'clientHeight', { configurable: true, get: () => 800 })
    const scrollToSpy = vi.fn((options?: ScrollToOptions | number) => {
      if (typeof options === 'object' && typeof options.top === 'number') {
        scrollTop = options.top
      }
    })
    host.scrollTo = scrollToSpy as unknown as typeof host.scrollTo

    const wrapper = mount(IndexPage, { global, attachTo: host })
    const sentinel = wrapper.get('[data-testid="home-channel-sentinel"]').element as HTMLElement
    const panel = wrapper.get('[data-testid="home-channel-panel"]').element as HTMLElement
    panel.style.marginTop = '8px'
    vi.spyOn(sentinel, 'getBoundingClientRect').mockImplementation(() => ({ top: 300 - scrollTop }) as DOMRect)
    Object.defineProperty(sentinel, 'offsetHeight', { configurable: true, get: () => 1 })

    try {
      // 未滚过吸顶线（120 <= 309）：原地换一换，不触发滚动
      await wrapper.get('[data-testid="home-refresh-button"]').trigger('click')
      await vi.waitFor(() => expect(wrapper.get('[data-testid="home-refresh-button"]').attributes('aria-busy')).toBe('false'))
      expect(scrollToSpy).not.toHaveBeenCalled()
      expect(scrollTop).toBe(120)

      // 已深滚至多页下方（1800 > 309）：对齐分区页平滑上拉至精确吸顶位（300 + 1 + 8 = 309，零头图漏缝），并恢复滚动锚定
      scrollTop = 1800
      await wrapper.get('[data-testid="home-refresh-button"]').trigger('click')
      await vi.waitFor(() => expect(wrapper.get('[data-testid="home-refresh-button"]').attributes('aria-busy')).toBe('false'))
      expect(scrollToSpy).toHaveBeenCalledWith({ top: 309, behavior: 'smooth' })
      expect(scrollTop).toBe(309)
      expect(host.style.getPropertyValue('overflow-anchor')).toBe('')
    } finally {
      wrapper.unmount()
      host.remove()
    }
  })
})

describe('IndexPage follows the user theme', () => {
  let recommendedFeed: ContentFeedHandle
  let latestFeed: ContentFeedHandle

  function useTheme(raw: Record<string, unknown> | null) {
    useState('current-user-profile').value = raw ? { id: '7', theme: normalizeThemeSettings(raw) } : null
  }

  beforeEach(() => {
    resetNuxtImportMocks()
    useState<'recommended' | 'latest' | 'following'>('home-active-feed-tab', () => 'recommended').value = 'recommended'
    recommendedFeed = createFeed([content(1)])
    latestFeed = createFeed()
    mocks.useContentFeed.mockReset()
    mocks.useContentFeed.mockImplementation((options: UseContentFeedOptions) => (
      options.sort === 'trending' ? recommendedFeed : latestFeed
    ))
  })

  afterEach(() => {
    useTheme(null)
  })

  it('draws the banner the theme asks for', () => {
    useTheme({ home: { hero: { display: 'COMPACT', image: '/api/uploads/themes/hero.png', title: '我的小马站' } } })
    const compact = mount(IndexPage, { global })

    const hero = compact.get('[data-testid="home-hero"]')
    expect(hero.attributes('data-display')).toBe('COMPACT')
    expect(hero.classes()).toContain('h-36')
    expect(compact.get('[data-testid="home-hero-image"]').attributes('src')).toBe('/api/uploads/themes/hero.png')
    expect(compact.get('[data-testid="home-hero-title"]').text()).toBe('我的小马站')
    // 自己换的图照原样显示，压一层暗色渐变托住字
    expect(hero.attributes('data-custom-image')).toBe('true')
    expect(compact.find('[data-testid="home-hero-scrim"]').exists()).toBe(true)

    useTheme({ home: { hero: { display: 'HIDDEN' } } })
    const hidden = mount(IndexPage, { global })
    expect(hidden.find('[data-testid="home-hero"]').exists()).toBe(false)
    expect(hidden.get('[data-testid="home-content-surface"]').classes()).not.toContain('-mt-6')
  })

  it('orders and hides the channels and lays the feed out in the chosen columns', () => {
    useTheme({ home: { feeds: { order: ['latest'], hidden: ['following'] }, columns: 5 } })

    const wrapper = mount(IndexPage, { global })

    const buttons = wrapper.get('[data-testid="home-channel-tabs"]').findAll('button').map(button => button.attributes('data-testid'))
    expect(buttons).toEqual(['home-latest-button', 'home-recommended-button'])
    expect(wrapper.get('[data-testid="home-feed-panel-recommended"]').attributes('data-columns')).toBe('5')
  })

  it('loads the channel the theme opens first along with the page, and the other one only when opened', async () => {
    useTheme({ home: { feeds: { initial: 'latest' } } })
    useState('home-active-feed-tab').value = 'latest'

    const wrapper = mount(IndexPage, { global })

    expect(mocks.useContentFeed).toHaveBeenCalledWith(expect.objectContaining({ cacheKey: 'home-feed:latest', immediate: true }))
    expect(mocks.useContentFeed).toHaveBeenCalledWith(expect.objectContaining({ cacheKey: 'home-feed:recommended', immediate: false }))
    expect(wrapper.findAllComponents(HomeFeedPanelStub)).toHaveLength(1)
    expect(wrapper.find('[data-testid="home-feed-panel-latest"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="home-feed-panel-recommended"]').exists()).toBe(false)

    await wrapper.get('[data-testid="home-recommended-button"]').trigger('click')
    await nextTick()

    expect(wrapper.findAllComponents(HomeFeedPanelStub)).toHaveLength(2)
    expect(wrapper.find('[data-testid="home-feed-panel-recommended"]').exists()).toBe(true)
  })

  it('moves to the first shown channel when the one on screen gets hidden', async () => {
    useTheme(null)
    const wrapper = mount(IndexPage, { global })
    expect(useState('home-active-feed-tab').value).toBe('recommended')

    useTheme({ home: { feeds: { hidden: ['recommended'] } } })
    await nextTick()
    await nextTick()

    expect(useState('home-active-feed-tab').value).toBe('latest')
    expect(wrapper.find('[data-testid="home-recommended-button"]').exists()).toBe(false)
  })
})
