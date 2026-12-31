/**
 * 登录表单无障碍与错误播报测试：
 * 验证持久化 role="alert"、客户端校验与静默 ApiError 的 aria-invalid / aria-describedby 联动及清空。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import AuthLoginForm from '../../../app/components/auth/AuthLoginForm.vue'
import { ApiError } from '../../../app/services/http'
import { apiProblem } from '../../fixtures/api-problem'

const session = vi.hoisted(() => ({ login: vi.fn() }))
vi.mock('../../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => session }))

const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' } } }

describe('AuthLoginForm', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    session.login.mockReset()
  })

  it('mounts a persistent alert region and binds aria-invalid/aria-describedby on missing fields', async () => {
    const wrapper = mount(AuthLoginForm, { global })
    const alert = wrapper.get('[role="alert"]')
    const alertId = alert.attributes('id')
    expect(alertId).toBeTruthy()
    expect(alert.attributes('aria-atomic')).toBe('true')
    expect(alert.text()).toBe('')

    const accountInput = wrapper.get('[data-testid="auth-login-account"]')
    const passwordInput = wrapper.get('[data-testid="auth-login-password"]')
    expect(accountInput.attributes('aria-invalid')).toBeUndefined()
    expect(passwordInput.attributes('aria-invalid')).toBeUndefined()

    // Submit with account filled but password empty -> only password is invalid
    await accountInput.setValue('reader')
    await wrapper.get('form').trigger('submit')

    expect(alert.text()).toContain('请输入账号和密码')
    expect(accountInput.attributes('aria-invalid')).toBeUndefined()
    expect(passwordInput.attributes('aria-invalid')).toBe('true')
    expect(passwordInput.attributes('aria-describedby')).toBe(alertId)
    expect(session.login).not.toHaveBeenCalled()
  })

  it('marks both credential inputs invalid on silenced ApiError and clears ARIA bindings on success', async () => {
    const apiErr = new ApiError(401, '账号或密码错误', 'auth.invalid_credentials', apiProblem(401, 'auth.invalid_credentials', '账号或密码错误'))
    session.login.mockRejectedValueOnce(apiErr).mockResolvedValueOnce(undefined)

    const wrapper = mount(AuthLoginForm, { global })
    const alert = wrapper.get('[role="alert"]')
    const alertId = alert.attributes('id')
    const accountInput = wrapper.get('[data-testid="auth-login-account"]')
    const passwordInput = wrapper.get('[data-testid="auth-login-password"]')

    await accountInput.setValue('reader')
    await passwordInput.setValue('wrong-pass')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(apiErr.silent).toBe(true)
    expect(alert.text()).toBe('账号或密码错误')
    expect(accountInput.attributes('aria-invalid')).toBe('true')
    expect(accountInput.attributes('aria-describedby')).toBe(alertId)
    expect(passwordInput.attributes('aria-invalid')).toBe('true')
    expect(passwordInput.attributes('aria-describedby')).toBe(alertId)

    await passwordInput.setValue('right-pass')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(alert.text()).toBe('')
    expect(accountInput.attributes('aria-invalid')).toBeUndefined()
    expect(accountInput.attributes('aria-describedby')).toBeUndefined()
    expect(passwordInput.attributes('aria-invalid')).toBeUndefined()
    expect(passwordInput.attributes('aria-describedby')).toBeUndefined()
    expect(wrapper.emitted('success')).toHaveLength(1)
  })

  it('disables the submit button while pending and ignores duplicate submissions including Enter key', async () => {
    let resolveLogin!: () => void
    session.login.mockImplementationOnce(() => new Promise<void>((resolve) => {
      resolveLogin = resolve
    }))

    const wrapper = mount(AuthLoginForm, { global })
    const accountInput = wrapper.get('[data-testid="auth-login-account"]')
    const passwordInput = wrapper.get('[data-testid="auth-login-password"]')
    const submitButton = wrapper.get('[data-testid="auth-login-submit"]')

    await accountInput.setValue('reader')
    await passwordInput.setValue('secret-pass')
    expect(submitButton.attributes('disabled')).toBeUndefined()

    await wrapper.get('form').trigger('submit')
    expect(session.login).toHaveBeenCalledTimes(1)
    expect(submitButton.attributes('disabled')).toBeDefined()
    expect(submitButton.classes()).toContain('disabled:opacity-60')

    // Repeated submit attempts while pending (button click, Enter key, and form submit) are ignored
    await submitButton.trigger('click')
    await passwordInput.trigger('keydown', { key: 'Enter' })
    await wrapper.get('form').trigger('submit')
    expect(session.login).toHaveBeenCalledTimes(1)

    resolveLogin()
    await flushPromises()

    expect(submitButton.attributes('disabled')).toBeUndefined()
    expect(wrapper.emitted('success')).toHaveLength(1)
  })

  it('shows localized fallback inline error and resets busy state on non-ApiError transport rejection', async () => {
    session.login.mockRejectedValueOnce(new TypeError('Failed to fetch'))

    const wrapper = mount(AuthLoginForm, { global })
    const alert = wrapper.get('[role="alert"]')
    const alertId = alert.attributes('id')
    const accountInput = wrapper.get('[data-testid="auth-login-account"]')
    const passwordInput = wrapper.get('[data-testid="auth-login-password"]')
    const submitButton = wrapper.get('[data-testid="auth-login-submit"]')

    await accountInput.setValue('reader')
    await passwordInput.setValue('secret-pass')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(alert.text()).toBe('操作失败，请稍后重试')
    expect(alert.text()).not.toContain('Failed to fetch')
    expect(accountInput.attributes('aria-invalid')).toBe('true')
    expect(accountInput.attributes('aria-describedby')).toBe(alertId)
    expect(passwordInput.attributes('aria-invalid')).toBe('true')
    expect(passwordInput.attributes('aria-describedby')).toBe(alertId)
    expect(submitButton.attributes('disabled')).toBeUndefined()
    expect(wrapper.emitted('success')).toBeUndefined()
  })

  it('shows inline error message and resets busy state on plain Error rejection', async () => {
    session.login.mockRejectedValueOnce(new Error('登录状态已变化，请重试'))

    const wrapper = mount(AuthLoginForm, { global })
    const alert = wrapper.get('[role="alert"]')
    const alertId = alert.attributes('id')
    const accountInput = wrapper.get('[data-testid="auth-login-account"]')
    const passwordInput = wrapper.get('[data-testid="auth-login-password"]')
    const submitButton = wrapper.get('[data-testid="auth-login-submit"]')

    await accountInput.setValue('reader')
    await passwordInput.setValue('secret-pass')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(alert.text()).toBe('登录状态已变化，请重试')
    expect(accountInput.attributes('aria-invalid')).toBe('true')
    expect(accountInput.attributes('aria-describedby')).toBe(alertId)
    expect(passwordInput.attributes('aria-invalid')).toBe('true')
    expect(passwordInput.attributes('aria-describedby')).toBe(alertId)
    expect(submitButton.attributes('disabled')).toBeUndefined()
    expect(wrapper.emitted('success')).toBeUndefined()
  })
})
