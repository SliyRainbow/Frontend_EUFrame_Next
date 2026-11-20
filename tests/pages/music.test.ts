import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import MusicPage from '../../app/pages/music/index.vue'
import InfiniteScrollSentinel from '../../app/components/content/common/InfiniteScrollSentinel.vue'
import type { ContentFeedItem } from '../../app/features/content/model/content-feed'
import type { ContentTaxonomyCatalog } from '../../app/features/content/api/content-taxonomy'

function state(items: ContentFeedItem[]) {
  return {
    items: ref(items), pending: ref(false), error: ref<unknown>(null), nextCursor: ref<string | null>(null),
    hasMore: ref(false), loaded: ref(true), loadingMore: ref(false), refreshing: ref(false),
    loadInitial: vi.fn(async () => {}), ensureLoaded: vi.fn(async () => {}), softRefresh: vi.fn(),
    loadMore: vi.fn(async () => {}), autoLoadExhausted: ref(false), continueAutoLoad: vi.fn(async () => {})
  }
}
const feeds = vi.hoisted(() => ({
  popular: null as ReturnType<typeof state> | null,
  latest: null as ReturnType<typeof state> | null,
  categoryPopular: null as ReturnType<typeof state> | null,
  options: {} as Record<string, { immediate?: boolean; category?: string; size?: number }>
}))
const taxonomyMock = vi.hoisted(() => vi.fn<() => Promise<ContentTaxonomyCatalog>>())
vi.mock('../../app/composables/content/useContentFeed', () => ({
  useContentFeed: (options: { cacheKey: string; immediate?: boolean; category?: string; size?: number }) => {
    feeds.options[options.cacheKey] = options
    if (options.cacheKey === 'music-feed:category-popular') return feeds.categoryPopular
    if (options.cacheKey === 'music-hero') return feeds.popular
    return feeds.latest
  }
}))
vi.mock('../../app/features/content/api/content-taxonomy', () => ({ fetchContentTaxonomy: taxonomyMock }))

function catalog(): ContentTaxonomyCatalog {
  return { dimensions: [{
    id: '2', articleType: 'MUSIC', key: 'style', nameZh: '风格', nameEn: 'Style',
    description: null, selectionMode: 'MULTI', active: true, position: 0,
    terms: [
      { id: '20', dimensionId: '2', key: 'ost', nameZh: '原声配乐', nameEn: 'OST', description: null, parentId: null, active: true, position: 0 },
      { id: '22', dimensionId: '2', key: 'electronic', nameZh: '电子乐', nameEn: 'Electronic', description: null, parentId: null, active: true, position: 1 }
    ]
  }] }
}
const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' }, NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } }
function content(id: number): ContentFeedItem {
  return {
    id, authorId: id, title: '音乐 ' + id, coverUrl: '/music-' + id + '.jpg', summary: null, type: 'MUSIC',
    viewCount: id * 10, likeCount: id, commentCount: 0, favoriteCount: 0, createdAt: '2026-05-10T08:30:00',
    authorNickname: '音乐人 ' + id, authorAvatar: null, tags: ['流行'],
    preview: { kind: 'MUSIC', artist: '歌曲作者 ' + id, album: '', durationMs: 200000 }
  }
}

