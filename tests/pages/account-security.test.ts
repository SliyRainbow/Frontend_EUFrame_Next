/**
 * 账号安全页测试。
 *
 * 覆盖：仅统计已启用保护项的安全评分与低风险状态、禁用绑定项（手机/QQ）的中性即将开放展示、
 * 活跃登录会话列表、单会话远程下线、下线其他全部设备二次确认及错误处理。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import SecurityPage from '../../app/pages/account/security.vue'
import type { ActiveSession } from '../../app/features/user/api/authSessions'
import type { UserProfileVO } from '../../app/features/user/api/profile'
import { ApiError } from '../../app/services/http'

function buildProfile(overrides: Partial<UserProfileVO> = {}): UserProfileVO {
  return {
    id: '42',
    username: 'security_member',
    nickname: 'Security Member',
    email: 'member@example.com',
    phone: '',
    qqBound: false,
    avatar: null,
    banner: null,
    bio: null,
    ipLocation: null,
    role: 'USER',
    createdAt: '2026-12-01T00:00:00Z',
    level: 2,
    experience: 120,
    ...overrides
  }
}

const sampleSessions: ActiveSession[] = [
  {
    id: 'sess-native-2',
    familyId: 'fam-native-2',
    clientChannel: 'NATIVE',
    issuedAt: '2026-12-27T08:30:00Z',
    expiresAt: '2027-01-26T08:30:00Z',
    current: false
  },
  {
    id: 'sess-web-1',
    familyId: 'fam-web-1',
    clientChannel: 'WEB',
    issuedAt: '2026-12-28T09:15:00Z',
    expiresAt: '2027-01-27T09:15:00Z',
    current: true
  },
  {
    id: 'sess-web-3',
    familyId: 'fam-web-3',
    clientChannel: 'WEB',
    issuedAt: '2026-12-26T06:00:00Z',
    expiresAt: '2027-01-25T06:00:00Z',
    current: false
  }
]

const profileRef = ref<UserProfileVO | null>(buildProfile())
const pendingRef = ref(false)
const refreshProfileSpy = vi.fn(async () => profileRef.value)

vi.mock('../../app/composables/user/useCurrentUserProfile', () => ({
  useCurrentUserProfile: () => ({
    profile: profileRef,
    pending: pendingRef,
    refresh: refreshProfileSpy
  })
}))

const settingsRef = ref({
  registration: {
    passwordMinLength: 8,
    mailAvailable: true
  }
})
vi.mock('../../app/composables/system/useSiteSettings', () => ({
  useSiteSettings: () => ({ settings: settingsRef })
}))

const sessionsApi = vi.hoisted(() => ({
  listActiveSessions: vi.fn(),
  revokeActiveSession: vi.fn(),
  revokeOtherActiveSessions: vi.fn()
}))
vi.mock('../../app/features/user/api/authSessions', () => sessionsApi)

const authState = {
  currentUser: ref<{ id: number } | null>({ id: 42 }),
  isAuthenticated: ref(true),
  sessionKey: ref('user-42')
}
vi.mock('../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => authState
}))

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    AccountEmailDialog: true,
    Teleport: true
  }
}

describe('AccountSecurityPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    profileRef.value = buildProfile()
    pendingRef.value = false
    authState.isAuthenticated.value = true
    authState.sessionKey.value = 'user-42'
    sessionsApi.listActiveSessions.mockReset().mockResolvedValue([...sampleSessions])
    sessionsApi.revokeActiveSession.mockReset().mockResolvedValue(undefined)
    sessionsApi.revokeOtherActiveSessions.mockReset().mockResolvedValue(undefined)
    feedback.success.mockClear()
    feedback.error.mockClear()
  })

  it('renders low-risk 100 score with primary ring, no missing hero prompt, and neutral coming-soon rows', async () => {
    const wrapper = mount(SecurityPage, { global })
    await flushPromises()

    const hero = wrapper.get('[data-testid="account-security-hero"]')
    expect(hero.text()).toContain('100')
    expect(hero.text()).toContain('低风险')
    expect(hero.text()).toContain('当前已完成全部基础安全项，账号安全状况良好。')
    expect(hero.find('button').exists()).toBe(false)

    const circles = hero.findAll('circle')
    expect(circles[1]?.attributes('stroke')).toBe('var(--md-sys-color-primary)')

    const checkItems = hero.findAll('li')
    expect(checkItems).toHaveLength(2)
    expect(checkItems.map(item => item.text())).toEqual(['密码', '邮箱'])

    const phoneRow = wrapper.get('[data-testid="account-security-phone-row"]')
    expect(phoneRow.text()).toContain('即将开放')
    expect(phoneRow.get('button').attributes('disabled')).toBeDefined()

    const qqRow = wrapper.get('[data-testid="account-security-qq-row"]')
    expect(qqRow.text()).toContain('即将开放')
    expect(qqRow.get('button').attributes('disabled')).toBeDefined()

    wrapper.unmount()
  })

  it('lists active sessions sorted with current session first and displays channel, timestamps, and badges', async () => {
    const wrapper = mount(SecurityPage, { global })
    await flushPromises()

    expect(sessionsApi.listActiveSessions).toHaveBeenCalledTimes(1)

    const items = wrapper.findAll('[data-testid="active-session-item"]')
    expect(items).toHaveLength(3)

    // Current WEB session is first with Current badge and no sign-out button
    expect(items[0]?.text()).toContain('网页端')
    expect(items[0]?.find('[data-testid="session-current-badge"]').exists()).toBe(true)
    expect(items[0]?.find('[data-testid="session-revoke-btn"]').exists()).toBe(false)
    expect(items[0]?.text()).toContain('登录时间')
    expect(items[0]?.text()).toContain('有效期至')

    // Non-current NATIVE session has sign-out button
    expect(items[1]?.text()).toContain('移动客户端')
    expect(items[1]?.find('[data-testid="session-current-badge"]').exists()).toBe(false)
    expect(items[1]?.find('[data-testid="session-revoke-btn"]').exists()).toBe(true)

    // Sign out all other devices button is visible when other sessions exist
    expect(wrapper.find('[data-testid="sessions-revoke-others"]').exists()).toBe(true)

    wrapper.unmount()
  })

  it('revokes a single non-current session and shows success feedback', async () => {
    const remaining = sampleSessions.filter(item => item.id !== 'sess-native-2')
    sessionsApi.listActiveSessions
      .mockResolvedValueOnce([...sampleSessions])
      .mockResolvedValueOnce(remaining)

    const wrapper = mount(SecurityPage, { global })
    await flushPromises()

    const revokeButtons = wrapper.findAll('[data-testid="session-revoke-btn"]')
    expect(revokeButtons).toHaveLength(2)

    await revokeButtons[0]!.trigger('click')
    await flushPromises()

    expect(sessionsApi.revokeActiveSession).toHaveBeenCalledWith(
      'sess-native-2',
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    )
    expect(wrapper.get('[data-testid="sessions-action-success"]').text()).toContain('已将该设备下线')
    expect(feedback.success).toHaveBeenCalledWith('已将该设备下线')
    expect(wrapper.findAll('[data-testid="active-session-item"]')).toHaveLength(2)

    wrapper.unmount()
  })

  it('shows inline error feedback when revoking a single session fails', async () => {
    sessionsApi.revokeActiveSession.mockRejectedValueOnce(new ApiError(500, 'Internal error'))

    const wrapper = mount(SecurityPage, { global })
    await flushPromises()

    await wrapper.findAll('[data-testid="session-revoke-btn"]')[0]!.trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-testid="sessions-action-error"]').text()).toContain('下线该设备失败，请稍后重试')
    expect(feedback.success).not.toHaveBeenCalled()

    wrapper.unmount()
  })

  it('confirms and revokes all other devices while keeping the current session', async () => {
    const onlyCurrent = sampleSessions.filter(item => item.current)
    sessionsApi.listActiveSessions
      .mockResolvedValueOnce([...sampleSessions])
      .mockResolvedValueOnce(onlyCurrent)

    const wrapper = mount(SecurityPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="sessions-revoke-others"]').trigger('click')
    await flushPromises()

    const dialog = wrapper.get('[data-testid="sessions-revoke-others-dialog"]')
    expect(dialog.text()).toContain('2')

    await wrapper.get('[data-testid="sessions-revoke-others-confirm"]').trigger('click')
    await flushPromises()

    expect(sessionsApi.revokeOtherActiveSessions).toHaveBeenCalledWith(
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    )
    expect(wrapper.get('[data-testid="sessions-action-success"]').text()).toContain('已下线其他全部设备')
    expect(feedback.success).toHaveBeenCalledWith('已下线其他全部设备')
    expect(wrapper.findAll('[data-testid="active-session-item"]')).toHaveLength(1)
    expect(wrapper.find('[data-testid="sessions-revoke-others"]').exists()).toBe(false)

    wrapper.unmount()
  })

  it('shows inline error feedback when signing out all other devices fails', async () => {
    sessionsApi.revokeOtherActiveSessions.mockRejectedValueOnce(new ApiError(500, 'Internal error'))

    const wrapper = mount(SecurityPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="sessions-revoke-others"]').trigger('click')
    await flushPromises()
    await wrapper.get('[data-testid="sessions-revoke-others-confirm"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-testid="sessions-action-error"]').text()).toContain('下线其他设备失败，请稍后重试')
    expect(feedback.success).not.toHaveBeenCalled()

    wrapper.unmount()
  })

  it('renders LoadErrorState when session loading fails and recovers on retry', async () => {
    sessionsApi.listActiveSessions
      .mockRejectedValueOnce(new ApiError(503, 'Service unavailable'))
      .mockResolvedValueOnce([...sampleSessions])

    const wrapper = mount(SecurityPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="load-error-state"]').text()).toContain('活跃会话加载失败，请重试')

    await wrapper.get('[data-testid="sessions-retry-btn"]').trigger('click')
    await flushPromises()

    expect(sessionsApi.listActiveSessions).toHaveBeenCalledTimes(2)
    expect(wrapper.findAll('[data-testid="active-session-item"]')).toHaveLength(3)

    wrapper.unmount()
  })
})
