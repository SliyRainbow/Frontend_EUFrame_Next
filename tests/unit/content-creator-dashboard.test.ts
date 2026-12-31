import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import {
  CREATOR_WORKS_BATCH_LIMIT,
  batchDeleteCreatorWorks,
  batchUpdateCreatorWorksStatus,
  fetchCreatorDashboard,
  fetchCreatorWorks,
  type CreatorDashboard,
  type CreatorWorkItem
} from '../../app/features/content/api/creatorDashboard'
import { useToast } from '../../app/composables/ui/useToast'
import { useCreatorDashboard } from '../../app/composables/content/useCreatorDashboard'
import { useCreatorWorks } from '../../app/composables/content/useCreatorWorks'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import { ApiError, type SpringPage } from '../../app/services/http'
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

  it('trims and clamps keyword to 100 chars when fetching works', async () => {
    const fetcher = vi.fn().mockResolvedValue({ data: pageOf() })
    const longKeyword = `  ${'a'.repeat(120)}  `

    await fetchCreatorWorks({ keyword: longKeyword }, { fetcher })

    expect(fetcher).toHaveBeenCalledWith('/api/v1/content/creator/works', expect.objectContaining({
      query: expect.objectContaining({ keyword: 'a'.repeat(100) })
    }))
  })

  it('calls canonical batch delete and batch status endpoints and normalizes IDs', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce({
        data: {
          succeeded: [9223372036854775806n.toString()],
          failed: [{ id: 102, status: 409, reason: 'Version conflict' }]
        }
      })
      .mockResolvedValueOnce({
        data: {
          succeeded: ['101'],
          failed: []
        }
      })

    const delResult = await batchDeleteCreatorWorks([{ id: '9223372036854775806', expectedVersion: 4 }], { fetcher })
    expect(fetcher).toHaveBeenNthCalledWith(1, '/api/v1/content/creator/works/batch/delete', expect.objectContaining({
      method: 'POST',
      body: { items: [{ id: '9223372036854775806', expectedVersion: 4 }] }
    }))
    expect(delResult).toEqual({
      succeeded: ['9223372036854775806'],
      failed: [{ id: '102', status: 409, reason: 'Version conflict' }]
    })

    const statusResult = await batchUpdateCreatorWorksStatus('ARCHIVED', [{ id: '101', expectedVersion: 2 }], { fetcher })
    expect(fetcher).toHaveBeenNthCalledWith(2, '/api/v1/content/creator/works/batch/status', expect.objectContaining({
      method: 'POST',
      body: { status: 'ARCHIVED', items: [{ id: '101', expectedVersion: 2 }] }
    }))
    expect(statusResult).toEqual({ succeeded: ['101'], failed: [] })

    expect(await batchDeleteCreatorWorks([], { fetcher })).toEqual({ succeeded: [], failed: [] })
    expect(fetcher).toHaveBeenCalledTimes(2)
  })
})

