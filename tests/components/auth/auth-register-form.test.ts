/**
 * 注册表单：后台没要求验证邮箱时没有验证码这一步；要求时先发码（邮箱要先填对），凭码注册，没填码不提交。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import AuthRegisterForm from '../../../app/components/auth/AuthRegisterForm.vue'
import { normalizePublicSettings, useSiteSettings } from '../../../app/composables/system/useSiteSettings'

const api = vi.hoisted(() => ({ requestRegistrationCode: vi.fn() }))
vi.mock('../../../app/services/auth/authService', async importOriginal => ({
  ...(await importOriginal<typeof import('../../../app/services/auth/authService')>()),
  ...api
}))

const session = vi.hoisted(() => ({ register: vi.fn() }))
vi.mock('../../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => session }))

const global = { stubs: { UIcon: { props: ['name'], template: '<span :name="name" />' } } }

async function fill(wrapper: ReturnType<typeof mount>) {
  await wrapper.get('[data-testid="auth-register-username"]').setValue('pony-fan')
  await wrapper.get('[data-testid="auth-register-nickname"]').setValue('小马爱好者')
  await wrapper.get('[data-testid="auth-register-email"]').setValue('pony@example.test')
  await wrapper.get('[data-testid="auth-register-password"]').setValue('Password123')
  await wrapper.get('[data-testid="auth-register-confirm"]').setValue('Password123')
}

describe('AuthRegisterForm', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    api.requestRegistrationCode.mockReset()
    session.register.mockReset()
    session.register.mockResolvedValue(undefined)
  })

  afterEach(() => {
    useSiteSettings().settings.value = normalizePublicSettings({})
  })

  it('registers without a code when the site does not ask for one', async () => {
    const wrapper = mount(AuthRegisterForm, { global })
    expect(wrapper.find('[data-testid="auth-register-code-input"]').exists()).toBe(false)

    await fill(wrapper)
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(session.register).toHaveBeenCalledWith({ username: 'pony-fan', nickname: '小马爱好者', email: 'pony@example.test', password: 'Password123' })
  })

  it.each(['ab', 'a'.repeat(31), '中文用户名'])('rejects an invalid login username before sending a registration: %s', async (username) => {
    const wrapper = mount(AuthRegisterForm, { global })
    await fill(wrapper)
    await wrapper.get('[data-testid="auth-register-username"]').setValue(username)
    await wrapper.get('form').trigger('submit')
    expect(session.register).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('用户名需为 3–30 位')
  })

  it('allows registration without a display name', async () => {
    const wrapper = mount(AuthRegisterForm, { global })
    await fill(wrapper)
    await wrapper.get('[data-testid="auth-register-nickname"]').setValue('')
    await wrapper.get('form').trigger('submit')
    expect(session.register).toHaveBeenCalledWith({ username: 'pony-fan', email: 'pony@example.test', password: 'Password123' })
  })

  it('asks for the emailed code when the site requires email verification', async () => {
    useSiteSettings().settings.value = normalizePublicSettings({ registration: { requireEmailVerification: true, mailAvailable: true } })
    api.requestRegistrationCode.mockResolvedValue(undefined)
    const wrapper = mount(AuthRegisterForm, { global })

    // 没填邮箱不发码
    await wrapper.get('[data-testid="auth-register-code-send"]').trigger('click')
    expect(api.requestRegistrationCode).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('请输入邮箱')

    await fill(wrapper)
    await wrapper.get('form').trigger('submit')
    expect(wrapper.text()).toContain('请输入邮件里的 6 位验证码')
    expect(session.register).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="auth-register-code-send"]').trigger('click')
    await flushPromises()
    expect(api.requestRegistrationCode).toHaveBeenCalledWith('pony@example.test', expect.anything())

    await wrapper.get('[data-testid="auth-register-code-input"]').setValue('654321')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(session.register).toHaveBeenCalledWith({
      username: 'pony-fan', nickname: '小马爱好者', email: 'pony@example.test', password: 'Password123', code: '654321'
    })
  })

  it('announces validation errors with role="alert" and binds aria-invalid/aria-describedby to the exact invalid field', async () => {
    useSiteSettings().settings.value = normalizePublicSettings({ registration: { requireEmailVerification: true, mailAvailable: true } })
    const wrapper = mount(AuthRegisterForm, { global })
    const alert = wrapper.get('[role="alert"]')
    const alertId = alert.attributes('id')
    expect(alertId).toBeTruthy()
    expect(alert.attributes('aria-atomic')).toBe('true')

    // Missing email on sendCode -> email input invalid
    await wrapper.get('[data-testid="auth-register-code-send"]').trigger('click')
    expect(alert.text()).toContain('请输入邮箱')
    expect(wrapper.get('[data-testid="auth-register-email"]').attributes('aria-invalid')).toBe('true')
    expect(wrapper.get('[data-testid="auth-register-email"]').attributes('aria-describedby')).toBe(alertId)
    expect(wrapper.get('[data-testid="auth-register-username"]').attributes('aria-invalid')).toBeUndefined()

    // Missing verification code on submit -> VerificationCodeField input invalid
    await fill(wrapper)
    await wrapper.get('form').trigger('submit')
    expect(alert.text()).toContain('请输入邮件里的 6 位验证码')
    expect(wrapper.get('[data-testid="auth-register-code-input"]').attributes('aria-invalid')).toBe('true')
    expect(wrapper.get('[data-testid="auth-register-code-input"]').attributes('aria-describedby')).toBe(alertId)
    expect(wrapper.get('[data-testid="auth-register-email"]').attributes('aria-invalid')).toBeUndefined()

    // Valid submit clears alert and ARIA bindings
    await wrapper.get('[data-testid="auth-register-code-input"]').setValue('654321')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(alert.text()).toBe('')
    expect(wrapper.get('[data-testid="auth-register-code-input"]').attributes('aria-invalid')).toBeUndefined()
    expect(wrapper.get('[data-testid="auth-register-code-input"]').attributes('aria-describedby')).toBeUndefined()
  })

  it('toggles password and confirm-password visibility independently with localized aria-label and aria-pressed', async () => {
    const wrapper = mount(AuthRegisterForm, { global })
    const passwordInput = wrapper.get('[data-testid="auth-register-password"]')
    const confirmInput = wrapper.get('[data-testid="auth-register-confirm"]')
    const toggles = wrapper.findAll('button[aria-pressed]')

    expect(toggles).toHaveLength(2)
    const [passwordToggle, confirmToggle] = toggles
    expect(passwordInput.attributes('type')).toBe('password')
    expect(confirmInput.attributes('type')).toBe('password')
    expect(passwordToggle!.attributes('aria-pressed')).toBe('false')
    expect(passwordToggle!.attributes('aria-label')).toBe('显示密码')
    expect(confirmToggle!.attributes('aria-pressed')).toBe('false')
    expect(confirmToggle!.attributes('aria-label')).toBe('显示密码')

    await passwordToggle!.trigger('click')
    expect(passwordInput.attributes('type')).toBe('text')
    expect(passwordToggle!.attributes('aria-pressed')).toBe('true')
    expect(passwordToggle!.attributes('aria-label')).toBe('隐藏密码')
    expect(confirmInput.attributes('type')).toBe('password')
    expect(confirmToggle!.attributes('aria-pressed')).toBe('false')

    await confirmToggle!.trigger('click')
    expect(confirmInput.attributes('type')).toBe('text')
    expect(confirmToggle!.attributes('aria-pressed')).toBe('true')
    expect(confirmToggle!.attributes('aria-label')).toBe('隐藏密码')

    await passwordToggle!.trigger('click')
    expect(passwordInput.attributes('type')).toBe('password')
    expect(passwordToggle!.attributes('aria-pressed')).toBe('false')
    expect(passwordToggle!.attributes('aria-label')).toBe('显示密码')
    expect(confirmInput.attributes('type')).toBe('text')
    expect(confirmToggle!.attributes('aria-pressed')).toBe('true')
  })
})
