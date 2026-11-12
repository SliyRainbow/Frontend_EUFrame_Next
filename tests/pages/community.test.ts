import { mount, flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import { resetNuxtImportMocks, setMockRoute, useState } from '#imports'
import CommunityPage from '../../app/pages/community/index.vue'
import type { ForumBoard, ForumTopicPage, ForumTopicSummary } from '../../app/features/forum/api/forum'

vi.mock('../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => ({ sessionKey: ref('guest'), isAuthenticated: ref(false), currentUser: ref(null) })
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
  topics: () => Promise<ForumTopicPage>
  boards?: () => Promise<ForumBoard[]>
}) {
  ;(globalThis as Record<string, unknown>).$fetch = vi.fn(async (url: string) => {
    if (url === '/api/forum/boards') return { code: 200, data: await (handlers.boards?.() ?? Promise.resolve([])) }
    if (url === '/api/forum/topics') return { code: 200, data: await handlers.topics() }
    throw new Error(`unexpected fetch: ${url}`)
  })
}

/** 版块目录走 useState 共享，mock 的 stateStore 不随用例清空，需手动复位。 */
function resetBoardState() {
  useState<ForumBoard[]>('forum-boards', () => []).value = []
  useState<boolean>('forum-boards-loaded', () => false).value = false
  useState<boolean>('forum-boards-pending', () => false).value = false
  useState<boolean>('forum-boards-following', () => false).value = false
  useState<string | null>('forum-boards-error', () => null).value = null
}

describe('CommunityPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    resetBoardState()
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
    expect(wrapper.text()).toContain('帖子加载失败')

    failing = false
    await wrapper.get('[data-testid="forum-retry"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('[data-testid="forum-topic-item"]')).toHaveLength(1)
    expect(wrapper.text()).toContain('恢复后的帖子')
    wrapper.unmount()
  })

  it('holds a board-card placeholder while boards resolve on a board landing', async () => {
    setMockRoute({ path: '/community', query: { board: 'water' } })
    const boardsPending = deferred<ForumBoard[]>()
    stubFetch({ topics: async () => page([topic('1', '灌水帖')]), boards: () => boardsPending.promise })
    const wrapper = mount(CommunityPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="forum-board-card-skeleton"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="forum-board-card"]').exists()).toBe(false)

    boardsPending.resolve([board('water', '聊天灌水')])
    await flushPromises()
    expect(wrapper.find('[data-testid="forum-board-card-skeleton"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="forum-board-card"]').text()).toContain('聊天灌水')
    wrapper.unmount()
  })

  it('renders neither board card nor placeholder on the all-topics landing', async () => {
    stubFetch({ topics: async () => page([]) })
    const wrapper = mount(CommunityPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="forum-board-card-skeleton"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="forum-board-card"]').exists()).toBe(false)
    wrapper.unmount()
  })
})
