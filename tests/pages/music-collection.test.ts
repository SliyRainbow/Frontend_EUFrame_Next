import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import InfiniteScrollSentinel from '../../app/components/content/common/InfiniteScrollSentinel.vue'
import type { ContentFeedItem } from '../../app/features/content/model/content-feed'

const mocks = vi.hoisted(() => ({
  options: null as null | Record<string, unknown>,
  loadInitial: vi.fn(async () => {}),
  loadMore: vi.fn(async () => {}),
  continueAutoLoad: vi.fn(async () => {})
}))
const state = {
  items: ref<ContentFeedItem[]>([]),
  pending: ref(false),
  error: ref<unknown>(null),
  hasMore: ref(true),
  loaded: ref(true),
  loadingMore: ref(false),
  autoLoadExhausted: ref(false)
}

vi.mock('../../app/composables/content/useContentFeed', async () => {
  const { ref: mockRef } = await import('vue')
  return {
    useContentFeed: (options: Record<string, unknown>) => {
      mocks.options = options
      return { items: state.items, pending: state.pending, error: state.error, nextCursor: mockRef('next'), hasMore: state.hasMore, loaded: state.loaded, loadingMore: state.loadingMore, refreshing: mockRef(false), loadInitial: mocks.loadInitial, softRefresh: vi.fn(), loadMore: mocks.loadMore, autoLoadExhausted: state.autoLoadExhausted, continueAutoLoad: mocks.continueAutoLoad }
    }
  }
})

const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' }, NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } }
function content(id: number): ContentFeedItem { return { id, authorId: id, title: `音乐 ${id}`, coverUrl: null, summary: null, type: 'MUSIC', viewCount: id * 10, likeCount: id, commentCount: 0, favoriteCount: 0, createdAt: '2026-05-10T08:30:00', authorNickname: `音乐人 ${id}`, authorAvatar: null, tags: [], preview: { kind: 'MUSIC', artist: `歌曲作者 ${id}`, album: '', durationMs: 200000 } } }

describe('MusicCollectionPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    state.items.value = [content(1), content(2)]
    state.pending.value = false
    state.error.value = null
    state.hasMore.value = true
    state.loaded.value = true
    state.loadingMore.value = false
    mocks.options = null
    mocks.loadInitial.mockClear()
    mocks.loadMore.mockReset().mockResolvedValue(undefined)
    mocks.continueAutoLoad.mockReset().mockResolvedValue(undefined)
  })

  it.each([
    // 「热门」榜单按随时间衰减的热度取，和首页热门货架同一口径；地址和文案仍叫 popular
    { collection: 'popular' as const, sort: 'trending', cacheKey: 'music-feed:popular', title: '热门音乐', ranked: true },
    { collection: 'latest' as const, sort: 'latest', cacheKey: 'music-feed:latest', title: '最新音乐', ranked: false }
  ])('renders the $collection collection with isolated feed state', async ({ collection, sort, cacheKey, title, ranked }) => {
    const { default: MusicCollectionPage } = await import('../../app/components/content/music/MusicCollectionPage.vue')
    const wrapper = mount(MusicCollectionPage, { props: { collection }, global })
    expect(mocks.options).toEqual(expect.objectContaining({ type: 'music', sort, size: 20, cacheKey }))
    expect(wrapper.get('[data-testid="page-header-title"]').text()).toBe(title)
    expect(wrapper.get('a[href="/music"]').text()).toContain('返回音乐首页')
    expect(wrapper.get(`a[href="/music/explore/${collection}"]`).attributes('aria-current')).toBe('page')
    const ranks = wrapper.findAll('[data-testid="music-mini-card-rank"]')
    expect(ranks).toHaveLength(ranked ? 2 : 0)
    if (ranked) expect(ranks.map(item => item.text())).toEqual(['01', '02'])
  })

  it('triggers cursor loading from the sentinel', async () => {
    const { default: MusicCollectionPage } = await import('../../app/components/content/music/MusicCollectionPage.vue')
    const wrapper = mount(MusicCollectionPage, { props: { collection: 'popular' }, global })
    wrapper.findComponent(InfiniteScrollSentinel).vm.$emit('load-more')
    await flushPromises()
    expect(mocks.loadMore).toHaveBeenCalledTimes(1)
  })

  it('shows initial loading skeleton and empty states', async () => {
    state.items.value = []
    state.loaded.value = false
    const { default: MusicCollectionPage } = await import('../../app/components/content/music/MusicCollectionPage.vue')
    const wrapper = mount(MusicCollectionPage, { props: { collection: 'latest' }, global })
    expect(wrapper.findAll('[data-testid="music-mini-card-skeleton"]')).toHaveLength(10)

    state.error.value = new Error('offline')
    await wrapper.vm.$nextTick()
    expect(wrapper.findAll('[data-testid="music-mini-card-skeleton"]')).toHaveLength(0)
    expect(wrapper.find('[data-testid="music-collection-error"]').exists()).toBe(true)
    await wrapper.get('[data-testid="music-collection-error"] md-filled-button').trigger('click')
    expect(mocks.loadInitial).toHaveBeenCalledTimes(1)

    state.error.value = null
    state.loaded.value = true
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)
  })

  it('keeps loaded tracks visible when loading another page fails', async () => {
    mocks.loadMore.mockRejectedValueOnce(new Error('offline'))
    const { default: MusicCollectionPage } = await import('../../app/components/content/music/MusicCollectionPage.vue')
    const wrapper = mount(MusicCollectionPage, { props: { collection: 'latest' }, global })
    wrapper.findComponent(InfiniteScrollSentinel).vm.$emit('load-more')
    await flushPromises()
    expect(wrapper.findAll('[data-testid="music-mini-card"]')).toHaveLength(2)
    expect(wrapper.find('[data-testid="music-collection-load-more-error"]').exists()).toBe(true)
  })

  it('shows a retry when continuing beyond the automatic window fails', async () => {
    mocks.continueAutoLoad.mockRejectedValueOnce(new Error('offline'))
    const { default: MusicCollectionPage } = await import('../../app/components/content/music/MusicCollectionPage.vue')
    const wrapper = mount(MusicCollectionPage, { props: { collection: 'latest' }, global })
    wrapper.findComponent(InfiniteScrollSentinel).vm.$emit('continue')
    await flushPromises()
    expect(wrapper.findAll('[data-testid="music-mini-card"]')).toHaveLength(2)
    expect(wrapper.find('[data-testid="music-collection-load-more-error"]').exists()).toBe(true)
    expect(wrapper.findComponent(InfiniteScrollSentinel).exists()).toBe(false)
  })
})
