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
vi.mock('../../../app/services/auth/auth-service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../app/services/auth/auth-service')>()),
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
  })
})