describe('creator composables', () => {
  beforeEach(() => resetNuxtImportMocks())

  it('discards account statistics if the session changes while the request is in flight', async () => {
    let resolve!: (value: CreatorDashboard) => void
    const scope = effectScope()
    const state = scope.run(() => useCreatorDashboard({ fetchDashboard: () => new Promise((settle) => { resolve = settle }) }))!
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

  it('resets page and clears selection on keyword, filter, and page changes and enforces 50-item cap', async () => {
    const manyWorks = Array.from({ length: 55 }, (_, i) => ({
      ...work,
      id: String(i + 1),
      status: i === 0 ? 'ARCHIVED' as const : 'PUBLISHED' as const,
      version: i + 1
    }))
    const fetchWorks = vi.fn().mockResolvedValue(pageOf(manyWorks))
    const batchDelete = vi.fn().mockResolvedValue({ succeeded: ['1'], failed: [] })
    const batchUpdateStatus = vi.fn().mockResolvedValue({ succeeded: ['2'], failed: [] })
    const state = useCreatorWorks({ fetchWorks, batchDelete, batchUpdateStatus, initialSize: 60 })

    await state.load()
    state.toggleSelectAll()
    expect(state.selectedCount.value).toBe(CREATOR_WORKS_BATCH_LIMIT)
    expect(state.toggleSelection('55')).toBe(false)
    expect(state.canBulkArchive.value).toBe(true)
    expect(state.canBulkMoveToDraft.value).toBe(true)

    await state.setKeyword('  draft prefix  ')
    expect(state.selectedCount.value).toBe(0)
    expect(state.currentPage.value).toBe(1)
    expect(fetchWorks).toHaveBeenLastCalledWith(expect.objectContaining({ keyword: 'draft prefix', page: 1 }), expect.anything())

    state.toggleSelection('1')
    await state.goToPage(2)
    expect(state.selectedCount.value).toBe(0)

    state.toggleSelection('1')
    await state.batchDeleteSelected()
    expect(batchDelete).toHaveBeenCalledWith([{ id: '1', expectedVersion: 1 }], expect.anything())
    expect(state.selectedCount.value).toBe(0)

    state.toggleSelection('2')
    await state.batchUpdateSelectedStatus('ARCHIVED')
    expect(batchUpdateStatus).toHaveBeenCalledWith('ARCHIVED', [{ id: '2', expectedVersion: 2 }], expect.anything())
    expect(state.selectedCount.value).toBe(0)
  })

  it('ignores stale out-of-order responses and keeps pending until the latest works request settles', async () => {
    const workA: CreatorWorkItem = { ...work, id: '301', type: 'VIDEO', title: 'Stale video' }
    const workB: CreatorWorkItem = { ...work, id: '302', type: 'MUSIC', title: 'Latest music' }
    const resolvers: Array<(value: SpringPage<CreatorWorkItem>) => void> = []
    const signals: Array<AbortSignal | undefined> = []
    const fetchWorks = vi.fn((_query, options) => {
      signals.push(options?.signal)
      return new Promise<SpringPage<CreatorWorkItem>>((resolve) => {
        resolvers.push(resolve)
      })
    })
    const scope = effectScope()
    const state = scope.run(() => useCreatorWorks({ fetchWorks }))!

    const first = state.setType('VIDEO')
    const second = state.setType('MUSIC')

    expect(signals[0]?.aborted).toBe(true)
    expect(signals[1]?.aborted).toBe(false)
    expect(state.pending.value).toBe(true)

    resolvers[0]!(pageOf([workA]))
    expect(await first).toBeNull()
    expect(state.page.value).toBeNull()
    expect(state.pending.value).toBe(true)

    resolvers[1]!(pageOf([workB]))
    await second
    expect(state.items.value.map(item => item.id)).toEqual(['302'])
    expect(state.pending.value).toBe(false)
    expect(state.error.value).toBeNull()
    scope.stop()
  })

  it('silences superseded ApiError rejections without setting error or clearing pending', async () => {
    const workLatest: CreatorWorkItem = { ...work, id: '303', status: 'PUBLISHED', title: 'Published item' }
    const handlers: Array<{
      resolve: (value: SpringPage<CreatorWorkItem>) => void
      reject: (reason: unknown) => void
    }> = []
    const fetchWorks = vi.fn(() => new Promise<SpringPage<CreatorWorkItem>>((resolve, reject) => {
      handlers.push({ resolve, reject })
    }))
    const scope = effectScope()
    const state = scope.run(() => useCreatorWorks({ fetchWorks }))!

    const first = state.setStatus('DRAFT')
    const second = state.setStatus('PUBLISHED')

    const staleError = new ApiError(0, 'Aborted')
    handlers[0]!.reject(staleError)
    expect(await first).toBeNull()
    expect(staleError.silent).toBe(true)
    expect(state.error.value).toBeNull()
    expect(state.pending.value).toBe(true)

    handlers[1]!.resolve(pageOf([workLatest]))
    await second
    expect(state.items.value.map(item => item.id)).toEqual(['303'])
    expect(state.error.value).toBeNull()
    expect(state.pending.value).toBe(false)
    scope.stop()
  })

  it('discards works responses and resets state when session changes while in flight', async () => {
    const workInitial: CreatorWorkItem = { ...work, id: '304', title: 'Session A item' }
    let resolveSecond!: (value: SpringPage<CreatorWorkItem>) => void
    const fetchWorks = vi.fn()
      .mockResolvedValueOnce(pageOf([workInitial]))
      .mockImplementationOnce(() => new Promise<SpringPage<CreatorWorkItem>>((resolve) => {
        resolveSecond = resolve
      }))
    const scope = effectScope()
    const state = scope.run(() => useCreatorWorks({ fetchWorks }))!

    await state.load()
    state.toggleSelection('304')
    expect(state.selectedCount.value).toBe(1)

    const inFlight = state.goToPage(2)
    expect(state.pending.value).toBe(true)

    useAuthSession().invalidateSession()
    expect(state.page.value).toBeNull()
    expect(state.selectedIds.value).toEqual([])
    expect(state.pending.value).toBe(false)
    expect(state.error.value).toBeNull()

    resolveSecond(pageOf([work]))
    expect(await inFlight).toBeNull()
    expect(state.page.value).toBeNull()
    expect(state.pending.value).toBe(false)
    scope.stop()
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

  it('supports debounced search, row/select-all checkboxes, bulk actions modal, and summary toast on /creator/content', async () => {
    vi.useFakeTimers()
    useToast().toasts.value = []
    try {
      const workA: CreatorWorkItem = { ...work, id: '201', status: 'PUBLISHED', title: 'Alpha Video', version: 2 }
      const workB: CreatorWorkItem = { ...work, id: '202', status: 'ARCHIVED', title: 'Beta Draft', version: 5 }
      const fetchMock = vi.fn((url: string, options?: { method?: string, query?: Record<string, unknown>, body?: unknown }) => {
        if (url === '/api/v1/content/creator/works') {
          return Promise.resolve({ data: pageOf([workA, workB]) })
        }
        if (url === '/api/v1/content/creator/works/batch/status' && options?.method === 'POST') {
          return Promise.resolve({
            data: {
              succeeded: ['201'],
              failed: [{ id: '202', status: 409, reason: 'Already archived' }]
            }
          })
        }
        if (url === '/api/v1/content/creator/works/batch/delete' && options?.method === 'POST') {
          return Promise.resolve({ data: { succeeded: ['201', '202'], failed: [] } })
        }
        return Promise.resolve({ data: {} })
      })
      ;(globalThis as Record<string, unknown>).$fetch = fetchMock

      const stubs = {
        NuxtLink: { props: ['to'], template: '<a :href="typeof to === \'string\' ? to : to.path"><slot /></a>' },
        UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
        ModalDialog: {
          props: ['open', 'title'],
          emits: ['close'],
          template: '<div v-if="open" v-bind="$attrs"><h2>{{ title }}</h2><slot /><slot name="actions" /></div>'
        }
      }
      const { default: CreatorWorksPage } = await import('../../app/pages/creator/content/index.vue')
      const wrapper = mount(CreatorWorksPage, { global: { stubs } })
      await flushPromises()

      expect(wrapper.find('[data-testid="creator-works-bulk-bar"]').exists()).toBe(false)

      // Select all on current page
      await wrapper.get('[data-testid="creator-works-select-all"]').trigger('change')
      expect(wrapper.find('[data-testid="creator-works-bulk-bar"]').exists()).toBe(true)
      expect(wrapper.get('[data-testid="creator-works-selected-count"]').text()).toContain('2')
      expect(wrapper.find('[data-testid="creator-works-bulk-archive"]').exists()).toBe(true)
      expect(wrapper.find('[data-testid="creator-works-bulk-draft"]').exists()).toBe(true)

      // Trigger Bulk Archive -> opens single confirmation modal -> confirm
      await wrapper.get('[data-testid="creator-works-bulk-archive"]').trigger('click')
      expect(wrapper.find('[data-testid="creator-works-bulk-dialog"]').exists()).toBe(true)
      await wrapper.get('[data-testid="creator-works-bulk-confirm"]').trigger('click')
      await flushPromises()

      expect(fetchMock).toHaveBeenCalledWith('/api/v1/content/creator/works/batch/status', expect.objectContaining({
        method: 'POST',
        body: {
          status: 'ARCHIVED',
          items: [
            { id: '201', expectedVersion: 2 },
            { id: '202', expectedVersion: 5 }
          ]
        }
      }))
      expect(wrapper.find('[data-testid="creator-works-bulk-bar"]').exists()).toBe(false)
      expect(useToast().toasts.value[0]?.color).toBe('warning')
      expect(useToast().toasts.value[0]?.description).toContain('Already archived')

      // Debounced keyword search
      const searchField = wrapper.get('[data-testid="creator-works-search"]')
      ;(searchField.element as unknown as { value: string }).value = 'Alpha'
      await searchField.trigger('input')
      await vi.advanceTimersByTimeAsync(350)
      await flushPromises()

      expect(fetchMock).toHaveBeenCalledWith('/api/v1/content/creator/works', expect.objectContaining({
        query: expect.objectContaining({ keyword: 'Alpha', page: 1 })
      }))

      wrapper.unmount()
    } finally {
      vi.useRealTimers()
    }
  })

  it('shows compact inline LoadErrorState above cached works on post-initial filter failure and retries cleanly', async () => {
    const cachedWork: CreatorWorkItem = { ...work, id: '401', type: 'VIDEO', title: 'Cached video' }
    const retriedWork: CreatorWorkItem = { ...work, id: '402', type: 'MUSIC', title: 'Retried music' }
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ data: pageOf([cachedWork]) })
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({ data: pageOf([retriedWork]) })
    ;(globalThis as Record<string, unknown>).$fetch = fetchMock

    const stubs = {
      NuxtLink: { props: ['to'], template: '<a :href="typeof to === \'string\' ? to : to.path"><slot /></a>' },
      UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
      UMdSelect: {
        props: ['modelValue', 'options', 'testId', 'disabled'],
        emits: ['update:model-value'],
        template: '<select :data-testid="testId" :value="modelValue" :disabled="disabled" @change="$emit(\'update:model-value\', $event.target.value)"><option v-for="opt in options" :key="opt.value" :value="opt.value">{{ opt.label }}</option></select>'
      }
    }
    const { default: CreatorWorksPage } = await import('../../app/pages/creator/content/index.vue')
    const wrapper = mount(CreatorWorksPage, { global: { stubs } })
    await flushPromises()

    expect(wrapper.find('[data-testid="creator-works-list"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="creator-work-401"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="creator-works-error"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="creator-works-inline-error"]').exists()).toBe(false)

    await wrapper.get('[data-testid="creator-works-type"]').setValue('MUSIC')
    await flushPromises()

    expect(wrapper.find('[data-testid="creator-works-inline-error"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="creator-works-error"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="creator-works-list"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="creator-work-401"]').exists()).toBe(true)

    await wrapper.get('[data-testid="creator-works-inline-error"] md-text-button').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="creator-works-inline-error"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="creator-work-402"]').exists()).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(fetchMock).toHaveBeenLastCalledWith('/api/v1/content/creator/works', expect.objectContaining({
      query: expect.objectContaining({ type: 'MUSIC', page: 1 })
    }))

    wrapper.unmount()
  })

  it('shows compact inline LoadErrorState above EmptyState when a post-initial filter fails on an empty page', async () => {
    const recoveredWork: CreatorWorkItem = { ...work, id: '403', type: 'MUSIC', title: 'Recovered music' }
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ data: pageOf([]) })
      .mockRejectedValueOnce(new Error('Temporary failure'))
      .mockResolvedValueOnce({ data: pageOf([recoveredWork]) })
    ;(globalThis as Record<string, unknown>).$fetch = fetchMock

    const stubs = {
      NuxtLink: { props: ['to'], template: '<a :href="typeof to === \'string\' ? to : to.path"><slot /></a>' },
      UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
      UMdSelect: {
        props: ['modelValue', 'options', 'testId', 'disabled'],
        emits: ['update:model-value'],
        template: '<select :data-testid="testId" :value="modelValue" :disabled="disabled" @change="$emit(\'update:model-value\', $event.target.value)"><option v-for="opt in options" :key="opt.value" :value="opt.value">{{ opt.label }}</option></select>'
      }
    }
    const { default: CreatorWorksPage } = await import('../../app/pages/creator/content/index.vue')
    const wrapper = mount(CreatorWorksPage, { global: { stubs } })
    await flushPromises()

    expect(wrapper.find('[data-testid="creator-works-empty"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="creator-works-inline-error"]').exists()).toBe(false)

    await wrapper.get('[data-testid="creator-works-type"]').setValue('MUSIC')
    await flushPromises()

    expect(wrapper.find('[data-testid="creator-works-inline-error"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="creator-works-error"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="creator-works-empty"]').exists()).toBe(true)

    await wrapper.get('[data-testid="creator-works-inline-error"] md-text-button').trigger('click')
    await flushPromises()

    expect(wrapper.find('[data-testid="creator-works-inline-error"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="creator-work-403"]').exists()).toBe(true)

    wrapper.unmount()
  })
})
