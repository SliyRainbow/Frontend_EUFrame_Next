import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import MusicPage from '../../app/pages/music/index.vue'
import type { ContentFeedItem } from '../../app/features/content/model/content-feed'

function state(items: ContentFeedItem[]) {
  return { items: { value: items }, pending: { value: false }, error: { value: null as unknown }, nextCursor: { value: null }, hasMore: { value: false }, loaded: { value: true }, loadingMore: { value: false }, refreshing: { value: false }, loadInitial: vi.fn(), softRefresh: vi.fn(), loadMore: vi.fn() }
}
const feeds = vi.hoisted(() => ({ popular: null as ReturnType<typeof state> | null, latest: null as ReturnType<typeof state> | null }))
const randomMock = vi.hoisted(() => vi.fn<() => Promise<ContentFeedItem[]>>())
vi.mock('../../app/composables/content/useContentFeed', () => ({ useContentFeed: (options: { sort: string }) => options.sort === 'popular' ? feeds.popular : feeds.latest }))
vi.mock('../../app/features/content/api/content-discovery', () => ({ fetchDiscoveryContent: randomMock }))
const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' }, NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } }
function content(id: number, title = `音乐 ${id}`): ContentFeedItem { return { id, authorId: id, title, coverUrl: `/music-${id}.jpg`, summary: null, type: 'MUSIC', viewCount: id * 10, likeCount: id, commentCount: 0, favoriteCount: 0, createdAt: '2026-05-10T08:30:00', authorNickname: `音乐人 ${id}`, authorAvatar: null, tags: ['流行'], preview: { kind: 'MUSIC', artist: `歌曲作者 ${id}`, album: '', durationMs: 200000 } } }
function raw(id: number): ContentFeedItem { return { id, authorId: id, title: `随机 ${id}`, coverUrl: null, summary: null, type: 'MUSIC', viewCount: 0, likeCount: 0, commentCount: 0, favoriteCount: 0, createdAt: null, tags: [], authorNickname: null, authorAvatar: null, preview: { kind: 'MUSIC', artist: '', album: '', durationMs: null } } }
describe('MusicPage', () => {
  beforeEach(() => { resetNuxtImportMocks(); feeds.popular = state([content(1), content(2)]); feeds.latest = state([content(3), content(4)]); randomMock.mockReset().mockResolvedValue([raw(5), raw(6)]) })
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
})
