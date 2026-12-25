/**
 * 后台用户管理：
 * - 系统占位账号（承接老站游客评论的「历史访客」）列表里单独标成「系统账号」，详情只读，不给账号、资金、成长表单；
 * - 审核员（EDITOR）作为运营副管理：列表隐藏人民币现金余额列；详情可对普通成员（USER / VIP）执行封禁/解封与禁言，
 *   但不可修改用户名、不可封禁商户（MERCHANT）及员工（ADMIN / EDITOR），且不展示资金与成长覆写面板。
 */
import { ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { navigateTo, resetNuxtImportMocks, setMockRoute } from '#imports'
import UsersPage from '../../app/pages/admin/users/index.vue'
import UserDetailPage from '../../app/pages/admin/users/[id].vue'
import { ACCOUNT_STATUS, type AdminUserView } from '../../app/features/user/api/admin'

const authState = {
  isAdministrator: ref(false),
  currentUser: ref<{ id: string; role: string } | null>({ id: '900', role: 'EDITOR' }),
  sessionKey: ref('editor-session')
}
vi.mock('../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => authState
}))

const api = vi.hoisted(() => ({
  fetchAdminUsers: vi.fn(),
  fetchAdminUserDetail: vi.fn(),
  updateAdminUser: vi.fn(),
  updateAdminUserWallet: vi.fn()
}))
vi.mock('../../app/features/user/api/admin', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../app/features/user/api/admin')>()),
  ...api
}))
const sanctions = vi.hoisted(() => ({ fetchUserSanctions: vi.fn(async () => []) }))
vi.mock('../../app/features/moderation/api/sanctionAdmin', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../app/features/moderation/api/sanctionAdmin')>()),
  ...sanctions
}))

const global = {
  stubs: {
    NuxtLink: { props: ['to'], template: '<a><slot /></a>' },
    UIcon: { props: ['name'], template: '<span :name="name" />' }
  }
}

function user(id: string, status: number, overrides: Partial<AdminUserView> = {}): AdminUserView {
  return {
    id, username: `user-${id}`, email: null, phone: null, nickname: `昵称${id}`, avatar: null,
    role: 'USER', status, balance: '0', points: 0, level: 1, experience: 0,
    createdAt: '2026-07-20T17:46:21Z', updatedAt: '2026-07-20T17:46:21Z', ...overrides
  }
}

describe('admin users', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    authState.isAdministrator.value = false
    authState.currentUser.value = { id: '900', role: 'EDITOR' }
    for (const mock of Object.values(api)) mock.mockReset()
  })

  it('labels system placeholder accounts apart from banned ones and hides cash balance from editors', async () => {
    api.fetchAdminUsers.mockResolvedValue({
      content: [user('1', ACCOUNT_STATUS.ACTIVE), user('2', ACCOUNT_STATUS.BANNED), user('3423', ACCOUNT_STATUS.SYSTEM)],
      totalElements: 3, totalPages: 1, number: 0, size: 20
    })
    const wrapper = mount(UsersPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="admin-user-status-1"]').text()).toBe('正常')
    expect(wrapper.get('[data-testid="admin-user-status-2"]').text()).toBe('封禁')
    expect(wrapper.get('[data-testid="admin-user-status-3423"]').text()).toBe('系统账号')

    const headers = wrapper.findAll('thead th').map(th => th.text())
    expect(headers).not.toContain('余额')
    expect(headers).toContain('积分')
  })

  it('shows a system account read-only, without any edit form', async () => {
    setMockRoute({ params: { id: '3423' }, path: '/admin/users/3423' })
    api.fetchAdminUserDetail.mockResolvedValue(user('3423', ACCOUNT_STATUS.SYSTEM, { nickname: '历史访客' }))
    const wrapper = mount(UserDetailPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="admin-user-system-notice"]').exists()).toBe(true)
    expect(wrapper.find('form').exists()).toBe(false)
    expect(wrapper.find('[data-testid="admin-user-sanctions"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="admin-user-comments"]').exists()).toBe(false)
  })

  it('keeps the edit forms for an ordinary account and allows editor unban without sending username or role', async () => {
    setMockRoute({ params: { id: '2' }, path: '/admin/users/2' })
    api.fetchAdminUserDetail.mockResolvedValue(user('2', ACCOUNT_STATUS.BANNED))
    api.updateAdminUser.mockResolvedValue(user('2', ACCOUNT_STATUS.ACTIVE))
    const wrapper = mount(UserDetailPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="admin-user-system-notice"]').exists()).toBe(false)
    // 审核员仅展示「账号信息」与「禁言处置」两个表单，不展示「资金」与「成长」覆写表单
    const forms = wrapper.findAll('form')
    expect(forms).toHaveLength(2)
    expect(wrapper.find('[data-testid="admin-user-sanctions"]').exists()).toBe(true)
    expect(sanctions.fetchUserSanctions).toHaveBeenCalledWith('2', expect.objectContaining({ limit: 20 }))

    const profileForm = forms[0]!
    const usernameField = profileForm.get('md-outlined-text-field')
    expect(usernameField.attributes('disabled')).toBeDefined()

    const statusSelect = profileForm.get('md-outlined-select')
    expect(statusSelect.attributes('disabled')).toBeUndefined()
    ;(statusSelect.element as HTMLElement & { value?: string }).value = 'ACTIVE'
    await statusSelect.trigger('change')
    await profileForm.trigger('submit')
    await flushPromises()

    expect(api.updateAdminUser).toHaveBeenCalledWith(
      '2',
      { status: 'ACTIVE', username: undefined, role: undefined },
      expect.anything()
    )

    await wrapper.get('[data-testid="admin-user-comments"]').trigger('click')
    expect(navigateTo).toHaveBeenCalledWith({ path: '/admin/comments', query: { userId: '2' } })
  })

  it('prevents editors from modifying account status on merchant or staff accounts', async () => {
    setMockRoute({ params: { id: '88' }, path: '/admin/users/88' })
    api.fetchAdminUserDetail.mockResolvedValue(user('88', ACCOUNT_STATUS.ACTIVE, { role: 'MERCHANT' }))
    const wrapper = mount(UserDetailPage, { global })
    await flushPromises()

    const statusSelect = wrapper.get('md-outlined-select')
    expect(statusSelect.attributes('disabled')).toBeDefined()
    expect(wrapper.get('form md-filled-button[type="submit"]').attributes('disabled')).toBeDefined()

    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(api.updateAdminUser).not.toHaveBeenCalled()
  })
})
