/**
 * 后台用户管理认识系统占位账号（承接老站游客评论的「历史访客」）：
 * 列表里单独标成「系统账号」，不混进「封禁」；详情只读，不给账号、资金、成长三个表单（后端对它的修改一律 409）。
 * 普通账号的详情里编辑也能禁言、能跳到 TA 的评论。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { navigateTo, resetNuxtImportMocks, setMockRoute } from '#imports'
import UsersPage from '../../app/pages/admin/users/index.vue'
import UserDetailPage from '../../app/pages/admin/users/[id].vue'
import { ACCOUNT_STATUS, type AdminUserView } from '../../app/features/user/api/user-admin'

const api = vi.hoisted(() => ({
  fetchAdminUsers: vi.fn(),
  fetchAdminUserDetail: vi.fn(),
  updateAdminUser: vi.fn(),
  updateAdminUserWallet: vi.fn()
}))
vi.mock('../../app/features/user/api/user-admin', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../app/features/user/api/user-admin')>()),
  ...api
}))
const sanctions = vi.hoisted(() => ({ fetchUserSanctions: vi.fn(async () => []) }))
vi.mock('../../app/features/moderation/api/sanction-admin', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../app/features/moderation/api/sanction-admin')>()),
  ...sanctions
}))

const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' } } }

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
    for (const mock of Object.values(api)) mock.mockReset()
  })

  it('labels system placeholder accounts apart from banned ones', async () => {
    api.fetchAdminUsers.mockResolvedValue({
      content: [user('1', ACCOUNT_STATUS.ACTIVE), user('2', ACCOUNT_STATUS.BANNED), user('3423', ACCOUNT_STATUS.SYSTEM)],
      totalElements: 3, totalPages: 1, number: 0, size: 20
    })
    const wrapper = mount(UsersPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="admin-user-status-1"]').text()).toBe('正常')
    expect(wrapper.get('[data-testid="admin-user-status-2"]').text()).toBe('封禁')
    expect(wrapper.get('[data-testid="admin-user-status-3423"]').text()).toBe('系统账号')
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

  it('keeps the edit forms for an ordinary account', async () => {
    setMockRoute({ params: { id: '2' }, path: '/admin/users/2' })
    api.fetchAdminUserDetail.mockResolvedValue(user('2', ACCOUNT_STATUS.BANNED))
    const wrapper = mount(UserDetailPage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="admin-user-system-notice"]').exists()).toBe(false)
    // 资金、成长两个表单只给管理员，这里的查看者只是审核员：至少有账号信息那一个
    expect(wrapper.find('form').exists()).toBe(true)
    expect(wrapper.find('[data-testid="admin-user-sanctions"]').exists()).toBe(true)
    expect(sanctions.fetchUserSanctions).toHaveBeenCalledWith('2', expect.objectContaining({ limit: 20 }))

    await wrapper.get('[data-testid="admin-user-comments"]').trigger('click')
    expect(navigateTo).toHaveBeenCalledWith({ path: '/admin/comments', query: { userId: '2' } })
  })
})
