import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import {
  fetchCreatorDashboard,
  fetchCreatorWorks,
  type CreatorDashboard,
  type CreatorWorkItem
} from '../../app/features/content/api/creatorDashboard'
import { useCreatorDashboard } from '../../app/composables/content/useCreatorDashboard'
import { useCreatorWorks } from '../../app/composables/content/useCreatorWorks'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import { effectScope } from 'vue'

const work: CreatorWorkItem = {
  id: '9223372036854775806',
  type: 'VIDEO',
  status: 'DRAFT',
  title: 'Draft work',
  summary: null,
  coverUrl: '/api/v1/media/9001/content',
  updatedAt: '2026-08-06T10:00:00Z',
  createdAt: '2026-08-05T10:00:00Z',
  views: 12,
  likes: 3,
  comments: 2,
  favorites: 1,
  version: 4,
  revisionStatus: null
}

const dashboard: CreatorDashboard = {
  statusCounts: { DRAFT: 1, IN_REVIEW: 0, REJECTED: 0, PUBLISHED: 0, ARCHIVED: 0 },
  publishedByType: { VIDEO: 0, MUSIC: 0, LITERATURE: 0, GALLERY: 0, GAME: 0 },
  totals: { totalViews: 12, totalLikes: 3, totalComments: 2, totalFavorites: 1, totalWorks: 1 },
  pendingItems: [work],
  recentItems: [work],
  topItems: [work],
  generatedAt: '2026-08-06T12:00:00Z'
}

function pageOf(content: CreatorWorkItem[] = [work]) {
  return {
    content,
    totalElements: content.length,
    totalPages: content.length ? 1 : 0,
    size: 20,
    number: 0,
    first: true,
    last: true,
    empty: content.length === 0
  }
}

describe('creator dashboard API', () => {
  it('maps dashboard item IDs to strings without numeric precision loss', async () => {
    const fetcher = vi.fn().mockResolvedValue({ data: dashboard })

    const result = await fetchCreatorDashboard({ fetcher })

    expect(result.pendingItems[0]?.id).toBe('9223372036854775806')
    expect(result.recentItems[0]?.coverUrl).toBe('/api/v1/media/9001/content')
    expect(typeof result.recentItems[0]?.id).toBe('string')
    expect(fetcher).toHaveBeenCalledWith('/api/v1/content/creator/dashboard', expect.objectContaining({ credentials: 'include' }))
  })

  it('passes type, status, sort, and pagination to the works endpoint', async () => {
    const fetcher = vi.fn().mockResolvedValue({ data: pageOf() })

    await fetchCreatorWorks({ type: 'VIDEO', status: 'PUBLISHED', sort: 'VIEWS', page: 3, size: 10 }, { fetcher })

    expect(fetcher).toHaveBeenCalledWith('/api/v1/content/creator/works', expect.objectContaining({
      query: { type: 'VIDEO', status: 'PUBLISHED', sort: 'VIEWS', page: 3, size: 10 }
    }))
  })
})

describe('creator composables', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('discards account statistics if the session changes while the request is in flight', async () => {
    let resolve!: (value: CreatorDashboard) => void
    const scope = effectScope()
    const state = scope.run(() => useCreatorDashboard({ fetchDashboard: () => new Promise(settle => { resolve = settle }) }))!
    const pending = state.load()
    useAuthSession().invalidateSession()
    resolve(dashboard)
    await pending
    expect(state.dashboard.value).toBeNull()
    expect(state.pending.value).toBe(false)
    scope.stop()
  })

  it('recognizes a zero-data dashboard', async () => {
    const emptyDashboard: CreatorDashboard = {
      ...dashboard,
      statusCounts: { DRAFT: 0, IN_REVIEW: 0, REJECTED: 0, PUBLISHED: 0, ARCHIVED: 0 },
      totals: { totalViews: 0, totalLikes: 0, totalComments: 0, totalFavorites: 0, totalWorks: 0 },
      pendingItems: [], recentItems: [], topItems: []
    }
    const fetchDashboard = vi.fn().mockResolvedValue(emptyDashboard)
    const state = useCreatorDashboard({ fetchDashboard })

    await state.load()

    expect(state.hasWorks.value).toBe(false)
    expect(state.dashboard.value?.totals.totalViews).toBe(0)
    expect(state.error.value).toBeNull()
  })

  it('resets page and performs server requests when filters and sort change', async () => {
    const fetchWorks = vi.fn().mockResolvedValue(pageOf())
    const state = useCreatorWorks({ fetchWorks, initialSize: 10 })

    await state.goToPage(4)
    await state.setType('MUSIC')
    await state.setStatus('IN_REVIEW')
    await state.setSort('LIKES')

    expect(fetchWorks).toHaveBeenNthCalledWith(1, expect.objectContaining({ page: 4, size: 10 }), expect.anything())
    expect(fetchWorks).toHaveBeenNthCalledWith(2, expect.objectContaining({ type: 'MUSIC', page: 1 }), expect.anything())
    expect(fetchWorks).toHaveBeenNthCalledWith(3, expect.objectContaining({ type: 'MUSIC', status: 'IN_REVIEW', page: 1 }), expect.anything())
    expect(fetchWorks).toHaveBeenNthCalledWith(4, expect.objectContaining({ status: 'IN_REVIEW', sort: 'LIKES', page: 1 }), expect.anything())
  })
})

