/**
 * 论坛管理（/admin/forum）、独立版主申请页（/admin/users/moderator-applications）、独立论坛版块页（/admin/forum/boards）、
 * 历史审核中心兼容重定向（/admin/moderation）与系统设置总览（/admin/system）测试：
 * - 论坛管理默认打开「待审队列」，行尾「审核 >」同页转场展开全画布审阅工作台（加载正文、投票项、属性与作者档案），审结后自动流转下一篇或返回列表，并支持 `?review=` 深链直达与已发布帖运营属性治理；
 * - 版主申请独立挂载在 `/admin/users/moderator-applications` 并正确渲染版块徽章与申请人信息；
 * - 历史 `/admin/forum?tab=boards|categories|applications` 与 `/admin/moderation` 各队列深链自动重定向至对应独立页面。
 */
import { ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import ForumPage from '../../app/pages/admin/forum/index.vue'
import ForumBoardsPage from '../../app/pages/admin/forum/boards.vue'
import ModeratorApplicationsPage from '../../app/pages/admin/forum/moderators.vue'
import SystemSettingsOverviewPage from '../../app/pages/admin/system/index.vue'

const isAdministrator = ref(true)
const sessionKey = ref('admin:1')
vi.mock('../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => ({
    isAuthenticated: ref(true),
    isAdministrator,
    isBackoffice: ref(true),
    sessionKey
  })
}))

const badgeRefresh = vi.hoisted(() => vi.fn())
vi.mock('../../app/composables/admin/useAdminNavBadges', async () => {
  const { computed } = await import('vue')
  const counts = computed(() => ({
    content: 3,
    forumTopics: 2,
    comments: 5,
    moderatorApplications: isAdministrator.value ? 1 : 0,
    merchantApplications: 0,
    products: 0,
    afterSales: 0,
    refunds: 0,
    withdrawals: 0
  }))
  return {
    useAdminNavBadges: () => ({
      counts,
      badges: computed(() => ({
        'admin-moderator-applications-pending': counts.value.moderatorApplications
      })),
      refresh: badgeRefresh
    })
  }
})

const forumAdminApi = vi.hoisted(() => ({
  fetchAdminForumTopics: vi.fn(),
  reviewAdminForumTopic: vi.fn(),
  moderateAdminForumTopic: vi.fn(),
  takeDownAdminForumTopic: vi.fn(),
  reviseAdminForumTopic: vi.fn(),
  restoreAdminForumTopic: vi.fn(),
  deleteAdminForumTopic: vi.fn(),
  fetchAdminForumBoards: vi.fn(),
  fetchAdminForumBoardCategories: vi.fn(),
  fetchAdminForumModeratorApplications: vi.fn(),
  handleAdminForumModeratorApplication: vi.fn()
}))
vi.mock('../../app/features/forum/api/admin', () => forumAdminApi)

const forumTopicApi = vi.hoisted(() => ({
  fetchForumTopic: vi.fn()
}))
vi.mock('../../app/features/forum/api/forum', () => forumTopicApi)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="typeof to === \'string\' ? to : to.path"><slot /></a>' },
    ContentRichTextEditor: {
      props: ['modelValue'],
      emits: ['update:modelValue'],
      template: '<textarea data-testid="forum-editor-content" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />'
    },
    Teleport: true
  }
}

