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
})