describe('creator dashboard page states', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('renders zero metrics and compact onboarding for an empty creator', async () => {
    const emptyDashboard = {
      ...dashboard,
      statusCounts: { DRAFT: 0, IN_REVIEW: 0, REJECTED: 0, PUBLISHED: 0, ARCHIVED: 0 },
      totals: { totalViews: 0, totalLikes: 0, totalComments: 0, totalFavorites: 0, totalWorks: 0 },
      pendingItems: [], recentItems: [], topItems: []
    }
    ;(globalThis as Record<string, unknown>).$fetch = vi.fn().mockResolvedValue({ data: emptyDashboard })
    const { default: CreatorDashboardPage } = await import('../../app/pages/creator/index.vue')
    const wrapper = mount(CreatorDashboardPage, {
      global: {
        stubs: {
          NuxtLink: { props: ['to'], template: '<a :href="typeof to === \'string\' ? to : to.path"><slot /></a>' },
          UIcon: { props: ['name'], template: '<span :data-icon="name" />' }
        }
      }
    })

    await flushPromises()

    expect(wrapper.find('[data-testid="creator-dashboard-empty"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="creator-summary"]').text()).toContain('0')
    expect(wrapper.find('[data-testid="creator-pending-items"]').exists()).toBe(false)
  })

  it('renders work cover thumbnails with fallback icons across creator dashboard and works pages', async () => {
    const naturalWidth = vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(320)
    try {
      const workWithoutCover: CreatorWorkItem = { ...work, id: '102', type: 'MUSIC', status: 'PUBLISHED', title: 'No cover track', coverUrl: null }
      const populatedDashboard: CreatorDashboard = {
        ...dashboard,
        statusCounts: { DRAFT: 1, IN_REVIEW: 0, REJECTED: 0, PUBLISHED: 1, ARCHIVED: 0 },
        recentItems: [work, workWithoutCover],
        topItems: [work],
        pendingItems: [work]
      }
      ;(globalThis as Record<string, unknown>).$fetch = vi.fn((url: string) => {
        if (url === '/api/v1/content/creator/dashboard') return Promise.resolve({ data: populatedDashboard })
        return Promise.resolve({ data: pageOf([work, workWithoutCover]) })
      })

      const stubs = {
        NuxtLink: { props: ['to'], template: '<a :href="typeof to === \'string\' ? to : to.path"><slot /></a>' },
        UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
        CreatorOverviewCharts: { template: '<div data-testid="charts-stub" />' }
      }
      const { default: CreatorDashboardPage } = await import('../../app/pages/creator/index.vue')
      const dashWrapper = mount(CreatorDashboardPage, { global: { stubs } })
      await flushPromises()

      expect(dashWrapper.get('[data-testid="creator-recent-cover-9223372036854775806-img"]').attributes('src')).toBe('/api/v1/media/9001/content')
      expect(dashWrapper.find('[data-testid="creator-recent-cover-102-fallback"]').exists()).toBe(true)
      expect(dashWrapper.get('[data-testid="creator-top-cover-9223372036854775806-img"]').attributes('src')).toBe('/api/v1/media/9001/content')

      const { default: CreatorWorksPage } = await import('../../app/pages/creator/content/index.vue')
      const worksWrapper = mount(CreatorWorksPage, { global: { stubs } })
      await flushPromises()

      const coverImg = worksWrapper.get('[data-testid="creator-work-cover-9223372036854775806-img"]')
      expect(coverImg.attributes('src')).toBe('/api/v1/media/9001/content')
      expect(worksWrapper.find('[data-testid="creator-work-cover-102-fallback"]').exists()).toBe(true)
      // 非发布态作品保留禁用态查看按钮占位，确保整表操作列「编辑 / 查看 / 删除」纵向对齐
      expect(worksWrapper.get('[data-testid="creator-work-view-disabled-9223372036854775806"]').attributes('disabled')).toBeDefined()
      expect(worksWrapper.find('[data-testid="creator-work-view-102"]').exists()).toBe(true)

      await coverImg.trigger('error')
      expect(worksWrapper.find('[data-testid="creator-work-cover-9223372036854775806-fallback"]').exists()).toBe(true)
    } finally {
      naturalWidth.mockRestore()
    }
  })
})
