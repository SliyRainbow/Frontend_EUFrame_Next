/**
 * 账号安全页测试。
 *
 * 覆盖：仅统计已启用保护项的安全评分与低风险状态、禁用绑定项（手机/QQ）的中性即将开放展示、
 * 活跃登录会话列表、单会话远程下线、下线其他全部设备二次确认及错误处理。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { resetNuxtImportMocks, useI18n } from '#imports'
import SecurityPage from '../../app/pages/account/security.vue'
import type { ActiveSession } from '../../app/features/user/api/authSessions'
import type { UserProfileVO } from '../../app/features/user/api/profile'
import { ApiError } from '../../app/services/http'
import { apiProblem } from '../fixtures/api-problem'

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

const profileApi = vi.hoisted(() => ({
  changeAccountPassword: vi.fn()
}))
vi.mock('../../app/features/user/api/profile', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../app/features/user/api/profile')>()),
  ...profileApi
}))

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
    profileApi.changeAccountPassword.mockReset().mockResolvedValue(undefined)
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

  it('consolidates password policy and API errors into a single FormErrorAlert with field-level ARIA bindings', async () => {
    const apiErr = new ApiError(400, '原密码不正确', 'api.request_failed', apiProblem(400, 'api.request_failed', '原密码不正确'))
    profileApi.changeAccountPassword.mockRejectedValueOnce(apiErr)

    const wrapper = mount(SecurityPage, { global })
    await flushPromises()

    await wrapper.findAll('button').find(btn => btn.text().includes('修改密码'))!.trigger('click')
    await flushPromises()

    const dialog = wrapper.get('[data-testid="password-dialog"]')
    // Only a single role="alert" inside the password form (no duplicate alerts)
    const alerts = dialog.findAll('[role="alert"]')
    expect(alerts).toHaveLength(1)
    const alert = dialog.get('[data-testid="account-password-error"]')
    const alertId = alert.attributes('id')
    expect(alert.attributes('role')).toBe('alert')
    expect(alert.attributes('aria-atomic')).toBe('true')
    expect(alert.text()).toBe('')

    // Weak new password -> #sec-new invalid
    await dialog.get('#sec-old').setValue('OldPass123')
    await dialog.get('#sec-new').setValue('short')
    expect(alert.text()).toBeTruthy()
    expect(dialog.get('#sec-new').attributes('aria-invalid')).toBe('true')
    expect(dialog.get('#sec-new').attributes('aria-describedby')).toBe(alertId)
    expect(dialog.get('#sec-confirm').attributes('aria-invalid')).toBeUndefined()

    // Valid new password + mismatched confirmation -> #sec-confirm invalid
    await dialog.get('#sec-new').setValue('NewPass123')
    await dialog.get('#sec-confirm').setValue('OtherPass123')
    expect(alert.text()).toBeTruthy()
    expect(dialog.get('#sec-new').attributes('aria-invalid')).toBeUndefined()
    expect(dialog.get('#sec-confirm').attributes('aria-invalid')).toBe('true')
    expect(dialog.get('#sec-confirm').attributes('aria-describedby')).toBe(alertId)

    // Matching valid passwords clear validation error, then API error marks all three password fields invalid
    await dialog.get('#sec-confirm').setValue('NewPass123')
    expect(alert.text()).toBe('')
    expect(dialog.get('#sec-confirm').attributes('aria-invalid')).toBeUndefined()

    await dialog.get('#account-password-form').trigger('submit')
    await flushPromises()

    expect(apiErr.silent).toBe(true)
    expect(alert.text()).toBe('原密码不正确')
    expect(dialog.get('#sec-old').attributes('aria-invalid')).toBe('true')
    expect(dialog.get('#sec-old').attributes('aria-describedby')).toBe(alertId)
    expect(dialog.get('#sec-new').attributes('aria-invalid')).toBe('true')
    expect(dialog.get('#sec-confirm').attributes('aria-invalid')).toBe('true')

    wrapper.unmount()
  })

  it('localizes the security hero prompt and checklist aria-label without hardcoded full-width punctuation in en-US', async () => {
    const CJK_OR_FULLWIDTH = /[\u4E00-\u9FFF，：]/
    const { setLocale } = useI18n()
    profileRef.value = buildProfile({ email: '' })

    setLocale('zh-CN')
    const zhWrapper = mount(SecurityPage, { global })
    await flushPromises()
    const zhHero = zhWrapper.get('[data-testid="account-security-hero"]')
    expect(zhHero.text()).toContain('为了更好的保障您账号的安全，建议继续完善：')
    expect(zhHero.get('ul').attributes('aria-label')).toBe('安全项清单')
    zhWrapper.unmount()

    setLocale('en-US')
    const enWrapper = mount(SecurityPage, { global })
    await flushPromises()
    const enHero = enWrapper.get('[data-testid="account-security-hero"]')
    expect(enHero.text()).toContain('Improve your account security. Recommended next step:')
    expect(enHero.text()).not.toMatch(CJK_OR_FULLWIDTH)
    expect(enHero.get('ul').attributes('aria-label')).toBe('Security checklist')
    enWrapper.unmount()
  })

  it('toggles old, new, and confirm password visibility independently in the password dialog and resets on close', async () => {
    const wrapper = mount(SecurityPage, { global })
    await flushPromises()

    await wrapper.findAll('button').find(btn => btn.text().includes('修改密码'))!.trigger('click')
    await flushPromises()

    const dialog = wrapper.get('[data-testid="password-dialog"]')
    const oldInput = dialog.get('#sec-old')
    const newInput = dialog.get('#sec-new')
    const confirmInput = dialog.get('#sec-confirm')
    const toggles = dialog.findAll('button[aria-pressed]')

    expect(toggles).toHaveLength(3)
    for (const input of [oldInput, newInput, confirmInput]) {
      expect(input.attributes('type')).toBe('password')
      expect(input.element.parentElement?.classList.contains('ui-dialog-field')).toBe(true)
      expect(input.element.parentElement?.classList.contains('ui-dialog-field--with-icon')).toBe(true)
      expect(input.element.parentElement?.classList.contains('ui-dialog-field--with-trailing')).toBe(true)
    }

    const [oldToggle, newToggle, confirmToggle] = toggles
    expect(oldToggle!.attributes('aria-pressed')).toBe('false')
    expect(oldToggle!.attributes('aria-label')).toBe('显示密码')

    await oldToggle!.trigger('click')
    expect(oldInput.attributes('type')).toBe('text')
    expect(oldToggle!.attributes('aria-pressed')).toBe('true')
    expect(oldToggle!.attributes('aria-label')).toBe('隐藏密码')
    expect(newInput.attributes('type')).toBe('password')
    expect(confirmInput.attributes('type')).toBe('password')

    await newToggle!.trigger('click')
    expect(newInput.attributes('type')).toBe('text')
    expect(newToggle!.attributes('aria-pressed')).toBe('true')
    expect(newToggle!.attributes('aria-label')).toBe('隐藏密码')
    expect(confirmInput.attributes('type')).toBe('password')

    await confirmToggle!.trigger('click')
    expect(confirmInput.attributes('type')).toBe('text')
    expect(confirmToggle!.attributes('aria-pressed')).toBe('true')
    expect(confirmToggle!.attributes('aria-label')).toBe('隐藏密码')

    // Closing and reopening unmounts ModalDialog body and resets all three fields to masked
    await dialog.findAll('button').find(btn => btn.text().includes('取消'))!.trigger('click')
    await flushPromises()
    await wrapper.findAll('button').find(btn => btn.text().includes('修改密码'))!.trigger('click')
    await flushPromises()

    const reopenedDialog = wrapper.get('[data-testid="password-dialog"]')
    expect(reopenedDialog.get('#sec-old').attributes('type')).toBe('password')
    expect(reopenedDialog.get('#sec-new').attributes('type')).toBe('password')
    expect(reopenedDialog.get('#sec-confirm').attributes('type')).toBe('password')
    for (const toggle of reopenedDialog.findAll('button[aria-pressed]')) {
      expect(toggle.attributes('aria-pressed')).toBe('false')
      expect(toggle.attributes('aria-label')).toBe('显示密码')
    }

    wrapper.unmount()
  })
})
