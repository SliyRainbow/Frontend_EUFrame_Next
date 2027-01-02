import { mount, flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import { navigateTo, resetNuxtImportMocks, routeLeaveGuards, setMockRoute, useState } from '#imports'
import CommunityPage from '../../app/pages/community/index.vue'
import { defaultPublicSettings } from '../../app/composables/system/useSiteSettings'
import type { ForumBoard, ForumTopicPage, ForumTopicSummary } from '../../app/features/forum/api/forum'

const mockAuthSession = {
  sessionKey: ref('guest'),
  isAuthenticated: ref(false),
  isBackoffice: ref(false),
  currentUser: ref<{ id: string, role: string } | null>(null)
}
const mockAuthDialog = vi.hoisted(() => ({ openAuthDialog: vi.fn() }))

vi.mock('../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => mockAuthSession
}))
vi.mock('../../app/composables/auth/useAuthDialog', () => ({
  useAuthDialog: () => mockAuthDialog
}))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

function topic(id: string, title: string): ForumTopicSummary {
  return {
    id, boardSlug: 'general', boardName: '聊天灌水', type: 'DISCUSSION', status: 'PUBLISHED', solved: false,
    title, excerpt: `${title} 的摘要`, coverImage: '',
    author: { id: '9', displayName: '小马', avatarUrl: '' },
    labels: [], pinnedScope: 'NONE', featured: false, locked: false,
    viewCount: 12, replyCount: 3, favoriteCount: 1, scoreTotal: 0,
    lastReplyAt: '2026-08-20T10:00:00', createdAt: '2026-08-19T10:00:00'
  }
}

function page(items: ForumTopicSummary[], pinned: ForumTopicSummary[] = []): ForumTopicPage {
  return { pinned, items, nextCursor: null, hasMore: false }
}

