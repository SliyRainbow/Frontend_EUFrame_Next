import { defineComponent, h, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import AdminForumTopics from '../../../app/components/admin/forum/AdminForumTopics.vue'
import type { AdminForumTopicItem, AdminForumTopicRevisionPayload } from '../../../app/features/forum/api/admin'
import type { ForumTopicDetail } from '../../../app/features/forum/api/forum'

const workbenchTracker = vi.hoisted(() => ({
  moduleEvaluated: vi.fn(),
  lastBusy: false,
  triggerRevise: null as ((payload: AdminForumTopicRevisionPayload, done: () => void) => void) | null
}))

vi.mock('../../../app/components/admin/forum/AdminForumTopicWorkbench.vue', () => {
  workbenchTracker.moduleEvaluated()
  return {
    __esModule: true,
    default: defineComponent({
      name: 'AdminForumTopicWorkbenchStub',
      props: {
        topic: { type: Object, required: true },
        detail: { type: Object, default: null },
        busy: { type: Boolean, default: false }
      },
      emits: ['revise', 'close'],
      setup(props, { emit }) {
        workbenchTracker.triggerRevise = (payload, done) => emit('revise', payload, done)
        return () => {
          workbenchTracker.lastBusy = props.busy
          return h('div', {
            'data-testid': 'forum-workbench-async-stub',
            'data-busy': String(props.busy),
            'data-title': (props.detail as ForumTopicDetail | null)?.title ?? (props.topic as AdminForumTopicItem).title
          })
        }
      }
    })
  }
})

const forumAdminApi = vi.hoisted(() => ({
  fetchAdminForumTopics: vi.fn(),
  fetchAdminForumBoards: vi.fn(),
  reviewAdminForumTopic: vi.fn(),
  moderateAdminForumTopic: vi.fn(),
  reviseAdminForumTopic: vi.fn(),
  takeDownAdminForumTopic: vi.fn(),
  restoreAdminForumTopic: vi.fn(),
  deleteAdminForumTopic: vi.fn()
}))
vi.mock('../../../app/features/forum/api/admin', () => forumAdminApi)

const forumApi = vi.hoisted(() => ({
  fetchForumTopic: vi.fn()
}))
vi.mock('../../../app/features/forum/api/forum', () => forumApi)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const navBadges = vi.hoisted(() => ({
  refresh: vi.fn()
}))
vi.mock('../../../app/composables/admin/useAdminNavBadges', () => ({
  useAdminNavBadges: () => ({
    counts: ref({ forumTopics: 1 }),
    refresh: navBadges.refresh
  })
}))

vi.mock('../../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => ({ sessionKey: ref('admin:1') })
}))

function topicItem(overrides: Partial<AdminForumTopicItem> = {}): AdminForumTopicItem {
  return {
    id: '101',
    title: '原帖子标题',
    coverImage: '',
    boardSlug: 'plaza',
    boardName: '社区广场',
    authorId: '7',
    authorName: '作者甲',
    type: 'DISCUSSION',
    status: 'PUBLISHED',
    pinnedScope: 'NONE',
    featured: false,
    locked: false,
    viewCount: 12,
    replyCount: 3,
    createdAt: '2026-09-27T00:00:00Z',
    lastReplyAt: '2026-09-27T01:00:00Z',
    ...overrides
  }
}

function topicDetail(overrides: Partial<ForumTopicDetail> = {}): ForumTopicDetail {
  return {
    id: '101',
    boardSlug: 'plaza',
    boardName: '社区广场',
    type: 'DISCUSSION',
    solved: false,
    acceptedReplyId: null,
    status: 'PUBLISHED',
    title: '原帖子标题',
    contentHtml: '<p>帖子正文</p>',
    coverImage: '',
    viewAccess: 'PUBLIC',
    topicViewAccess: 'PUBLIC',
    accessible: true,
    author: { id: '7', displayName: '作者甲', avatarUrl: '' },
    labels: [],
    poll: null,
    pinnedScope: 'NONE',
    featured: false,
    locked: false,
    viewCount: 12,
    replyCount: 3,
    favoriteCount: 0,
    favorited: false,
    scoreTotal: 0,
    myScore: 0,
    createdAt: '2026-09-27T00:00:00Z',
    authorBanned: false,
    contentMasked: false,
    ...overrides
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => {
    resolve = r
  })
  return { promise, resolve }
}

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    NuxtLink: { template: '<a><slot /></a>' },
    Teleport: true
  }
}

