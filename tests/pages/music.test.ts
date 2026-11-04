import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import MusicPage from '../../app/pages/music/index.vue'
import type { ContentFeedItem } from '../../app/features/content/model/content-feed'
import type { ContentTaxonomyCatalog } from '../../app/features/content/api/content-taxonomy'

function state(items: ContentFeedItem[]) {
  return { items: { value: items }, pending: { value: false }, error: { value: null as unknown }, nextCursor: { value: null }, hasMore: { value: false }, loaded: { value: true }, loadingMore: { value: false }, refreshing: { value: false }, loadInitial: vi.fn(), ensureLoaded: vi.fn(), softRefresh: vi.fn(), loadMore: vi.fn(), autoLoadExhausted: { value: false }, continueAutoLoad: vi.fn() }
}
const feeds = vi.hoisted(() => ({ popular: null as ReturnType<typeof state> | null, latest: null as ReturnType<typeof state> | null, categoryPopular: null as ReturnType<typeof state> | null }))
const randomMock = vi.hoisted(() => vi.fn<() => Promise<ContentFeedItem[]>>())
const taxonomyMock = vi.hoisted(() => vi.fn<() => Promise<ContentTaxonomyCatalog>>())
// 页面有三个 feed：首页热门货架、最新（兼分类列表）、分类态「本分类热门」货架，按 cacheKey 分流
vi.mock('../../app/composables/content/useContentFeed', () => ({ useContentFeed: (options: { cacheKey?: string }) => {
  if (options.cacheKey === 'music-feed:category-popular') return feeds.categoryPopular
  if (options.cacheKey === 'music-discovery:popular') return feeds.popular
  return feeds.latest
} }))
vi.mock('../../app/features/content/api/content-discovery', () => ({ fetchDiscoveryContent: randomMock }))
vi.mock('../../app/features/content/api/content-taxonomy', () => ({ fetchContentTaxonomy: taxonomyMock }))
function catalog(): ContentTaxonomyCatalog {
  return {
    dimensions: [{
      id: '2', articleType: 'MUSIC', key: 'style', nameZh: '风格', nameEn: 'Style',
      description: null, selectionMode: 'MULTI', active: true, position: 0,
      terms: [
        { id: '20', dimensionId: '2', key: 'ost', nameZh: '原声配乐', nameEn: 'OST', description: null, parentId: null, active: true, position: 0 },
        { id: '21', dimensionId: '2', key: 'vocal-pop', nameZh: '流行民谣', nameEn: 'Pop', description: null, parentId: null, active: true, position: 1 },
        { id: '22', dimensionId: '2', key: 'electronic', nameZh: '电子乐', nameEn: 'Electronic', description: null, parentId: null, active: true, position: 2 }
      ]
    }]
  }
}
const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' }, NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } }
function content(id: number, title = `音乐 ${id}`): ContentFeedItem { return { id, authorId: id, title, coverUrl: `/music-${id}.jpg`, summary: null, type: 'MUSIC', viewCount: id * 10, likeCount: id, commentCount: 0, favoriteCount: 0, createdAt: '2026-05-10T08:30:00', authorNickname: `音乐人 ${id}`, authorAvatar: null, tags: ['流行'], preview: { kind: 'MUSIC', artist: `歌曲作者 ${id}`, album: '', durationMs: 200000 } } }
function raw(id: number): ContentFeedItem { return { id, authorId: id, title: `随机 ${id}`, coverUrl: null, summary: null, type: 'MUSIC', viewCount: 0, likeCount: 0, commentCount: 0, favoriteCount: 0, createdAt: null, tags: [], authorNickname: null, authorAvatar: null, preview: { kind: 'MUSIC', artist: '', album: '', durationMs: null } } }
describe('MusicPage', () => {
  beforeEach(() => { resetNuxtImportMocks(); taxonomyMock.mockReset().mockResolvedValue(catalog()); feeds.popular = state([content(1), content(2)]); feeds.latest = state([content(3), content(4)]); feeds.categoryPopular = state([content(11), content(12), content(13), content(14), content(15), content(16)]); randomMock.mockReset().mockResolvedValue([raw(5), raw(6)]) })
  it('renders three independent shelves with distinct data', async () => {
    const wrapper = mount(MusicPage, { global }); await flushPromises()
    expect(wrapper.get('[data-testid="music-random-shuffle"]').classes()).toEqual(expect.arrayContaining([
      'dark:bg-blue-300',
      'dark:text-[var(--md-sys-color-on-primary)]',
      'dark:hover:bg-blue-200',
      'dark:hover:text-[var(--md-sys-color-on-primary-container)]'
    ]))
    expect(wrapper.get('[data-testid="music-popular-shelf"]').text()).toContain('热门')
    expect(wrapper.get('[data-testid="music-latest-shelf"]').text()).toContain('最新')
    expect(wrapper.get('[data-testid="music-random-shelf"]').text()).toContain('随机推荐')
    expect(wrapper.get('[data-testid="music-popular-shelf"]').text()).toContain('音乐 1')
    expect(wrapper.get('[data-testid="music-latest-shelf"]').text()).toContain('音乐 3')
    expect(wrapper.get('[data-testid="music-random-shelf"]').text()).toContain('随机 5')
    expect(wrapper.get('h1').text()).toBe('音乐')
    expect(wrapper.get('h1').classes()).toContain('sr-only')
    expect(wrapper.find('[data-testid="page-header"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid$="-shelf"]').map(shelf => shelf.attributes('data-testid'))).toEqual([
      'music-random-shelf',
      'music-popular-shelf',
      'music-latest-shelf'
    ])
    expect(wrapper.get('[data-testid="music-popular-more"]').attributes('href')).toBe('/music/explore/popular')
    expect(wrapper.get('[data-testid="music-latest-more"]').attributes('href')).toBe('/music/explore/latest')
    expect(wrapper.get('[data-testid="music-random-shelf"]').find('[data-testid$="-more"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="content-feed-load-more"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="music-feature-card"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="music-tags"]').exists()).toBe(false)
  })
  it('adds ranks only to popular cards', async () => {
    const wrapper = mount(MusicPage, { global }); await flushPromises()
    expect(wrapper.get('[data-testid="music-popular-shelf"]').findAll('[data-testid="music-mini-card-rank"]')).toHaveLength(2)
    expect(wrapper.get('[data-testid="music-latest-shelf"]').findAll('[data-testid="music-mini-card-rank"]')).toHaveLength(0)
    expect(wrapper.get('[data-testid="music-random-shelf"]').findAll('[data-testid="music-mini-card-rank"]')).toHaveLength(0)
  })
  it('retains random cards while shuffle is pending and after failure', async () => {
    let reject!: (error: Error) => void
    const pending = new Promise<ContentFeedItem[]>((_, fail) => { reject = fail })
    randomMock.mockResolvedValueOnce([raw(5)]).mockReturnValueOnce(pending)
    const wrapper = mount(MusicPage, { global }); await flushPromises()
    await wrapper.get('[data-testid="music-random-shuffle"]').trigger('click')
    expect(wrapper.get('[data-testid="music-random-shelf"]').text()).toContain('随机 5')
    reject(new Error('offline')); await flushPromises()
    expect(wrapper.get('[data-testid="music-random-shelf"]').text()).toContain('随机 5')
  })
  it('keeps all shelf headers and shows a single channel empty state only after every shelf completes empty', async () => {
    feeds.popular = state([]); feeds.latest = state([]); randomMock.mockResolvedValue([])
    const wrapper = mount(MusicPage, { global }); await flushPromises()
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="music-random-shelf"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="music-popular-shelf"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="music-latest-shelf"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="shelf-scroller"]').exists()).toBe(false)
  })
  it('renders shelf skeletons while shelves are pending or fail without tracks', async () => {
    feeds.popular = { ...state([]), loaded: { value: false }, pending: { value: false }, error: { value: new Error('err') } }
    feeds.latest = { ...state([]), loaded: { value: false }, pending: { value: false }, error: { value: new Error('err') } }
    randomMock.mockRejectedValue(new Error('err'))
    const wrapper = mount(MusicPage, { global }); await flushPromises()
    expect(wrapper.findAll('[data-testid="shelf-skeleton"]')).toHaveLength(3)
    expect(wrapper.find('[data-testid="shelf-error"]').exists()).toBe(false)
  })
  it('replaces the shelves with a layered category view when a subcategory is active', async () => {
    setMockRoute({ query: { category: 'ost' } })
    const wrapper = mount(MusicPage, { global }); await flushPromises()
    expect(wrapper.find('[data-testid="content-category-header"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="music-random-shelf"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="music-popular-shelf"]').exists()).toBe(false)
    // 分类热门货架：immediate=false 的独立数据槽，直达时由 onMounted 补拉；前三名带名次徽章
    expect(feeds.categoryPopular!.ensureLoaded).toHaveBeenCalled()
    const shelf = wrapper.get('[data-testid="music-category-popular-shelf"]')
    expect(shelf.text()).toContain('本分类热门')
    expect(shelf.findAll('[data-testid="music-mini-card"]')).toHaveLength(6)
    expect(shelf.findAll('[data-testid="music-mini-card-rank"]')).toHaveLength(3)
    // 最新列表带小标题，与热门货架分层
    expect(wrapper.text()).toContain('最新发布')
    expect(wrapper.get('[data-testid="music-category-list"]').findAll('[data-testid="music-track-card"]')).toHaveLength(2)
  })
  it('hides the category popular shelf when the category has too little popular content', async () => {
    setMockRoute({ query: { category: 'ost' } })
    feeds.categoryPopular = state([content(11), content(12)])
    const wrapper = mount(MusicPage, { global }); await flushPromises()
    // 不足一排（<4）时整条隐藏；最新列表仍在
    expect(wrapper.find('[data-testid="music-category-popular-shelf"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="music-category-list"]').exists()).toBe(true)
  })
  it('shows a category empty message when the active subcategory has no tracks', async () => {
    setMockRoute({ query: { category: 'ost' } })
    feeds.latest = state([])
    const wrapper = mount(MusicPage, { global }); await flushPromises()
    expect(wrapper.find('[data-testid="music-category-list"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('该分类下暂无内容')
  })
})