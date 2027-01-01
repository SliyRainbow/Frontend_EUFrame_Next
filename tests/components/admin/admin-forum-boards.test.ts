import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { nextTick, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import AdminForumBoards from '../../../app/components/admin/forum/AdminForumBoards.vue'

const forumAdminApi = vi.hoisted(() => ({
  fetchAdminForumBoards: vi.fn(),
  fetchAdminForumBoardCategories: vi.fn(),
  createAdminForumBoard: vi.fn(),
  updateAdminForumBoard: vi.fn(),
  createAdminForumBoardCategory: vi.fn(),
  updateAdminForumBoardCategory: vi.fn(),
  deleteAdminForumBoardCategory: vi.fn(),
  fetchAdminForumModerators: vi.fn(),
  grantAdminForumModerator: vi.fn(),
  revokeAdminForumModerator: vi.fn()
}))
vi.mock('../../../app/features/forum/api/admin', () => forumAdminApi)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const sessionState = {
  isAdministrator: ref(true),
  isAuthenticated: ref(true),
  sessionKey: ref('admin:1')
}
vi.mock('../../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => sessionState
}))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    AdminForumModeratorsDialog: { props: ['board'], template: '<div data-testid="moderators-dialog-stub" />' },
    Teleport: true
  }
}

describe('AdminForumBoards unified 2-level collapsible tree-table', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    setMockRoute({ path: '/admin/forum/boards', query: {} })
    sessionState.isAdministrator.value = true
    sessionState.isAuthenticated.value = true
    sessionState.sessionKey.value = 'admin:1'
    Object.values(forumAdminApi).forEach(fn => fn.mockReset())
    Object.values(feedback).forEach(fn => fn.mockReset())
  })

  it('uses defineAsyncComponent for AdminIconPicker and AdminForumModeratorsDialog without static imports', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'app/components/admin/forum/AdminForumBoards.vue'),
      'utf8'
    )
    expect(source).not.toMatch(/^\s*import\s+[^\n]*AdminIconPicker\.vue/m)
    expect(source).not.toMatch(/^\s*import\s+[^\n]*AdminForumModeratorsDialog\.vue/m)
    expect(source).toContain('defineAsyncComponent(() => import(\'../AdminIconPicker.vue\'))')
    expect(source).toContain('defineAsyncComponent(() => import(\'./AdminForumModeratorsDialog.vue\'))')
  })

  it('groups boards under collapsible categories with uncategorized fallback, visual icon picker, and inline board creation', async () => {
    forumAdminApi.fetchAdminForumBoardCategories.mockResolvedValue([
      { id: '10', slug: 'plaza', name: '社区广场', sort: 10, boardCount: 1 }
    ])
    forumAdminApi.fetchAdminForumBoards.mockResolvedValue([
      {
        id: '101',
        slug: 'tea-house',
        name: '小马茶话会',
        description: '日常闲聊交流',
        icon: 'i-lucide-coffee',
        sort: 10,
        status: 'ACTIVE',
        categoryId: '10',
        categoryName: '社区广场',
        viewAccess: 'PUBLIC',
        postAccess: 'SIGNIN',
        topicCount: 12,
        replyCount: 48,
        followCount: 5
      },
      {
        id: '102',
        slug: 'archive',
        name: '历史归档',
        description: '',
        icon: '',
        sort: 20,
        status: 'HIDDEN',
        categoryId: null,
        categoryName: null,
        viewAccess: 'SIGNIN',
        postAccess: 'MODERATOR',
        topicCount: 3,
        replyCount: 0,
        followCount: 1
      }
    ])
    forumAdminApi.createAdminForumBoard.mockResolvedValueOnce('103')

    const wrapper = mount(AdminForumBoards, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="admin-forum-category-row-10"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-forum-board-row-101"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-forum-category-row-uncategorized"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-forum-board-row-102"]').exists()).toBe(true)

    // 折叠指定分类只隐藏该分类下的版块，不影响未分类版块
    await wrapper.get('[data-testid="admin-forum-toggle-category-10"]').trigger('click')
    expect(wrapper.find('[data-testid="admin-forum-board-row-101"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="admin-forum-board-row-102"]').exists()).toBe(true)
    await wrapper.get('[data-testid="admin-forum-toggle-category-10"]').trigger('click')
    expect(wrapper.find('[data-testid="admin-forum-board-row-101"]').exists()).toBe(true)

    // 从分类行内点击「添加版块」，自动预填所属分类并可通过异步加载的图标选择器配置图标
    await wrapper.get('[data-testid="admin-forum-add-under-category-10"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    await wrapper.get('[data-testid="admin-forum-board-slug"]').setValue('news')
    await wrapper.get('[data-testid="admin-forum-board-name"]').setValue('站务速报')
    await wrapper.get('[data-testid="admin-forum-board-icon-trigger"]').trigger('click')
    await wrapper.get('[data-testid="admin-forum-board-icon-option-i-lucide-megaphone"]').trigger('click')
    await wrapper.get('[data-testid="admin-forum-board-save"]').trigger('click')
    await flushPromises()

    expect(forumAdminApi.createAdminForumBoard).toHaveBeenCalledWith(
      expect.objectContaining({
        slug: 'news',
        name: '站务速报',
        icon: 'i-lucide-megaphone',
        categoryId: '10',
        status: 'ACTIVE',
        viewAccess: 'PUBLIC',
        postAccess: 'SIGNIN'
      }),
      expect.any(Object)
    )
    expect(feedback.success).toHaveBeenCalled()
    wrapper.unmount()
  })

  it('defers mounting AdminForumModeratorsDialog until first open, loads moderators after async resolution, keeps it mounted on close, and resets on session change', async () => {
    forumAdminApi.fetchAdminForumBoardCategories.mockResolvedValue([])
    forumAdminApi.fetchAdminForumBoards.mockResolvedValue([
      {
        id: '101',
        slug: 'tea-house',
        name: '小马茶话会',
        description: '日常闲聊交流',
        icon: 'i-lucide-coffee',
        sort: 10,
        status: 'ACTIVE',
        categoryId: null,
        categoryName: null,
        viewAccess: 'PUBLIC',
        postAccess: 'SIGNIN',
        topicCount: 12,
        replyCount: 48,
        followCount: 5
      }
    ])
    forumAdminApi.fetchAdminForumModerators.mockResolvedValue([
      {
        userId: '501',
        displayName: '云宝版主',
        avatarUrl: 'https://example.com/avatar.png',
        grantedAt: '2026-01-01T00:00:00Z'
      }
    ])

    const wrapper = mount(AdminForumBoards, {
      global: {
        stubs: {
          UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
          Teleport: true
        }
      }
    })
    await vi.dynamicImportSettled()
    await flushPromises()

    // Initial render: managingModerators === null, dialog must not be mounted
    expect(wrapper.findComponent({ name: 'AdminForumModeratorsDialog' }).exists()).toBe(false)
    expect(forumAdminApi.fetchAdminForumModerators).not.toHaveBeenCalled()

    // Opening moderators resolves and mounts the async dialog and fetches moderators
    await wrapper.get('[data-testid="admin-forum-board-moderators"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.findComponent({ name: 'AdminForumModeratorsDialog' }).exists()).toBe(true)
    expect(forumAdminApi.fetchAdminForumModerators).toHaveBeenCalledWith('101', expect.any(Object))
    expect(wrapper.get('[data-testid="admin-forum-moderator-list"]').text()).toContain('云宝版主')

    // Closing clears board while keeping the dialog mounted to preserve close animations
    await wrapper.get('[data-testid="admin-forum-moderators-dialog"] .modal-dialog__actions .ui-dialog-btn--text').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-testid="admin-forum-moderators-dialog"]').exists()).toBe(false)
    expect(wrapper.findComponent({ name: 'AdminForumModeratorsDialog' }).exists()).toBe(true)

    // Session change resets the sticky latch and unmounts the dialog
    sessionState.sessionKey.value = 'admin:2'
    await nextTick()
    expect(wrapper.findComponent({ name: 'AdminForumModeratorsDialog' }).exists()).toBe(false)

    wrapper.unmount()
  })
})
