import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent, ref } from 'vue'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import ConfirmDialog from '../../app/components/ui/ConfirmDialog.vue'
import TopicPage from '../../app/pages/community/topic/[id].vue'
import type { ForumPoll, ForumReplyPage, ForumTopicDetail } from '../../app/features/forum/api/forum'
import type { ForumModeratorScope } from '../../app/features/forum/api/moderation'

const authIsAuthenticated = ref(false)
const authCurrentUser = ref<{ id: string } | null>(null)
const authSessionKey = ref('guest:1')
let sessionCounter = 1

vi.mock('../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => ({
    isAuthenticated: authIsAuthenticated,
    currentUser: authCurrentUser,
    sessionKey: authSessionKey
  })
}))
vi.mock('../../app/composables/ui/useFeedback', () => ({
  useFeedback: () => ({ success: vi.fn(), error: vi.fn() })
}))
vi.mock('../../app/composables/user/usePublicProfile', () => ({
  usePublicProfile: () => ({ profile: ref(null), setFollowed: vi.fn() })
}))
vi.mock('../../app/composables/user/useFollow', () => ({
  useFollow: () => ({ pending: ref(false), setFollowing: vi.fn() })
}))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

// 页面 setup 里有顶层 await（无效 id 重定向），必须挂在 Suspense 下
const Host = defineComponent({
  components: { TopicPage },
  template: '<Suspense><TopicPage /></Suspense>'
})

function detail(id: string, title: string, overrides: Partial<ForumTopicDetail> = {}): ForumTopicDetail {
  return {
    id, boardSlug: 'general', boardName: '聊天灌水', type: 'DISCUSSION', solved: false,
    acceptedReplyId: null, status: 'PUBLISHED', title,
    contentHtml: '<p>帖子正文内容</p>', coverImage: '', viewAccess: 'PUBLIC', accessible: true,
    author: { id: '9', displayName: '小马', avatarUrl: '' },
    labels: [], poll: null, pinnedScope: 'NONE', featured: false, locked: false,
    viewCount: 12, replyCount: 0, favoriteCount: 1, scoreTotal: 0, myScore: 0,
    favorited: false, createdAt: '2026-08-19T10:00:00',
    authorBanned: false, contentMasked: false,
    ...overrides
  }
}

const emptyReplies: ForumReplyPage = { items: [], highlighted: [], nextCursor: null, hasMore: false }

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

interface StubFetchOptions {
  replies?: ForumReplyPage
  moderationScope?: ForumModeratorScope
  onModerateTopic?: (url: string, options?: Record<string, unknown>) => string | Promise<string>
  onVotePoll?: (optionIds: string[]) => ForumPoll | Promise<ForumPoll>
  onDeleteTopic?: () => void | Promise<void>
}

/** 按 URL 分发的 $fetch 桩：版块/楼层/相关帖子固定成功，详情由用例控制。 */
function stubFetch(topicDetail: () => Promise<ForumTopicDetail>, options: StubFetchOptions = {}) {
  const fetchSpy = vi.fn(async (url: string, init?: Record<string, unknown>) => {
    if (url === '/api/v1/forum/boards') return { data: [] }
    if (url === '/api/v1/forum/topics/42' && init?.method === 'DELETE' && options.onDeleteTopic) {
      await options.onDeleteTopic()
      return { data: true }
    }
    if (url === '/api/v1/forum/topics/42') return { data: await topicDetail() }
    if (url === '/api/v1/forum/topics/42/replies') return { data: options.replies ?? emptyReplies }
    if (url === '/api/v1/forum/topics/42/related') return { data: [] }
    if (url === '/api/v1/forum/moderation/scope') {
      return { data: options.moderationScope ?? { siteWide: false, boardSlugs: [] } }
    }
    if (url.startsWith('/api/v1/forum/moderation/topics/42/') && options.onModerateTopic) {
      return { data: await options.onModerateTopic(url, init) }
    }
    if (url === '/api/v1/forum/topics/42/poll/votes' && options.onVotePoll) {
      const body = init?.body as { optionIds?: string[] } | undefined
      return { data: await options.onVotePoll(body?.optionIds ?? []) }
    }
    throw new Error(`unexpected fetch: ${url}`)
  })
  ;(globalThis as Record<string, unknown>).$fetch = fetchSpy
  return fetchSpy
}

function setAuthState(authenticated: boolean, userId = '100') {
  sessionCounter += 1
  authIsAuthenticated.value = authenticated
  authCurrentUser.value = authenticated ? { id: userId } : null
  authSessionKey.value = authenticated ? `user:${userId}:${sessionCounter}` : `guest:${sessionCounter}`
}

