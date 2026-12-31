import { apiProblem } from '../../fixtures/api-problem'
/**
 * 找回密码两步：先发验证码（回应不说邮箱有没有注册），再凭码设新密码；设好后引导去登录。
 * 邮件没配好时直接说明暂不可用；倒计时里不能再要码；新密码不合格时不发请求。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import AuthResetPasswordForm from '../../../app/components/auth/AuthResetPasswordForm.vue'
import { normalizePublicSettings, useSiteSettings } from '../../../app/composables/system/useSiteSettings'
import { ApiError } from '../../../app/services/http'

const api = vi.hoisted(() => ({ requestPasswordResetCode: vi.fn(), resetPasswordWithCode: vi.fn() }))
vi.mock('../../../app/services/auth/authService', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../app/services/auth/authService')>()),
  ...api
}))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

async function type(wrapper: ReturnType<typeof mount>, testid: string, value: string) {
  await wrapper.get(`[data-testid="${testid}"]`).setValue(value)
}

describe('AuthResetPasswordForm', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    resetNuxtImportMocks()
    for (const mock of Object.values(api)) mock.mockReset()
    useSiteSettings().settings.value = normalizePublicSettings({ registration: { mailAvailable: true } })
  })

  afterEach(() => {
    useSiteSettings().settings.value = normalizePublicSettings({})
    vi.useRealTimers()
  })

  it('says recovery is unavailable when the site has no mail set up', () => {
    useSiteSettings().settings.value = normalizePublicSettings({})
    const wrapper = mount(AuthResetPasswordForm, { global })

    expect(wrapper.find('[data-testid="auth-reset-unavailable"]').exists()).toBe(true)
    expect(wrapper.find('input').exists()).toBe(false)
  })

  it('sends a code, then resets the password with it and points to the login page', async () => {
    api.requestPasswordResetCode.mockResolvedValue(undefined)
    api.resetPasswordWithCode.mockResolvedValue(undefined)
    const wrapper = mount(AuthResetPasswordForm, { global })

    await type(wrapper, 'auth-reset-email', 'reader@example.test')
    await wrapper.get('[data-testid="auth-reset-form"]').trigger('submit')
    await flushPromises()

    expect(api.requestPasswordResetCode).toHaveBeenCalledWith('reader@example.test', expect.anything())
    expect(wrapper.get('[data-testid="auth-reset-sent"]').text()).toContain('reader@example.test')
    // 倒计时里不能马上再要一张
    expect(wrapper.get('[data-testid="auth-reset-code-send"]').attributes('disabled')).toBeDefined()

    await type(wrapper, 'auth-reset-code-input', '12a3456')
    await type(wrapper, 'auth-reset-password', 'newPassword1')
    await type(wrapper, 'auth-reset-confirm', 'newPassword1')
    await wrapper.get('[data-testid="auth-reset-confirm-form"]').trigger('submit')
    await flushPromises()

    expect(api.resetPasswordWithCode).toHaveBeenCalledWith(
      { email: 'reader@example.test', code: '123456', password: 'newPassword1' }, expect.anything())
    // The host decides whether to switch the dialog mode or navigate to the login page.
    await wrapper.get('[data-testid="auth-reset-login"]').trigger('click')
    expect(wrapper.emitted('requestLogin')).toHaveLength(1)
  })

  it('lets the code be requested again once the countdown ends', async () => {
    api.requestPasswordResetCode.mockResolvedValue(undefined)
    const wrapper = mount(AuthResetPasswordForm, { global })
    await type(wrapper, 'auth-reset-email', 'reader@example.test')
    await wrapper.get('[data-testid="auth-reset-form"]').trigger('submit')
    await flushPromises()

    await vi.advanceTimersByTimeAsync(60_000)

    expect(wrapper.get('[data-testid="auth-reset-code-send"]').attributes('disabled')).toBeUndefined()
    await wrapper.get('[data-testid="auth-reset-code-send"]').trigger('click')
    await flushPromises()
    expect(api.requestPasswordResetCode).toHaveBeenCalledTimes(2)
  })

  it('lets a mistyped address be corrected without waiting for the countdown', async () => {
    api.requestPasswordResetCode.mockResolvedValue(undefined)
    const wrapper = mount(AuthResetPasswordForm, { global })
    await type(wrapper, 'auth-reset-email', 'raeder@example.test')
    await wrapper.get('[data-testid="auth-reset-form"]').trigger('submit')
    await flushPromises()

    await wrapper.get('[data-testid="auth-reset-change-email"]').trigger('click')
    await type(wrapper, 'auth-reset-email', 'reader@example.test')

    expect(wrapper.get('[data-testid="auth-reset-send"]').attributes('disabled')).toBeUndefined()
    await wrapper.get('[data-testid="auth-reset-form"]').trigger('submit')
    await flushPromises()
    expect(api.requestPasswordResetCode).toHaveBeenLastCalledWith('reader@example.test', expect.anything())
  })

  it('checks the new password before sending anything', async () => {
    api.requestPasswordResetCode.mockResolvedValue(undefined)
    const wrapper = mount(AuthResetPasswordForm, { global })
    await type(wrapper, 'auth-reset-email', 'reader@example.test')
    await wrapper.get('[data-testid="auth-reset-form"]').trigger('submit')
    await flushPromises()

    await type(wrapper, 'auth-reset-code-input', '123456')
    await type(wrapper, 'auth-reset-password', 'newPassword1')
    await type(wrapper, 'auth-reset-confirm', 'newPassword2')
    await wrapper.get('[data-testid="auth-reset-confirm-form"]').trigger('submit')

    expect(wrapper.text()).toContain('两次输入的密码不一致')
    expect(api.resetPasswordWithCode).not.toHaveBeenCalled()
  })

  it('shows the reason in the form when the code cannot be sent', async () => {
    api.requestPasswordResetCode.mockRejectedValue(new ApiError(429, '验证码发送太频繁，请一分钟后再试', 'api.request_failed', apiProblem(429, 'api.request_failed', '验证码发送太频繁，请一分钟后再试')))
    const wrapper = mount(AuthResetPasswordForm, { global })

    await type(wrapper, 'auth-reset-email', 'reader@example.test')
    await wrapper.get('[data-testid="auth-reset-form"]').trigger('submit')
    await flushPromises()

    expect(wrapper.text()).toContain('验证码发送太频繁，请一分钟后再试')
    expect(wrapper.find('[data-testid="auth-reset-confirm-form"]').exists()).toBe(false)
    const alert = wrapper.get('[role="alert"]')
    expect(alert.text()).toBe('验证码发送太频繁，请一分钟后再试')
    expect(wrapper.get('[data-testid="auth-reset-email"]').attributes('aria-invalid')).toBe('true')
    expect(wrapper.get('[data-testid="auth-reset-email"]').attributes('aria-describedby')).toBe(alert.attributes('id'))
  })

  it('binds aria-invalid and aria-describedby across email and reset confirmation steps', async () => {
    api.requestPasswordResetCode.mockResolvedValue(undefined)
    const wrapper = mount(AuthResetPasswordForm, { global })

    // Step 1: invalid email
    await type(wrapper, 'auth-reset-email', 'not-an-email')
    await wrapper.get('[data-testid="auth-reset-form"]').trigger('submit')
    const emailAlert = wrapper.get('[role="alert"]')
    expect(emailAlert.attributes('aria-atomic')).toBe('true')
    expect(wrapper.get('[data-testid="auth-reset-email"]').attributes('aria-invalid')).toBe('true')
    expect(wrapper.get('[data-testid="auth-reset-email"]').attributes('aria-describedby')).toBe(emailAlert.attributes('id'))

    // Valid email transitions to step 2
    await type(wrapper, 'auth-reset-email', 'reader@example.test')
    await wrapper.get('[data-testid="auth-reset-form"]').trigger('submit')
    await flushPromises()

    // Step 2: invalid code -> code input invalid
    await wrapper.get('[data-testid="auth-reset-confirm-form"]').trigger('submit')
    const resetAlert = wrapper.get('[role="alert"]')
    expect(wrapper.get('[data-testid="auth-reset-code-input"]').attributes('aria-invalid')).toBe('true')
    expect(wrapper.get('[data-testid="auth-reset-code-input"]').attributes('aria-describedby')).toBe(resetAlert.attributes('id'))
    expect(wrapper.get('[data-testid="auth-reset-confirm"]').attributes('aria-invalid')).toBeUndefined()

    // Step 2: password mismatch -> confirm input invalid, code input cleared
    await type(wrapper, 'auth-reset-code-input', '123456')
    await type(wrapper, 'auth-reset-password', 'newPassword1')
    await type(wrapper, 'auth-reset-confirm', 'newPassword2')
    await wrapper.get('[data-testid="auth-reset-confirm-form"]').trigger('submit')
    expect(wrapper.get('[data-testid="auth-reset-code-input"]').attributes('aria-invalid')).toBeUndefined()
    expect(wrapper.get('[data-testid="auth-reset-confirm"]').attributes('aria-invalid')).toBe('true')
    expect(wrapper.get('[data-testid="auth-reset-confirm"]').attributes('aria-describedby')).toBe(resetAlert.attributes('id'))
  })

  it('toggles new and confirm password visibility independently and resets to masked when leaving the reset step', async () => {
    api.requestPasswordResetCode.mockResolvedValue(undefined)
    const wrapper = mount(AuthResetPasswordForm, { global })

    await type(wrapper, 'auth-reset-email', 'reader@example.test')
    await wrapper.get('[data-testid="auth-reset-form"]').trigger('submit')
    await flushPromises()

    const passwordInput = wrapper.get('[data-testid="auth-reset-password"]')
    const confirmInput = wrapper.get('[data-testid="auth-reset-confirm"]')
    const toggles = wrapper.findAll('button[aria-pressed]')
    expect(toggles).toHaveLength(2)

    const [passwordToggle, confirmToggle] = toggles
    expect(passwordInput.attributes('type')).toBe('password')
    expect(confirmInput.attributes('type')).toBe('password')
    expect(passwordToggle!.attributes('aria-label')).toBe('显示密码')
    expect(passwordToggle!.attributes('aria-pressed')).toBe('false')

    await passwordToggle!.trigger('click')
    expect(passwordInput.attributes('type')).toBe('text')
    expect(passwordToggle!.attributes('aria-label')).toBe('隐藏密码')
    expect(passwordToggle!.attributes('aria-pressed')).toBe('true')
    expect(confirmInput.attributes('type')).toBe('password')
    expect(confirmToggle!.attributes('aria-pressed')).toBe('false')

    await confirmToggle!.trigger('click')
    expect(confirmInput.attributes('type')).toBe('text')
    expect(confirmToggle!.attributes('aria-label')).toBe('隐藏密码')
    expect(confirmToggle!.attributes('aria-pressed')).toBe('true')

    // Leaving and re-entering the reset step remounts AuthFieldShell and masks both inputs again
    await wrapper.get('[data-testid="auth-reset-change-email"]').trigger('click')
    await wrapper.get('[data-testid="auth-reset-form"]').trigger('submit')
    await flushPromises()

    expect(wrapper.get('[data-testid="auth-reset-password"]').attributes('type')).toBe('password')
    expect(wrapper.get('[data-testid="auth-reset-confirm"]').attributes('type')).toBe('password')
    for (const toggle of wrapper.findAll('button[aria-pressed]')) {
      expect(toggle.attributes('aria-pressed')).toBe('false')
      expect(toggle.attributes('aria-label')).toBe('显示密码')
    }
  })
})