describe('Dedicated Forum, Forum Boards, and Moderator Applications pages', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    isAdministrator.value = true
    sessionKey.value = 'admin:1'
    badgeRefresh.mockReset()
    Object.values(forumAdminApi).forEach(fn => fn.mockReset())
    Object.values(forumTopicApi).forEach(fn => fn.mockReset())
    Object.values(feedback).forEach(fn => fn.mockReset())
    forumAdminApi.fetchAdminForumTopics.mockResolvedValue({
      content: [], totalElements: 0, totalPages: 0, number: 0, size: 20
    })
    forumAdminApi.fetchAdminForumBoards.mockResolvedValue([])
    forumAdminApi.fetchAdminForumBoardCategories.mockResolvedValue([])
    forumAdminApi.fetchAdminForumModeratorApplications.mockResolvedValue([])
  })

  it('renders dedicated Moderator Applications page under /admin/forum/moderators with board badge and applicant link', async () => {
    setMockRoute({ path: '/admin/forum/moderators', query: {} })
    forumAdminApi.fetchAdminForumModeratorApplications.mockResolvedValue([
      {
        id: '1',
        userId: '45',
        displayName: '紫悦图书管理员',
        avatarUrl: '',
        boardId: '2',
        boardName: '创作交流',
        reason: '协助整理日常合志索引帖',
        status: 'PENDING',
        createdAt: '2026-12-15T07:30:00Z'
      }
    ])
    const wrapper = mount(ModeratorApplicationsPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="admin-forum-applications-table"]').text()).toContain('紫悦图书管理员')
    expect(wrapper.get('[data-testid="admin-forum-applications-table"]').text()).toContain('创作交流')
    wrapper.unmount()
  })

  it('renders dedicated Forum Boards page under /admin/forum/boards', async () => {
    setMockRoute({ path: '/admin/forum/boards', query: {} })
    const wrapper = mount(ForumBoardsPage, { global })
    await flushPromises()

    expect(forumAdminApi.fetchAdminForumBoards).toHaveBeenCalled()
    expect(wrapper.find('[data-testid="admin-forum-boards-page"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('defaults Forum page to Review Queue (PENDING), transitions into full-canvas workbench via Review >, and auto-advances or returns after approval', async () => {
    setMockRoute({ path: '/admin/forum', query: {} })
    forumAdminApi.fetchAdminForumTopics.mockResolvedValue({
      content: [{
        id: '701',
        boardSlug: 'art',
        boardName: '创作交流',
        authorId: '19',
        authorName: '云宝画师',
        type: 'DISCUSSION',
        status: 'PENDING',
        title: '冬季同人插画投票企划',
        coverImage: '',
        pinnedScope: 'NONE',
        featured: false,
        locked: false,
        viewCount: 0,
        replyCount: 0,
        createdAt: '2026-12-10T08:00:00Z',
        lastReplyAt: '2026-12-10T08:00:00Z'
      }],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 20
    })
    forumTopicApi.fetchForumTopic.mockResolvedValue({
      id: '701',
      boardSlug: 'art',
      boardName: '创作交流',
      type: 'DISCUSSION',
      solved: false,
      acceptedReplyId: null,
      status: 'PENDING',
      title: '冬季同人插画投票企划',
      contentHtml: '<p>请大家投票选出本期冬季合志的主题配色方案！</p>',
      coverImage: '',
      viewAccess: 'PUBLIC',
      accessible: true,
      author: { id: '19', displayName: '云宝画师', avatarUrl: '' },
      labels: [{ id: '3', kind: 'TAG', name: '合志' }],
      poll: {
        id: '11',
        kind: 'SINGLE',
        endAt: null,
        ended: false,
        voterCount: 0,
        options: [
          { id: '1', label: '极光紫与雪白', voteCount: 0 },
          { id: '2', label: '暖炉金与松绿', voteCount: 0 }
        ],
        votedOptionIds: []
      },
      pinnedScope: 'NONE',
      featured: false,
      locked: false,
      viewCount: 0,
      replyCount: 0,
      favoriteCount: 0,
      favorited: false,
      scoreTotal: 0,
      myScore: 0,
      createdAt: '2026-12-10T08:00:00Z',
      authorBanned: false,
      contentMasked: false
    })
    forumAdminApi.reviewAdminForumTopic.mockResolvedValue('ok')

    const wrapper = mount(ForumPage, { global })
    await flushPromises()

    expect(forumAdminApi.fetchAdminForumTopics).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'PENDING', page: 1 }),
      expect.any(Object)
    )

    await wrapper.get('[data-testid="admin-forum-preview"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(forumTopicApi.fetchForumTopic).toHaveBeenCalledWith('701', expect.any(Object))
    expect(wrapper.find('[data-testid="admin-forum-topics-table"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="forum-topic-workbench"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="forum-workbench-body"]').text()).toContain('请大家投票选出本期冬季合志的主题配色方案')
    await wrapper.get('[data-testid="forum-inspector-toggle"]').trigger('click')
    const poll = wrapper.get('[data-testid="forum-workbench-info"]').get('[data-testid="forum-workbench-poll"]')
    expect(poll.text()).toContain('极光紫与雪白')
    expect(poll.text()).toContain('2 个选项')
    expect(poll.text()).not.toContain('0 票')
    await wrapper.get('[data-testid="side-sheet-close"]').trigger('click')

    await wrapper.get('[data-testid="forum-workbench-start-editing"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    const editor = wrapper.get('[data-testid="forum-moderator-editor"]')
    expect(editor.text()).toContain('讨论帖')
    expect(editor.get('[data-testid="forum-workbench-poll"]').text()).toContain('极光紫与雪白')
    expect(wrapper.find('[data-testid="forum-workbench-approve"]').exists()).toBe(false)
    await wrapper.get('[data-testid="forum-workbench-back"]').trigger('click')
    expect(wrapper.find('[data-testid="forum-workbench-body"]').exists()).toBe(true)
    expect(forumAdminApi.reviseAdminForumTopic).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="forum-workbench-approve"]').trigger('click')
    await flushPromises()

    expect(forumAdminApi.reviewAdminForumTopic).toHaveBeenCalledWith('701', { action: 'approve' }, expect.any(Object))
    expect(badgeRefresh).toHaveBeenCalled()
    expect(wrapper.find('[data-testid="forum-topic-workbench"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="admin-forum-topics-table"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('supports ?review=<id> deep-link into the forum workbench and inline community controls for published topics', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    setMockRoute({ path: '/admin/forum', query: { review: '808' } })
    forumTopicApi.fetchForumTopic.mockResolvedValue({
      id: '808',
      boardSlug: 'news',
      boardName: '站务公告',
      type: 'DISCUSSION',
      solved: false,
      acceptedReplyId: null,
      status: 'PUBLISHED',
      title: '冬季社区创作节活动指南',
      contentHtml: '<p>活动正式开启，欢迎各位创作者投稿参与。</p>',
      coverImage: '',
      viewAccess: 'PUBLIC',
      accessible: true,
      author: { id: '1', displayName: '站务组', avatarUrl: '', level: 6 },
      labels: [{ id: '8', kind: 'TOPIC', name: '创作节' }],
      poll: null,
      pinnedScope: 'NONE',
      featured: false,
      locked: false,
      viewCount: 120,
      replyCount: 14,
      favoriteCount: 9,
      favorited: false,
      scoreTotal: 15,
      myScore: 0,
      createdAt: '2026-12-12T10:00:00Z',
      authorBanned: false,
      contentMasked: false
    })
    forumAdminApi.moderateAdminForumTopic.mockResolvedValue(undefined)

    const wrapper = mount(ForumPage, { global })
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(forumTopicApi.fetchForumTopic).toHaveBeenCalledWith('808', expect.any(Object))
    expect(wrapper.get('[data-testid="forum-workbench-title"]').text()).toBe('冬季社区创作节活动指南')
    expect(wrapper.find('[data-testid="forum-workbench-moderation"]').exists()).toBe(true)

    const toggle = wrapper.get('[data-testid="forum-inspector-toggle"]')
    expect(wrapper.find('[data-testid="forum-workbench-info"]').exists()).toBe(false)
    await toggle.trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')
    expect(wrapper.get('[data-testid="forum-workbench-info"]').text()).toContain('站务公告')
    expect(wrapper.get('[data-testid="forum-workbench-author"]').text()).toContain('站务组')
    await wrapper.get('[data-testid="side-sheet-close"]').trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('false')
    expect(wrapper.find('[data-testid="forum-workbench-info"]').exists()).toBe(false)

    await wrapper.get('[data-testid="forum-workbench-feature"]').trigger('click')
    await flushPromises()
    expect(forumAdminApi.moderateAdminForumTopic).toHaveBeenCalledWith('808', { featured: true }, expect.any(Object))
    await toggle.trigger('click')
    expect(wrapper.get('.side-sheet__header').text()).toContain('精华')
    await wrapper.get('[data-testid="side-sheet-close"]').trigger('click')
    await wrapper.get('[data-testid="forum-workbench-feature"]').trigger('click')
    await flushPromises()
    await toggle.trigger('click')
    expect(wrapper.get('.side-sheet__header').text()).not.toContain('精华')
    await wrapper.get('[data-testid="side-sheet-close"]').trigger('click')

    // Enter inline moderator editor, revise title & audit note, and save
    forumAdminApi.reviseAdminForumTopic.mockResolvedValue(undefined)
    await wrapper.get('[data-testid="forum-workbench-start-editing"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(wrapper.find('[data-testid="forum-moderator-editor"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="forum-inspector-toggle"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="forum-workbench-poll"]').exists()).toBe(false)
    const toolbar = wrapper.get('[data-testid="review-toolbar"]')
    const summary = wrapper.get('[data-testid="forum-editor-change-summary"]')
    expect(summary.text()).toContain('尚未修改内容')
    const changeIcon = () => summary.get('[role="status"] [data-icon]').attributes('data-icon')
    expect(changeIcon()).toBe('i-lucide-circle-dashed')
    expect(toolbar.get('[data-testid="forum-editor-save"]').attributes('disabled')).toBeDefined()

    const titleField = wrapper.get('[data-testid="forum-editor-title"]')
    const setTitle = async (title: string) => {
      ;(titleField.element as HTMLInputElement).value = title
      await titleField.trigger('input')
    }
    await setTitle('冬季社区创作节投稿总指南')
    expect(changeIcon()).toBe('i-lucide-circle-dot')
    expect(summary.text()).toContain('帖子标题')
    await setTitle('冬季社区创作节活动指南')
    expect(changeIcon()).toBe('i-lucide-circle-dashed')
    expect(summary.text()).toBe('尚未修改内容')
    await setTitle('冬季社区创作节投稿总指南')
    expect(toolbar.get('[data-testid="review-toolbar-fill-note"]').attributes('aria-label')).toBe('填写修订说明')
    await toolbar.get('[data-testid="forum-editor-save"]').trigger('click')
    expect(forumAdminApi.reviseAdminForumTopic).not.toHaveBeenCalled()

    const noteField = wrapper.get('[data-testid="forum-editor-note"]')
    ;(noteField.element as HTMLInputElement).value = '规范活动标题表述'
    await noteField.trigger('input')
    expect(toolbar.get('[data-testid="review-toolbar-changed-badge"]').text()).toContain('已改动 1 处')

    await wrapper.get('[data-testid="forum-editor-save"]').trigger('click')
    await flushPromises()
    expect(forumAdminApi.reviseAdminForumTopic).toHaveBeenCalledWith(
      '808',
      {
        title: '冬季社区创作节投稿总指南', note: '规范活动标题表述',
        content: '<p>活动正式开启，欢迎各位创作者投稿参与。</p>', coverImage: '',
        topic: '创作节', tags: [], viewAccess: 'PUBLIC'
      },
      expect.any(Object)
    )
    expect(wrapper.find('[data-testid="forum-moderator-editor"]').exists()).toBe(false)

    // Take down published topic with required reason notifying author
    forumAdminApi.takeDownAdminForumTopic.mockResolvedValue(undefined)
    await wrapper.get('[data-testid="forum-workbench-take-down"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="admin-forum-reason-input"]').setValue('请补充活动报名截止时间')
    await wrapper.get('[data-testid="admin-forum-reason-confirm"]').trigger('click')
    await flushPromises()
    expect(forumAdminApi.takeDownAdminForumTopic).toHaveBeenCalledWith('808', '请补充活动报名截止时间', expect.any(Object))
    expect(wrapper.find('[data-testid="forum-topic-workbench"]').exists()).toBe(false)
    wrapper.unmount()
  })
})

describe('AdminSystemSettingsOverviewPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    isAdministrator.value = true
  })

  it('organizes all 15 setting sections by category and filters down to field-level keyword matches', async () => {
    const wrapper = mount(SystemSettingsOverviewPage, { global })
    await flushPromises()

    expect(wrapper.findAll('[data-testid^="admin-system-card-"]')).toHaveLength(15)

    const searchInput = wrapper.get('[data-testid="admin-system-search"] input, [data-testid="admin-system-search"]')
    if (searchInput.element.tagName.toLowerCase() === 'input') {
      await searchInput.setValue('在线预览')
    } else {
      ;(searchInput.element as HTMLInputElement).value = '在线预览'
      await searchInput.trigger('input')
    }
    await flushPromises()

    const cards = wrapper.findAll('[data-testid^="admin-system-card-"]')
    expect(cards).toHaveLength(1)
    expect(cards[0]!.attributes('data-testid')).toBe('admin-system-card-download-policy')
    expect(cards[0]!.text()).toContain('在线预览·标准用户每分钟')
    wrapper.unmount()
  })
})
