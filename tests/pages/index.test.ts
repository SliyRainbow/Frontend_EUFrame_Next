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
import type { ContentFeedItem } from '../../app/features/content/model/content-feed'
import { normalizeThemeSettings } from '../../app/features/theme/model/theme-settings'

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
    expect(wrapper.findAllComponents(HomeFeedPanelStub)).toHaveLength(2)
    expect(wrapper.get('[data-testid="home-feed-panel-recommended"]').attributes('data-active')).toBe('true')
    expect(wrapper.get('[data-testid="home-feed-panel-latest"]').attributes('data-active')).toBe('false')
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
    const viewer = useState<{ id: string; role: string } | null>('auth-session-user', () => null)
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
      // 没去过的「最新」从头看，但吸顶的标签栏留在原位：300 − 16 + 1
      expect(scrollTop).toBe(285)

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
    recommendedFeed = { ...createFeed([content(1, '推荐缓存')]), updatedAt: ref(Date.now()) }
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

    // 以前切过去会紧接着再取一遍刚取回的第一页（重新验证只看自己上次验证的时间）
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
    useTheme({ home: { feeds: { order: ['latest'], hidden: ['following'] }, columns: 6 } })

    const wrapper = mount(IndexPage, { global })

    const buttons = wrapper.get('[data-testid="home-channel-tabs"]').findAll('button').map(button => button.attributes('data-testid'))
    expect(buttons).toEqual(['home-latest-button', 'home-recommended-button'])
    expect(wrapper.get('[data-testid="home-feed-panel-recommended"]').attributes('data-columns')).toBe('5')
  })

  it('loads the channel the theme opens first along with the page, and the other one only when opened', () => {
    useTheme({ home: { feeds: { initial: 'latest' } } })
    useState('home-active-feed-tab').value = 'latest'

    mount(IndexPage, { global })

    expect(mocks.useContentFeed).toHaveBeenCalledWith(expect.objectContaining({ cacheKey: 'home-feed:latest', immediate: true }))
    expect(mocks.useContentFeed).toHaveBeenCalledWith(expect.objectContaining({ cacheKey: 'home-feed:recommended', immediate: false }))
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