describe('MusicPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    taxonomyMock.mockReset().mockResolvedValue(catalog())
    feeds.options = {}
    feeds.popular = state([content(1), content(2)])
    feeds.latest = state([content(3), content(4)])
    feeds.categoryPopular = state([11, 12, 13, 14, 15, 16].map(content))
  })

  it('shows a popular Hero followed by one chronological music grid', async () => {
    const wrapper = mount(MusicPage, { global })
    await flushPromises()
    expect(wrapper.get('[data-testid="music-carousel-title"]').text()).toBe('音乐 1')
    expect(wrapper.get('[data-testid="content-discovery-feed"]').text()).toContain('探索音乐')
    expect(wrapper.get('[data-testid="content-discovery-grid"]').findAll('[data-testid="music-mini-card-title"]').map(card => card.text())).toEqual(['音乐 3', '音乐 4'])
    expect(wrapper.findAll('[data-testid="music-mini-card-rank"]')).toHaveLength(0)
    expect(wrapper.find('[data-testid="music-random-section"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="music-popular-section"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="music-random-shuffle"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="music-category-popular-section"]').exists()).toBe(false)
    expect(wrapper.get('h1').text()).toBe('音乐')
    expect(feeds.options['music-hero']).toMatchObject({ size: 5, immediate: true })
    expect(feeds.options['music-feed:category-popular']).toBeUndefined()
  })

  it('shows one empty state when no music is available', () => {
    feeds.popular!.items.value = []
    feeds.latest!.items.value = []
    const wrapper = mount(MusicPage, { global })
    expect(wrapper.findAll('[data-testid="empty-state"]')).toHaveLength(1)
    expect(wrapper.find('[data-testid="music-feature-carousel"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="content-discovery-grid"]').exists()).toBe(false)
  })

  it('uses one grid skeleton while the Hero and latest feed load', () => {
    for (const feed of [feeds.popular!, feeds.latest!]) {
      feed.items.value = []
      feed.loaded.value = false
      feed.pending.value = true
    }
    const wrapper = mount(MusicPage, { global })
    expect(wrapper.find('[data-testid="music-feature-carousel-skeleton"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="content-discovery-skeleton"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid="music-mini-card-skeleton"]')).toHaveLength(12)
  })

  it('offers a retry after initial loading fails and hides an unavailable Hero', async () => {
    for (const feed of [feeds.popular!, feeds.latest!]) {
      feed.items.value = []
      feed.loaded.value = false
      feed.error.value = new Error('offline')
    }
    const wrapper = mount(MusicPage, { global })
    expect(wrapper.find('[data-testid="music-feature-carousel-skeleton"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="content-discovery-skeleton"]').exists()).toBe(false)
    await wrapper.get('[data-testid="content-discovery-error"] md-filled-button').trigger('click')
    expect(feeds.latest!.loadInitial).toHaveBeenCalledTimes(1)
  })

  it('loads further latest works and supports continuing beyond the automatic window', async () => {
    const wrapper = mount(MusicPage, { global })
    wrapper.getComponent(InfiniteScrollSentinel).vm.$emit('load-more')
    await flushPromises()
    expect(feeds.latest!.loadMore).toHaveBeenCalledTimes(1)
    feeds.latest!.items.value = [...feeds.latest!.items.value, content(5)]
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-testid="content-discovery-grid"]').findAll('[data-testid="music-mini-card"]')).toHaveLength(3)
    wrapper.getComponent(InfiniteScrollSentinel).vm.$emit('continue')
    await flushPromises()
    expect(feeds.latest!.continueAutoLoad).toHaveBeenCalledTimes(1)
  })

  it('keeps loaded cards after a pagination failure and retries the same feed', async () => {
    feeds.latest!.loadMore.mockRejectedValueOnce(new Error('offline'))
    const wrapper = mount(MusicPage, { global })
    wrapper.getComponent(InfiniteScrollSentinel).vm.$emit('load-more')
    await flushPromises()
    expect(wrapper.get('[data-testid="content-discovery-grid"]').findAll('[data-testid="music-mini-card"]')).toHaveLength(2)
    expect(wrapper.findComponent(InfiniteScrollSentinel).exists()).toBe(false)
    await wrapper.get('[data-testid="content-discovery-load-more-error"] md-text-button').trigger('click')
    await flushPromises()
    expect(feeds.latest!.loadMore).toHaveBeenCalledTimes(2)
    expect(wrapper.find('[data-testid="content-discovery-load-more-error"]').exists()).toBe(false)
  })

  it('shows one category grid without requesting homepage recommendations', async () => {
    setMockRoute({ query: { category: 'ost' } })
    const wrapper = mount(MusicPage, { global })
    await flushPromises()
    expect(wrapper.find('[data-testid="content-category-header"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="music-feature-carousel"]').exists()).toBe(false)
    expect(feeds.options['music-hero']).toMatchObject({ immediate: false })
    expect(feeds.options['music-feed:category-popular']).toBeUndefined()
    expect(wrapper.get('[data-testid="content-discovery-grid"]').findAll('[data-testid="music-mini-card"]')).toHaveLength(2)
  })

  it('refreshes the category feed and loads the Hero when returning to the homepage', async () => {
    setMockRoute({ query: { category: 'ost' } })
    const wrapper = mount(MusicPage, { global })
    await flushPromises()
    setMockRoute({ query: { category: 'electronic' } })
    await flushPromises()
    expect(feeds.options['music-discovery:recommended']!.category).toBe('electronic')
    expect(feeds.latest!.ensureLoaded).toHaveBeenCalledTimes(1)
    setMockRoute({ query: {} })
    await flushPromises()
    expect(feeds.options['music-discovery:recommended']!.category).toBeUndefined()
    expect(feeds.popular!.ensureLoaded).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[data-testid="music-feature-carousel"]').exists()).toBe(true)
  })

  it('hides sparse category recommendations and shows the category empty state', () => {
    setMockRoute({ query: { category: 'ost' } })
    feeds.categoryPopular!.items.value = [content(11)]
    feeds.latest!.items.value = []
    const wrapper = mount(MusicPage, { global })
    expect(wrapper.find('[data-testid="music-category-popular-section"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="content-discovery-grid"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="empty-state"]').text()).toContain('暂时没有匹配的推荐')
  })
})
