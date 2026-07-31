import { mount } from '@vue/test-utils'
import { defineComponent, nextTick, ref } from 'vue'
import { resetNuxtImportMocks, useState } from '#imports'
import IndexPage from '../../app/pages/index.vue'
import type { ContentFeedHandle, UseContentFeedOptions } from '../../app/composables/content/useContentFeed'
import type { ContentFeedItem } from '../../app/features/content/model/content-feed'

const mocks = vi.hoisted(() => ({
  useContentFeed: vi.fn(),
  fetchDiscoveryContent: vi.fn()
}))

vi.mock('../../app/composables/content/useContentFeed', () => ({
  useContentFeed: mocks.useContentFeed
}))
vi.mock('../../app/features/content/api/content-discovery', () => ({
  fetchDiscoveryContent: mocks.fetchDiscoveryContent
}))

const HomeFeedPanelStub = defineComponent({
  name: 'HomeFeedPanel',
  props: ['channel', 'feed', 'active'],
  template: '<section :data-testid="`home-feed-panel-${channel}`" :data-active="String(active)">{{ feed.items.value.map(item => item.title).join(",") }}</section>'
})

const global = {
  stubs: {
    HomeFeedPanel: HomeFeedPanelStub,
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
    loadingMore: ref(false),
    refreshing: ref(false),
    loadInitial: vi.fn(async () => undefined),
    softRefresh: vi.fn(async () => undefined),
    replaceItems: vi.fn(),
    loadMore: vi.fn(async () => undefined),
    ensureLoaded: vi.fn(async () => undefined),
    isStale: ref(false),
    invalidate: vi.fn(),
    clear: vi.fn(),
    replaceSnapshot: vi.fn()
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

describe('IndexPage independent home feeds', () => {
  let popularFeed: ContentFeedHandle
  let latestFeed: ContentFeedHandle

  beforeEach(() => {
    resetNuxtImportMocks()
    useState<'popular' | 'latest'>('home-active-feed-tab', () => 'popular').value = 'popular'
    popularFeed = createFeed([content(1, '热门缓存')])
    latestFeed = createFeed()
    mocks.useContentFeed.mockReset()
    mocks.useContentFeed.mockImplementation((options: UseContentFeedOptions) => (
      options.sort === 'popular' ? popularFeed : latestFeed
    ))
    mocks.fetchDiscoveryContent.mockReset()
  })

  it('creates popular/latest with distinct keys and keeps latest lazy', () => {
    const wrapper = mount(IndexPage, { global })

    expect(mocks.useContentFeed).toHaveBeenNthCalledWith(1, expect.objectContaining({
      cacheKey: 'home-feed:popular', sort: 'popular', immediate: true
    }))
    expect(mocks.useContentFeed).toHaveBeenNthCalledWith(2, expect.objectContaining({
      cacheKey: 'home-feed:latest', sort: 'latest', immediate: false
    }))
    expect(latestFeed.ensureLoaded).not.toHaveBeenCalled()
    expect(wrapper.findAllComponents(HomeFeedPanelStub)).toHaveLength(2)
    expect(wrapper.get('[data-testid="home-feed-panel-popular"]').attributes('data-active')).toBe('true')
    expect(wrapper.get('[data-testid="home-feed-panel-latest"]').attributes('data-active')).toBe('false')
    expect(wrapper.get('[data-testid="home-following-button"]').attributes('disabled')).toBeDefined()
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
    await wrapper.get('[data-testid="home-hot-button"]').trigger('click')

    expect(popularFeed.ensureLoaded).toHaveBeenCalledTimes(1)
    expect(wrapper.get('[data-testid="home-feed-panel-popular"]').text()).toContain('热门缓存')
    expect(wrapper.findAllComponents(HomeFeedPanelStub)[0]!.vm).toBe(panels[0]!.vm)
    expect(popularFeed.loadInitial).not.toHaveBeenCalled()
    expect(latestFeed.loadInitial).not.toHaveBeenCalled()
  })

  it('captures the random target feed, isolates channel spinners, and clears pagination', async () => {
    const randomRequest = deferred<Awaited<ReturnType<typeof mocks.fetchDiscoveryContent>>>()
    mocks.fetchDiscoveryContent.mockReturnValueOnce(randomRequest.promise)
    const wrapper = mount(IndexPage, { global })

    void wrapper.get('[data-testid="home-refresh-button"]').trigger('click')
    await nextTick()
    expect(wrapper.get('[data-testid="home-refresh-button"]').attributes('aria-busy')).toBe('true')

    await wrapper.get('[data-testid="home-latest-button"]').trigger('click')
    // popular 的随机请求仍在进行，但 latest 有自己的 spinner，可以立即换一组。
    expect(wrapper.get('[data-testid="home-refresh-button"]').attributes('aria-busy')).toBe('false')

    randomRequest.resolve([{
      id: 9,
      authorId: 3,
      title: 'Random content',
      summary: null,
      coverUrl: null,
      type: 'GAME',
      tags: [],
      viewCount: 10,
      likeCount: 2,
      commentCount: 0,
      favoriteCount: 0,
      createdAt: '2026-07-17T12:00:00',
      authorNickname: null,
      authorAvatar: null
    }])
    await vi.waitFor(() => expect(popularFeed.replaceSnapshot).toHaveBeenCalledTimes(1))

    expect(popularFeed.replaceSnapshot).toHaveBeenCalledWith({
      items: [expect.objectContaining({ id: 9, title: 'Random content', type: 'GAME' })],
      nextCursor: null,
      hasMore: false,
      loaded: true
    })
    expect(latestFeed.replaceSnapshot).not.toHaveBeenCalled()
    expect(popularFeed.softRefresh).not.toHaveBeenCalled()
  })

  it('ignores an older random response after a newer request starts in the same channel', async () => {
    const olderRequest = deferred<Awaited<ReturnType<typeof mocks.fetchDiscoveryContent>>>()
    const newerRequest = deferred<Awaited<ReturnType<typeof mocks.fetchDiscoveryContent>>>()
    mocks.fetchDiscoveryContent
      .mockReturnValueOnce(olderRequest.promise)
      .mockReturnValueOnce(newerRequest.promise)
    const wrapper = mount(IndexPage, { global })

    void wrapper.get('[data-testid="home-refresh-button"]').trigger('click')
    void wrapper.get('[data-testid="home-refresh-button"]').trigger('click')
    newerRequest.resolve([{
      id: 10, authorId: 1, title: 'newer', summary: null, coverUrl: null,
      type: 'VIDEO', tags: [], viewCount: 0, likeCount: 0, commentCount: 0, favoriteCount: 0, createdAt: null,
      authorNickname: null, authorAvatar: null, preview: { kind: 'VIDEO', durationMs: null }
    }])
    await vi.waitFor(() => expect(popularFeed.replaceSnapshot).toHaveBeenCalledTimes(1))

    olderRequest.resolve([{
      id: 9, authorId: 1, title: 'older', summary: null, coverUrl: null,
      type: 'VIDEO', tags: [], viewCount: 0, likeCount: 0, commentCount: 0, favoriteCount: 0, createdAt: null,
      authorNickname: null, authorAvatar: null, preview: { kind: 'VIDEO', durationMs: null }
    }])
    await nextTick()

    expect(popularFeed.replaceSnapshot).toHaveBeenCalledTimes(1)
    expect(popularFeed.replaceSnapshot).toHaveBeenCalledWith(expect.objectContaining({
      items: [expect.objectContaining({ id: 10, title: 'newer' })],
      nextCursor: null
    }))
    expect(latestFeed.replaceSnapshot).not.toHaveBeenCalled()
  })
})