describe('AdminForumTopics', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    setMockRoute({ path: '/admin/forum', query: {} })
    Object.values(forumAdminApi).forEach(fn => fn.mockReset())
    forumApi.fetchForumTopic.mockReset()
    Object.values(feedback).forEach(fn => fn.mockReset())
    navBadges.refresh.mockReset()
    workbenchTracker.moduleEvaluated.mockClear()
    workbenchTracker.triggerRevise = null
    forumAdminApi.fetchAdminForumBoards.mockResolvedValue([])
  })

  it('does not eagerly load the workbench chunk on list view and loads it on demand when opening a topic', async () => {
    const item = topicItem()
    forumAdminApi.fetchAdminForumTopics.mockResolvedValue({
      content: [item],
      number: 0,
      totalPages: 1,
      totalElements: 1
    })
    forumApi.fetchForumTopic.mockResolvedValue(topicDetail())

    const wrapper = mount(AdminForumTopics, {
      props: { defaultView: 'PUBLISHED' },
      global
    })
    await flushPromises()

    expect(wrapper.find('[data-testid="admin-forum-topics-table"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="forum-workbench-async-stub"]').exists()).toBe(false)
    expect(workbenchTracker.moduleEvaluated).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="admin-forum-preview"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(workbenchTracker.moduleEvaluated).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[data-testid="forum-workbench-async-stub"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('parallelizes loadTopicDetail and load inside revise() via Promise.all', async () => {
    const initialItem = topicItem()
    const revisedItem = topicItem({ title: '修订后的标题' })
    const initialDetail = topicDetail()
    const revisedDetail = topicDetail({ title: '修订后的标题' })

    const detailReload = deferred<ForumTopicDetail>()
    const listReload = deferred<{
      content: AdminForumTopicItem[]
      number: number
      totalPages: number
      totalElements: number
    }>()

    forumAdminApi.fetchAdminForumTopics
      .mockResolvedValueOnce({
        content: [initialItem],
        number: 0,
        totalPages: 1,
        totalElements: 1
      })
      .mockReturnValueOnce(listReload.promise)

    forumApi.fetchForumTopic
      .mockResolvedValueOnce(initialDetail)
      .mockReturnValueOnce(detailReload.promise)

    forumAdminApi.reviseAdminForumTopic.mockResolvedValueOnce(undefined)

    const wrapper = mount(AdminForumTopics, {
      props: { defaultView: 'PUBLISHED' },
      global
    })
    await flushPromises()

    await wrapper.get('[data-testid="admin-forum-preview"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(workbenchTracker.triggerRevise).not.toBeNull()
    const done = vi.fn()
    workbenchTracker.triggerRevise!(
      {
        title: '修订后的标题',
        content: '<p>新正文</p>',
        coverImage: '',
        viewAccess: 'PUBLIC',
        note: '修正标题'
      },
      done
    )
    await flushPromises()

    // 修订保存完成后，详情重载和列表重载应并发发起，不必等待前者完成再发起后者
    expect(done).toHaveBeenCalledTimes(1)
    expect(forumApi.fetchForumTopic).toHaveBeenCalledTimes(2)
    expect(forumAdminApi.fetchAdminForumTopics).toHaveBeenCalledTimes(2)
    expect(wrapper.get('[data-testid="forum-workbench-async-stub"]').attributes('data-busy')).toBe('true')

    detailReload.resolve(revisedDetail)
    await flushPromises()
    // 列表重载尚未完成，仍保持 busy 状态
    expect(wrapper.get('[data-testid="forum-workbench-async-stub"]').attributes('data-busy')).toBe('true')

    listReload.resolve({
      content: [revisedItem],
      number: 0,
      totalPages: 1,
      totalElements: 1
    })
    await flushPromises()

    expect(wrapper.get('[data-testid="forum-workbench-async-stub"]').attributes('data-busy')).toBe('false')
    expect(wrapper.get('[data-testid="forum-workbench-async-stub"]').attributes('data-title')).toBe('修订后的标题')
    wrapper.unmount()
  })
})