function board(slug: string, name: string): ForumBoard {
  return {
    id: '1', slug, name, description: '版块简介', icon: '',
    categorySlug: '', categoryName: '', viewAccess: 'PUBLIC', postAccess: 'SIGNIN',
    topicCount: 10, replyCount: 20, followCount: 3, followed: false, lastActiveAt: null
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

/** 按 URL 分发的 $fetch 桩：帖子流必给，版块目录默认空。 */
function stubFetch(handlers: {
  topics: (query: Record<string, string>) => Promise<ForumTopicPage>
  boards?: () => Promise<ForumBoard[]>
}) {
  ;(globalThis as Record<string, unknown>).$fetch = vi.fn(async (url: string, options: { query: Record<string, string> }) => {
    if (url === '/api/v1/forum/highlights') return { data: [] }
    if (url === '/api/v1/forum/subjects') return { data: [] }
    if (url === '/api/v1/forum/boards') return { data: await (handlers.boards?.() ?? Promise.resolve([])) }
    if (url === '/api/v1/forum/topics') return { data: await handlers.topics(options.query) }
    throw new Error(`unexpected fetch: ${url}`)
  })
}

/** 版块目录走 useState 共享，mock 的 stateStore 不随用例清空，需手动复位。 */
function resetBoardState() {
  useState<ForumBoard[]>('forum-boards', () => []).value = []
  useState<boolean>('forum-boards-loaded', () => false).value = false
  useState<boolean>('forum-boards-pending', () => false).value = false
  useState<boolean>('forum-boards-following', () => false).value = false
  useState<string | null>('forum-boards-error-key', () => null).value = null
}

describe('CommunityPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    resetBoardState()
    mockAuthSession.sessionKey.value = 'guest'
    mockAuthSession.isAuthenticated.value = false
    mockAuthSession.isBackoffice.value = false
    mockAuthSession.currentUser.value = null
    mockAuthDialog.openAuthDialog.mockReset()
    useState('site-settings', defaultPublicSettings).value = defaultPublicSettings()
    setMockRoute({ path: '/community', query: {} })
  })

  it('shows the skeleton list while the first page is loading', async () => {
    const pending = deferred<ForumTopicPage>()
    stubFetch({ topics: () => pending.promise })
    const wrapper = mount(CommunityPage, { global })

    expect(wrapper.find('[data-testid="forum-skeleton"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid="forum-topic-item-skeleton"]')).toHaveLength(8)
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(false)

    pending.resolve(page([topic('1', '第一帖')]))
    await flushPromises()
    expect(wrapper.find('[data-testid="forum-skeleton"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('renders pinned and timeline topics after the feed resolves', async () => {
    stubFetch({
      topics: async () => page(
        [topic('2', '时间线帖子')],
        [{ ...topic('1', '置顶公告'), pinnedScope: 'GLOBAL' }]
      )
    })
    const wrapper = mount(CommunityPage, { global })
    await flushPromises()

    const rows = wrapper.findAll('[data-testid="forum-topic-item"]')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.text()).toContain('置顶公告')
    expect(rows[1]!.text()).toContain('时间线帖子')
    wrapper.unmount()
  })

  it('renders the empty state only after loading finishes with no topics', async () => {
    stubFetch({ topics: async () => page([]) })
    const wrapper = mount(CommunityPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="forum-skeleton"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="empty-state"]').text()).toContain('这里还没有帖子')
    wrapper.unmount()
  })

  it('shows the error state with a working retry', async () => {
    let failing = true
    stubFetch({
      topics: async () => {
        if (failing) throw new Error('backend down')
        return page([topic('1', '恢复后的帖子')])
      }
    })
    const wrapper = mount(CommunityPage, { global })
    await flushPromises()
    expect(wrapper.text()).toContain('加载失败，请重试')

    failing = false
    await wrapper.get('[data-testid="forum-retry"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('[data-testid="forum-topic-item"]')).toHaveLength(1)
    expect(wrapper.text()).toContain('恢复后的帖子')
    wrapper.unmount()
  })

  it('holds compact board context while the directory loads', async () => {
    setMockRoute({ path: '/community', query: { board: 'water' } })
    const boardsPending = deferred<ForumBoard[]>()
    stubFetch({ topics: async () => page([topic('1', '灌水帖')]), boards: () => boardsPending.promise })
    const wrapper = mount(CommunityPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="forum-board-context-skeleton"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="forum-board-context"]').exists()).toBe(false)

    boardsPending.resolve([board('water', '聊天灌水')])
    await flushPromises()
    expect(wrapper.find('[data-testid="forum-board-context-skeleton"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="forum-board-menu"]').text()).toContain('聊天灌水')
    expect(wrapper.get('[data-testid="forum-board-context"]').text()).toContain('版块简介')
    wrapper.unmount()
  })

  it('keeps only an accessible title on the all-topics landing', async () => {
    stubFetch({ topics: async () => page([]) })
    const wrapper = mount(CommunityPage, { global })
    await flushPromises()

    expect(wrapper.get('h1').classes()).toContain('sr-only')
    expect(wrapper.find('[data-testid="forum-board-context-skeleton"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="forum-board-context"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('uses a single page error and retries failed initial regions without duplicate requests', async () => {
    let failed = true
    const gate = deferred<ForumTopicPage>()
    const topics = vi.fn(async () => {
      if (failed) throw new Error('offline')
      return gate.promise
    })
    const boards = vi.fn(async () => {
      if (failed) throw new Error('offline')
      return [board('water', '聊天灌水')]
    })
    stubFetch({ topics, boards })
    const wrapper = mount(CommunityPage, { global })
    await flushPromises()
    expect(wrapper.findAll('[role="alert"]')).toHaveLength(1)
    expect(wrapper.find('[data-testid="forum-skeleton"]').exists()).toBe(false)
    failed = false
    await wrapper.get('[data-testid="forum-retry"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="forum-retry"]').attributes()).toHaveProperty('disabled')
    await wrapper.get('[data-testid="forum-retry"]').trigger('click')
    expect(topics).toHaveBeenCalledTimes(2)
    expect(boards).toHaveBeenCalledTimes(2)
    gate.resolve(page([topic('1', '恢复帖子')]))
    await flushPromises()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="forum-topic-item"]')).toHaveLength(1)
    wrapper.unmount()
  })

  it('preserves readable topics when the directory fails and retries only the failed region', async () => {
    let failed = true
    const topics = vi.fn(async () => page([topic('1', '可读帖子')]))
    stubFetch({ topics, boards: async () => {
      if (failed) throw new Error('directory offline')
      return [board('water', '聊天灌水')]
    } })
    const wrapper = mount(CommunityPage, { global })
    await flushPromises()
    expect(wrapper.find('[data-testid="forum-page-error"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="forum-partial-error"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid="forum-topic-item"]')).toHaveLength(1)
    failed = false
    await wrapper.get('[data-testid="forum-retry"]').trigger('click')
    await flushPromises()
    expect(topics).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('preserves topics on pagination failure and retries the same cursor', async () => {
    let failed = true
    const queries: Array<Record<string, string>> = []
    stubFetch({ topics: async (query) => {
      queries.push(query)
      if (!query.cursor) return { ...page([topic('1', '已加载')]), hasMore: true, nextCursor: 'next' }
      if (failed) throw new Error('next page offline')
      return page([topic('2', '下一页')])
    } })
    const wrapper = mount(CommunityPage, { global })
    await flushPromises()
    await wrapper.get('[data-testid="forum-load-more"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('[data-testid="forum-topic-item"]')).toHaveLength(1)
    expect(wrapper.find('[data-testid="forum-load-more-error"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="forum-skeleton"]').exists()).toBe(false)
    failed = false
    await wrapper.get('[data-testid="forum-load-more-retry"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('[data-testid="forum-topic-item"]')).toHaveLength(2)
    expect(queries.map(query => query.cursor)).toEqual([undefined, 'next', 'next'])
    wrapper.unmount()
  })

  it('appends inline skeleton cards while lazy-loading the next cursor batch', async () => {
    const nextBatch = deferred<ForumTopicPage>()
    stubFetch({
      topics: async query => query.cursor
        ? nextBatch.promise
        : { ...page([topic('1', '首屏帖子')]), hasMore: true, nextCursor: 'next' }
    })
    const wrapper = mount(CommunityPage, { global })
    await flushPromises()
    expect(wrapper.find('[data-testid="forum-feed-sentinel"]').exists()).toBe(true)

    await wrapper.get('[data-testid="forum-load-more"]').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-testid="forum-topic-list"]').findAll('[data-testid="forum-topic-item-skeleton"]')).toHaveLength(3)

    nextBatch.resolve(page([topic('2', '追加帖子')]))
    await flushPromises()
    expect(wrapper.get('[data-testid="forum-topic-list"]').findAll('[data-testid="forum-topic-item-skeleton"]')).toHaveLength(0)
    expect(wrapper.findAll('[data-testid="forum-topic-item"]')).toHaveLength(2)
    wrapper.unmount()
  })

  it('groups solved questions under Questions and preserves the board and sort when filtering', async () => {
    setMockRoute({ path: '/community', query: { board: 'water', sort: 'hot', filter: 'solved' } })
    stubFetch({ topics: async () => page([]) })
    const wrapper = mount(CommunityPage, { global })
    await flushPromises()
    expect(wrapper.get('[data-filter-key="question"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.find('[data-filter-key="solved"]').exists()).toBe(false)
    await wrapper.get('[data-filter-key="featured"]').trigger('click')
    expect(navigateTo).toHaveBeenCalledWith({ path: '/community', query: { board: 'water', sort: 'hot', filter: 'featured' } })
    wrapper.unmount()
  })

  it('keeps notices in a closed disclosure and leaves board-scoped pins in the topic stream', async () => {
    const pins = [1, 2, 3, 4].map(id => ({ ...topic(String(id), `公告${id}`), pinnedScope: 'GLOBAL' as const }))
    stubFetch({ topics: async () => page([{ ...topic('5', '版内置顶'), pinnedScope: 'BOARD' }], pins) })
    const wrapper = mount(CommunityPage, { global })
    await flushPromises()
    expect(wrapper.get('[data-testid="forum-pinned"]').element.tagName).toBe('DETAILS')
    expect(wrapper.get('[data-testid="forum-pinned"]').attributes('open')).toBeUndefined()
    expect(wrapper.get('[data-testid="forum-topic-list"]').text()).toContain('版内置顶')
    expect(wrapper.get('[data-testid="forum-pinned"]').findAll('[data-testid="forum-topic-item"]')).toHaveLength(4)
    wrapper.unmount()
  })

  it('renders backend summaries and omits repeated board labels in a board-specific feed', async () => {
    setMockRoute({ path: '/community', query: { board: 'water' } })
    stubFetch({ topics: async () => page([topic('1', '内容预览')]), boards: async () => [board('water', '聊天灌水')] })
    const wrapper = mount(CommunityPage, { global })
    await flushPromises()
    expect(wrapper.get('[data-testid="forum-topic-excerpt"]').text()).toBe('内容预览 的摘要')
    expect(wrapper.get('[data-testid="forum-topic-list"]').find('[data-testid="forum-topic-board"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="forum-board-navigation"]').text()).toContain('版块简介')
    wrapper.unmount()
  })

  it('forwards board and poll query params on /community?compose=1 redirect', async () => {
    setMockRoute({ path: '/community', query: { compose: '1', board: 'water', poll: '1' } })
    stubFetch({ topics: async () => page([]) })
    const wrapper = mount(CommunityPage, { global })
    await flushPromises()
    expect(navigateTo).toHaveBeenCalledWith(
      { path: '/creator/new', query: { type: 'FORUM', board: 'water', poll: '1' } },
      { replace: true }
    )
    wrapper.unmount()
  })

  it('opens the login dialog when a guest selects Full editor from the toolbar overflow menu', async () => {
    stubFetch({ topics: async () => page([]), boards: async () => [board('water', '聊天灌水')] })
    const wrapper = mount(CommunityPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="forum-tools-menu"]').trigger('click')
    const fullEditorItem = document.body.querySelector<HTMLButtonElement>('[data-testid="forum-tools-menu-item-full-editor"]')
    expect(fullEditorItem).not.toBeNull()
    fullEditorItem!.click()
    await flushPromises()
    expect(mockAuthDialog.openAuthDialog).toHaveBeenCalledWith('login')
    expect(navigateTo).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('navigates to /creator/new with activeBoard when an authenticated user selects Full editor and disables it when restricted', async () => {
    mockAuthSession.sessionKey.value = 'user:1'
    mockAuthSession.isAuthenticated.value = true
    mockAuthSession.currentUser.value = { id: '1', role: 'USER' }
    setMockRoute({ path: '/community', query: { board: 'water' } })
    ;(globalThis as Record<string, unknown>).$fetch = vi.fn(async (url: string) => {
      if (url === '/api/v1/forum/highlights') return { data: [] }
      if (url === '/api/v1/forum/subjects') return { data: [] }
      if (url === '/api/v1/forum/moderation/scope') return { data: { siteWide: false, boardSlugs: [] } }
      if (url === '/api/v1/forum/boards') return { data: [board('water', '聊天灌水'), { ...board('staff', '站务公告'), postAccess: 'MODERATOR' }] }
      if (url === '/api/v1/forum/topics') return { data: page([]) }
      throw new Error(`unexpected fetch: ${url}`)
    })

    const wrapper = mount(CommunityPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="forum-tools-menu"]').trigger('click')
    const fullEditorItem = document.body.querySelector<HTMLButtonElement>('[data-testid="forum-tools-menu-item-full-editor"]')
    expect(fullEditorItem).not.toBeNull()
    fullEditorItem!.click()
    await flushPromises()
    expect(navigateTo).toHaveBeenCalledWith({
      path: '/creator/new',
      query: { type: 'FORUM', board: 'water' }
    })
    wrapper.unmount()

    navigateTo.mockClear()
    setMockRoute({ path: '/community', query: { board: 'staff' } })
    const restrictedWrapper = mount(CommunityPage, { global })
    await flushPromises()
    await restrictedWrapper.get('[data-testid="forum-tools-menu"]').trigger('click')
    const disabledItem = document.body.querySelector<HTMLButtonElement>('[data-testid="forum-tools-menu-item-full-editor"]')
    expect(disabledItem).not.toBeNull()
    expect(disabledItem!.disabled).toBe(true)
    restrictedWrapper.unmount()
  })

  it('renders ForumQuickPostGuestPrompt for guests without mounting the composer or UnsavedChangesGuard, and hides it on page error', async () => {
    const addListenerSpy = vi.spyOn(window, 'addEventListener')
    stubFetch({ topics: async () => page([]), boards: async () => [board('water', '聊天灌水')] })
    const wrapper = mount(CommunityPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="forum-quick-post"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="quick-post-title"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="quick-post-body"]').exists()).toBe(false)
    expect(routeLeaveGuards).toHaveLength(0)
    expect(addListenerSpy.mock.calls.some(([event]) => String(event) === 'beforeunload')).toBe(false)

    await wrapper.get('[data-testid="forum-compose-button"]').trigger('click')
    expect(mockAuthDialog.openAuthDialog).toHaveBeenCalledWith('login')
    wrapper.unmount()

    stubFetch({
      topics: async () => { throw new Error('offline') },
      boards: async () => { throw new Error('offline') }
    })
    const errorWrapper = mount(CommunityPage, { global })
    await flushPromises()
    expect(errorWrapper.find('[data-testid="forum-page-error"]').exists()).toBe(true)
    expect(errorWrapper.find('[data-testid="forum-quick-post"]').exists()).toBe(false)
    errorWrapper.unmount()
    addListenerSpy.mockRestore()
  })

  it('switches cleanly between ForumQuickPostGuestPrompt and lazy ForumQuickPost across sign-in and sign-out', async () => {
    const addListenerSpy = vi.spyOn(window, 'addEventListener')
    const removeListenerSpy = vi.spyOn(window, 'removeEventListener')
    ;(globalThis as Record<string, unknown>).$fetch = vi.fn(async (url: string) => {
      if (url === '/api/v1/forum/highlights') return { data: [] }
      if (url === '/api/v1/forum/subjects') return { data: [] }
      if (url === '/api/v1/forum/moderation/scope') return { data: { siteWide: false, boardSlugs: [] } }
      if (url === '/api/v1/forum/boards') return { data: [board('water', '聊天灌水')] }
      if (url === '/api/v1/forum/topics') return { data: page([]) }
      throw new Error(`unexpected fetch: ${url}`)
    })

    const wrapper = mount(CommunityPage, { global })
    await flushPromises()
    expect(wrapper.find('[data-testid="quick-post-body"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="forum-quick-post"]').exists()).toBe(true)
    expect(routeLeaveGuards).toHaveLength(0)

    mockAuthSession.sessionKey.value = 'user:1'
    mockAuthSession.isAuthenticated.value = true
    mockAuthSession.currentUser.value = { id: '1', role: 'USER' }
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.find('[data-testid="quick-post-title"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="quick-post-body"]').exists()).toBe(true)
    expect(routeLeaveGuards.length).toBeGreaterThan(0)

    await wrapper.get('[data-testid="quick-post-title"]').setValue('未保存的草稿')
    await flushPromises()
    expect(addListenerSpy.mock.calls.some(([event]) => String(event) === 'beforeunload')).toBe(true)

    mockAuthSession.sessionKey.value = 'guest'
    mockAuthSession.isAuthenticated.value = false
    mockAuthSession.currentUser.value = null
    await flushPromises()

    expect(wrapper.find('[data-testid="quick-post-body"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="forum-quick-post"]').exists()).toBe(true)
    expect(removeListenerSpy.mock.calls.some(([event]) => String(event) === 'beforeunload')).toBe(true)

    wrapper.unmount()
    addListenerSpy.mockRestore()
    removeListenerSpy.mockRestore()
  })
})