function samplePoll(overrides: Partial<ForumPoll> = {}): ForumPoll {
  return {
    id: 'poll-1',
    kind: 'SINGLE',
    endAt: null,
    ended: false,
    voterCount: 3,
    options: [
      { id: 'opt-1', label: '选项 A', voteCount: 2 },
      { id: 'opt-2', label: '选项 B', voteCount: 1 }
    ],
    votedOptionIds: [],
    ...overrides
  }
}

async function mountTopicPage() {
  const wrapper = mount(Host, { global })
  await flushPromises()
  await vi.dynamicImportSettled()
  await flushPromises()
  return wrapper
}

describe('CommunityTopicPage', () => {
  beforeEach(() => {
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false)
    resetNuxtImportMocks()
    setAuthState(false)
    setMockRoute({ params: { id: '42' }, path: '/community/topic/42' })
  })
  afterEach(() => vi.restoreAllMocks())

  it('shows the detail skeleton while loading instead of the error state', async () => {
    const pending = deferred<ForumTopicDetail>()
    stubFetch(() => pending.promise)
    const wrapper = await mountTopicPage()

    expect(wrapper.find('[data-testid="forum-topic-skeleton"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="forum-topic-error"]').exists()).toBe(false)

    pending.resolve(detail('42', '骨架屏加载完成'))
    await flushPromises()
    expect(wrapper.find('[data-testid="forum-topic-skeleton"]').exists()).toBe(false)
    expect(wrapper.get('h1').text()).toContain('骨架屏加载完成')
    wrapper.unmount()
  })

  it('renders topic content and reply panel after the snapshot resolves', async () => {
    stubFetch(async () => detail('42', '讨论帖标题'))
    const wrapper = await mountTopicPage()

    expect(wrapper.get('[data-testid="forum-breadcrumb-root"]').text()).toContain('社区讨论')
    expect(wrapper.get('[data-testid="forum-breadcrumb-board"]').text()).toContain('聊天灌水')
    expect(wrapper.get('h1').text()).toContain('讨论帖标题')
    expect(wrapper.text()).toContain('帖子正文内容')
    expect(wrapper.find('[data-testid="forum-topic-cover"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="forum-comment-panel"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('shows the authored cover above the body and retries a failed image without hiding the discussion', async () => {
    stubFetch(async () => detail('42', '有封面的讨论', { coverImage: '/forum-cover.jpg' }))
    const wrapper = await mountTopicPage()
    const cover = wrapper.get('[data-testid="forum-topic-cover"]')
    expect(cover.get('img').attributes('src')).toBe('/forum-cover.jpg')
    expect(cover.get('img').attributes('alt')).toBe('《有封面的讨论》的封面')
    const contentOrder = cover.element.compareDocumentPosition(wrapper.get('[data-testid="forum-topic-body"]').element)
    expect(contentOrder & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0)
    await cover.get('img').trigger('error')
    expect(wrapper.find('[data-testid="forum-topic-cover"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="forum-topic-cover-error"]').text()).toContain('帖子封面加载失败')
    expect(wrapper.get('[data-testid="forum-topic-body"]').text()).toContain('帖子正文内容')
    await wrapper.get('[data-testid="forum-topic-cover-retry"]').trigger('click')
    expect(wrapper.get('[data-testid="forum-topic-cover"] img').attributes('src')).toBe('/forum-cover.jpg')
    expect(wrapper.find('[data-testid="forum-topic-cover-error"]').exists()).toBe(false)
  })

  it('keeps a public cover visible when the body requires sign-in', async () => {
    stubFetch(async () => detail('42', '需要登录的正文', { coverImage: '/forum-cover.jpg', accessible: false, viewAccess: 'SIGNIN', contentHtml: '' }))
    const wrapper = await mountTopicPage()
    expect(wrapper.find('[data-testid="forum-topic-cover"] img').exists()).toBe(true)
    expect(wrapper.find('[data-testid="forum-topic-gate"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="forum-topic-body"]').exists()).toBe(false)
  })

  it('rejects an unsafe cover address without creating a placeholder', async () => {
    stubFetch(async () => detail('42', '讨论', { coverImage: 'javascript:alert(1)' }))
    const wrapper = await mountTopicPage()
    expect(wrapper.find('[data-testid="forum-topic-cover"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="forum-topic-cover-error"]').exists()).toBe(false)
  })

  it('shows the error state with a working retry when loading fails', async () => {
    let failing = true
    stubFetch(async () => {
      if (failing) throw new Error('backend down')
      return detail('42', '重试成功的帖子')
    })
    const wrapper = await mountTopicPage()

    expect(wrapper.find('[data-testid="forum-topic-error"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="forum-topic-skeleton"]').exists()).toBe(false)

    failing = false
    await wrapper.get('[data-testid="forum-topic-retry"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="forum-topic-error"]').exists()).toBe(false)
    expect(wrapper.get('h1').text()).toContain('重试成功的帖子')
    wrapper.unmount()
  })

  // 服务端已把标题、正文清空；页面只剩屏蔽提示，评分、收藏、举报也一并收起（回复区照常）
  it('shows only the masked notice for a banned author\'s topic and drops the endorsement actions', async () => {
    stubFetch(async () => detail('42', '', { contentHtml: '', coverImage: '/masked-cover.jpg', authorBanned: true, contentMasked: true }))
    const wrapper = await mountTopicPage()

    expect(wrapper.get('h1').text()).toContain('内容已屏蔽')
    expect(wrapper.get('[data-testid="forum-topic-masked"]').text()).toContain('作者被禁止，内容自动屏蔽')
    expect(wrapper.find('[data-testid="forum-topic-banned-notice"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="forum-topic-cover"]').exists()).toBe(false)
    const actionKeys = wrapper.findAll('[data-action-key]').map(node => node.attributes('data-action-key'))
    expect(actionKeys).toEqual(['comment', 'share'])
    expect(wrapper.find('[data-testid="author-profile-card"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="forum-comment-panel"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('lets moderators read a banned author\'s topic with a note about the ban', async () => {
    stubFetch(async () => detail('42', '版主看到的原标题', { authorBanned: true, coverImage: '/forum-cover.jpg' }))
    const wrapper = await mountTopicPage()

    expect(wrapper.get('h1').text()).toContain('版主看到的原标题')
    expect(wrapper.text()).toContain('帖子正文内容')
    expect(wrapper.find('[data-testid="forum-topic-masked"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="forum-topic-cover"] img').exists()).toBe(true)
    expect(wrapper.find('[data-testid="forum-topic-banned-notice"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="author-profile-card"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('wraps the desktop right sidebar stack in a sticky rail with dynamic top offset variable', async () => {
    stubFetch(async () => detail('42', '侧栏滚动跟随测试'))
    const wrapper = await mountTopicPage()

    const rail = wrapper.get('[data-testid="forum-topic-sidebar-rail"]')
    expect(rail.classes()).toContain('xl:sticky')
    expect(rail.attributes('style')).toContain('--ef-sticky-sidebar-top:')
    wrapper.unmount()
  })

  it('does not mount ForumModeratorMenu or ForumPollPanel for guests on a plain topic', async () => {
    stubFetch(async () => detail('42', '普通访客帖子', { poll: null }))
    const wrapper = mount(Host, { global })
    await flushPromises()
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.find('[data-testid="forum-moderator-menu"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="forum-poll-panel"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('does not mount ForumModeratorMenu for authenticated non-moderators', async () => {
    setAuthState(true, '200')
    stubFetch(async () => detail('42', '普通登录用户帖子', { boardSlug: 'general' }), {
      moderationScope: { siteWide: false, boardSlugs: ['other-board'] }
    })
    const wrapper = mount(Host, { global })
    await flushPromises()
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.find('[data-testid="forum-moderator-menu"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('lazily mounts ForumModeratorMenu for moderators and executes moderation actions', async () => {
    setAuthState(true, '300')
    let topicStatus: ForumTopicDetail['status'] = 'PENDING'
    const moderateCalls: Array<{ url: string, body: unknown }> = []
    stubFetch(
      async () => detail('42', '待审帖子', { boardSlug: 'general', status: topicStatus }),
      {
        moderationScope: { siteWide: false, boardSlugs: ['general'] },
        onModerateTopic: (url, init) => {
          moderateCalls.push({ url, body: init?.body })
          topicStatus = 'PUBLISHED'
          return '已通过'
        }
      }
    )
    const wrapper = mount(Host, { global })
    await flushPromises()
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.find('[data-testid="forum-moderator-menu"]').exists()).toBe(true)
    await wrapper.get('[data-testid="moderator-approve"]').trigger('click')
    await flushPromises()

    expect(moderateCalls).toEqual([
      { url: '/api/v1/forum/moderation/topics/42/review', body: { approve: true, reason: undefined } }
    ])
    expect(wrapper.find('[data-testid="moderator-approve"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('lazily mounts ForumPollPanel only when topic.poll is present and submits votes', async () => {
    setAuthState(true, '400')
    const votedPayloads: string[][] = []
    const poll = samplePoll()
    stubFetch(async () => detail('42', '投票帖', { poll }), {
      moderationScope: { siteWide: false, boardSlugs: [] },
      onVotePoll: (optionIds) => {
        votedPayloads.push(optionIds)
        return samplePoll({
          voterCount: 4,
          votedOptionIds: optionIds,
          options: [
            { id: 'opt-1', label: '选项 A', voteCount: 3 },
            { id: 'opt-2', label: '选项 B', voteCount: 1 }
          ]
        })
      }
    })
    const wrapper = mount(Host, { global })
    await flushPromises()
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.find('[data-testid="forum-poll-panel"]').exists()).toBe(true)
    const options = wrapper.findAll('[data-testid="poll-option"]')
    expect(options).toHaveLength(2)
    await options[0]!.trigger('click')
    await wrapper.get('[data-testid="poll-submit"]').trigger('click')
    await flushPromises()

    expect(votedPayloads).toEqual([['opt-1']])
    expect(wrapper.findAll('[data-testid="poll-result-row"]')).toHaveLength(2)
    wrapper.unmount()
  })

  it('lazy-loads CommentPanel via defineAsyncComponent and resolves the discussion panel with replies', async () => {
    const source = readFileSync(
      resolve(process.cwd(), 'app/pages/community/topic/[id].vue'),
      'utf8'
    )
    expect(source).not.toMatch(/^\s*import\s+[^\n]*CommentPanel\.vue/m)
    expect(source).toContain('defineAsyncComponent(() => import(\'../../../components/content/detail/CommentPanel.vue\'))')

    stubFetch(async () => detail('42', '异步评论区帖子', { replyCount: 1 }), {
      replies: {
        items: [{
          id: 'reply-1',
          author: { id: '20', displayName: '回复者', avatarUrl: '' },
          contentHtml: '<p>第一条回复正文</p>',
          createdAt: '2026-08-19T10:05:00',
          editedAt: null,
          likeCount: 2,
          liked: false,
          floorNo: 2,
          accepted: false,
          highlighted: false,
          replyToUserId: null,
          replyToUserName: null,
          authorBanned: false,
          contentMasked: false,
          childCount: 0,
          children: []
        }],
        highlighted: [],
        nextCursor: null,
        hasMore: false
      }
    })
    const wrapper = mount(Host, { global })
    await flushPromises()
    await vi.dynamicImportSettled()
    await flushPromises()

    const commentPanel = wrapper.find('[data-testid="comment-panel"]')
    expect(commentPanel.exists()).toBe(true)
    expect(commentPanel.text()).toContain('第一条回复正文')
    wrapper.unmount()
  })

  it('gates ConfirmDialog mount until delete is triggered and preserves close transition and delete flow', async () => {
    setAuthState(true, '9')
    let deleted = false
    stubFetch(async () => detail('42', '作者自己的帖子', { author: { id: '9', displayName: '小马', avatarUrl: '' } }), {
      onDeleteTopic: () => {
        deleted = true
      }
    })
    const wrapper = mount(Host, { global })
    await flushPromises()
    await vi.dynamicImportSettled()
    await flushPromises()

    // ConfirmDialog is not mounted before any delete action is triggered
    expect(wrapper.findComponent(ConfirmDialog).exists()).toBe(false)
    expect(document.querySelector('[data-testid="forum-confirm-dialog"]')).toBeNull()

    // Clicking delete mounts and opens ConfirmDialog
    await wrapper.get('[data-testid="forum-topic-delete"]').trigger('click')
    await flushPromises()
    expect(wrapper.findComponent(ConfirmDialog).exists()).toBe(true)
    expect(wrapper.findComponent(ConfirmDialog).props('open')).toBe(true)
    expect(document.querySelector('[data-testid="forum-confirm-dialog"]')).not.toBeNull()

    // Closing keeps ConfirmDialog mounted (latched) so close transitions remain intact
    wrapper.findComponent(ConfirmDialog).vm.$emit('close')
    await flushPromises()
    expect(wrapper.findComponent(ConfirmDialog).exists()).toBe(true)
    expect(wrapper.findComponent(ConfirmDialog).props('open')).toBe(false)
    expect(deleted).toBe(false)

    // Reopening and confirming executes the delete flow
    await wrapper.get('[data-testid="forum-topic-delete"]').trigger('click')
    await flushPromises()
    const confirmButton = document.querySelector<HTMLElement>('[data-testid="forum-confirm-submit"]')
    expect(confirmButton).not.toBeNull()
    confirmButton!.click()
    await flushPromises()

    expect(deleted).toBe(true)
    expect(wrapper.findComponent(ConfirmDialog).props('open')).toBe(false)
    wrapper.unmount()
  })
})
