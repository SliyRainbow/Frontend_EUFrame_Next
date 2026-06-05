import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { resetNuxtImportMocks, setMockRoute, useRouter } from '#imports'
import SearchPage from '../../app/pages/search.vue'
import type { SearchOverview, SearchPage as SearchPageDTO, SearchResource, SearchResultRequest, SearchUser } from '../../app/services/search/search'

const overviewState = vi.hoisted(() => ({
  resolved: null as SearchOverview | null,
  resourcePage: null as SearchPageDTO<SearchResource> | null,
  userPage: null as SearchPageDTO<SearchUser> | null,
  pending: { value: false },
  error: { value: null as unknown },
  overview: { value: null as SearchOverview | null },
  resourcePageRef: { value: null as SearchPageDTO<SearchResource> | null },
  userPageRef: { value: null as SearchPageDTO<SearchUser> | null },
  loadOverview: vi.fn(async (_kw: string) => {}),
  loadByType: vi.fn(async (_req: SearchResultRequest) => {}),
  reset: vi.fn()
}))

vi.mock('../../app/composables/content/useSearch', async () => {
  const actual = await vi.importActual<typeof import('../../app/composables/content/useSearch')>('../../app/composables/content/useSearch')
  return {
    ...actual,
    useSearchResults: () => ({
      overview: overviewState.overview,
      resourcePage: overviewState.resourcePageRef,
      userPage: overviewState.userPageRef,
      pending: overviewState.pending,
      error: overviewState.error,
      loadOverview: overviewState.loadOverview,
      loadByType: overviewState.loadByType,
      reset: overviewState.reset
    })
  }
})

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

function emptyOverview(): SearchOverview {
  return {
    videos: [],
    musics: [],
    galleries: [],
    users: [],
    videoCount: 0,
    musicCount: 0,
    galleryCount: 0,
    userCount: 0
  }
}

function videoResource(id: number): SearchResource {
  return {
    id,
    authorId: id,
    title: `视频 ${id}`,
    summary: null,
    coverUrl: `/covers/v${id}.jpg`,
    type: 'VIDEO',
    rating: null,
    topicId: null,
    tags: [],
    extraAttrs: { duration: '03:45' },
    price: null,
    status: 1,
    viewCount: 100,
    likeCount: 10,
    createdAt: '2026-05-01T12:00:00',
    updatedAt: null
  }
}

function userItem(id: number): SearchUser {
  return { id, nickname: `用户${id}`, username: `u${id}`, avatar: null, bio: null, level: 1 }
}

describe('SearchPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    overviewState.overview.value = emptyOverview()
    overviewState.resourcePageRef.value = null
    overviewState.userPageRef.value = null
    overviewState.pending.value = false
    overviewState.error.value = null
    overviewState.loadOverview.mockClear()
    overviewState.loadByType.mockClear()
    overviewState.reset.mockClear()
  })

  it('renders empty keyword state when q is missing', async () => {
    setMockRoute({ path: '/search', query: {} })
    const wrapper = mount(SearchPage, { global })
    await nextTick()
    expect(wrapper.get('[data-testid="empty-state"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('请在顶部搜索框输入关键词')
  })

  it('loads overview on mount when keyword present and renders four sections', async () => {
    setMockRoute({ path: '/search', query: { q: 'rain' } })
    const overview = emptyOverview()
    overview.videos = [videoResource(1), videoResource(2)]
    overview.videoCount = 30
    overview.users = [userItem(7)]
    overview.userCount = 5
    overviewState.overview.value = overview

    const wrapper = mount(SearchPage, { global })
    await nextTick()
    await nextTick()

    expect(overviewState.loadOverview).toHaveBeenCalledWith('rain')
    expect(wrapper.find('[data-testid="search-overview-video"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="search-overview-user"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="search-overview-music"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="search-overview-video-more"]').text()).toContain('30')
  })

  it('navigates to vertical tab when "view all" is clicked', async () => {
    setMockRoute({ path: '/search', query: { q: 'rain' } })
    const overview = emptyOverview()
    overview.videos = [videoResource(1)]
    overview.videoCount = 9
    overviewState.overview.value = overview

    const wrapper = mount(SearchPage, { global })
    await nextTick()
    await nextTick()

    await wrapper.get('[data-testid="search-overview-video-more"]').trigger('click')

    const router = useRouter()
    expect(router.push).toHaveBeenCalledWith({ path: '/search', query: { q: 'rain', tab: 'video' } })
  })

  it('loads vertical resource page when route specifies tab=video', async () => {
    setMockRoute({ path: '/search', query: { q: 'rain', tab: 'video', page: '2' } })
    overviewState.resourcePageRef.value = {
      content: [videoResource(1), videoResource(2)],
      totalElements: 50,
      totalPages: 3,
      number: 1,
      size: 20,
      first: false,
      last: false
    }

    const wrapper = mount(SearchPage, { global })
    await nextTick()
    await nextTick()

    expect(overviewState.loadByType).toHaveBeenCalledWith({
      keyword: 'rain',
      type: 'VIDEO',
      page: 2,
      size: 20
    })
    expect(wrapper.findAll('[data-testid="video-card"]').length).toBe(2)
    const pagination = wrapper.get('[data-testid="search-pagination"]')
    expect(pagination.get('[data-testid="search-pagination-prev"]').attributes('disabled')).toBeUndefined()
    expect(pagination.get('[data-testid="search-pagination-next"]').attributes('disabled')).toBeUndefined()
  })

  it('disables next button when on the last page', async () => {
    setMockRoute({ path: '/search', query: { q: 'rain', tab: 'user', page: '3' } })
    overviewState.userPageRef.value = {
      content: [userItem(1)],
      totalElements: 41,
      totalPages: 3,
      number: 2,
      size: 20,
      first: false,
      last: true
    }

    const wrapper = mount(SearchPage, { global })
    await nextTick()
    await nextTick()

    const next = wrapper.get('[data-testid="search-pagination-next"]')
    expect(next.attributes('disabled')).toBeDefined()
  })

  it('shows search empty state when overview is empty', async () => {
    setMockRoute({ path: '/search', query: { q: 'unknown' } })
    overviewState.overview.value = emptyOverview()

    const wrapper = mount(SearchPage, { global })
    await nextTick()
    await nextTick()

    expect(wrapper.text()).toContain('没有找到相关结果')
  })

  it('marks the active tab according to the route query', async () => {
    setMockRoute({ path: '/search', query: { q: 'rain', tab: 'gallery' } })
    overviewState.resourcePageRef.value = {
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 20,
      first: true,
      last: true
    }
    const wrapper = mount(SearchPage, { global })
    await nextTick()
    await nextTick()

    expect(wrapper.get('[data-testid="search-tab-gallery"]').attributes('data-active')).toBe('true')
    expect(wrapper.get('[data-testid="search-tab-all"]').attributes('data-active')).toBe('false')
  })
})
