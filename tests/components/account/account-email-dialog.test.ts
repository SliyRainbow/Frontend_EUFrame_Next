import { apiProblem } from '../../fixtures/api-problem'
/**
 * 换邮箱弹窗：码发到新邮箱；确认时带上当前密码；没填密码不提交；后端的拒绝原因就地显示。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import AccountEmailDialog from '../../../app/components/account/AccountEmailDialog.vue'
import { ApiError } from '../../../app/services/http'

const api = vi.hoisted(() => ({ requestEmailChangeCode: vi.fn(), changeAccountEmail: vi.fn() }))
vi.mock('../../../app/features/user/api/email', () => api)

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    Teleport: true
  }
}

describe('AccountEmailDialog', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    for (const mock of Object.values(api)) mock.mockReset()
  })

  it('sends the code to the new address and changes it with the current password', async () => {
    api.requestEmailChangeCode.mockResolvedValue(undefined)
    api.changeAccountEmail.mockResolvedValue('new@example.test')
    const wrapper = mount(AccountEmailDialog, { props: { open: true, currentEmail: 'old@example.test' }, global })

    expect(wrapper.text()).toContain('更换邮箱')
    await wrapper.get('[data-testid="account-email-new"]').setValue('New@example.test')
    await wrapper.get('[data-testid="account-email-code-send"]').trigger('click')
    await flushPromises()
    expect(api.requestEmailChangeCode).toHaveBeenCalledWith('New@example.test', expect.anything())

    await wrapper.get('[data-testid="account-email-code-input"]').setValue('123456')
    await wrapper.get('form').trigger('submit')
    const alert = wrapper.get('[data-testid="account-email-error"]')
    const alertId = alert.attributes('id')
    expect(alert.attributes('role')).toBe('alert')
    expect(alert.attributes('aria-atomic')).toBe('true')
    expect(alert.text()).toBe('请输入当前密码')
    expect(wrapper.get('[data-testid="account-email-password"]').attributes('aria-invalid')).toBe('true')
    expect(wrapper.get('[data-testid="account-email-password"]').attributes('aria-describedby')).toBe(alertId)
    expect(wrapper.get('[data-testid="account-email-new"]').attributes('aria-invalid')).toBeUndefined()
    expect(api.changeAccountEmail).not.toHaveBeenCalled()

    await wrapper.get('[data-testid="account-email-password"]').setValue('Password123')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(wrapper.get('[data-testid="account-email-password"]').attributes('aria-invalid')).toBeUndefined()
    expect(wrapper.get('[data-testid="account-email-password"]').attributes('aria-describedby')).toBeUndefined()
    expect(api.changeAccountEmail).toHaveBeenCalledWith(
      { email: 'New@example.test', code: '123456', password: 'Password123' }, expect.anything())
    expect(wrapper.emitted('changed')).toEqual([['new@example.test']])
  })

  it('calls it binding when the account has no email yet', () => {
    const wrapper = mount(AccountEmailDialog, { props: { open: true, currentEmail: null }, global })

    expect(wrapper.text()).toContain('绑定邮箱')
  })

  it('shows why the server refused', async () => {
    const apiErr = new ApiError(400, '当前密码不正确', 'api.request_failed', apiProblem(400, 'api.request_failed', '当前密码不正确'))
    api.changeAccountEmail.mockRejectedValue(apiErr)
    const wrapper = mount(AccountEmailDialog, { props: { open: true, currentEmail: 'old@example.test' }, global })

    await wrapper.get('[data-testid="account-email-new"]').setValue('new@example.test')
    await wrapper.get('[data-testid="account-email-code-input"]').setValue('123456')
    await wrapper.get('[data-testid="account-email-password"]').setValue('guess')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    const alert = wrapper.get('[data-testid="account-email-error"]')
    const alertId = alert.attributes('id')
    expect(apiErr.silent).toBe(true)
    expect(alert.attributes('role')).toBe('alert')
    expect(alert.text()).toBe('当前密码不正确')
    expect(wrapper.get('[data-testid="account-email-password"]').attributes('aria-invalid')).toBe('true')
    expect(wrapper.get('[data-testid="account-email-password"]').attributes('aria-describedby')).toBe(alertId)
    expect(wrapper.get('[data-testid="account-email-code-input"]').attributes('aria-invalid')).toBe('true')
    expect(wrapper.get('[data-testid="account-email-code-input"]').attributes('aria-describedby')).toBe(alertId)
    expect(wrapper.emitted('changed')).toBeUndefined()
  })

  it('toggles current-password visibility with dialog trailing modifier and resets on close', async () => {
    const wrapper = mount(AccountEmailDialog, { props: { open: true, currentEmail: 'old@example.test' }, global })
    const emailInput = wrapper.get('[data-testid="account-email-new"]')
    const passwordInput = wrapper.get('[data-testid="account-email-password"]')
    const toggle = wrapper.get('button[aria-pressed]')

    expect(emailInput.element.parentElement?.classList.contains('ui-dialog-field--with-trailing')).toBe(false)
    expect(passwordInput.element.parentElement?.classList.contains('ui-dialog-field--with-trailing')).toBe(true)
    expect(passwordInput.attributes('type')).toBe('password')
    expect(toggle.attributes('aria-pressed')).toBe('false')
    expect(toggle.attributes('aria-label')).toBe('显示密码')

    await toggle.trigger('click')
    expect(passwordInput.attributes('type')).toBe('text')
    expect(toggle.attributes('aria-pressed')).toBe('true')
    expect(toggle.attributes('aria-label')).toBe('隐藏密码')

    await wrapper.setProps({ open: false })
    await wrapper.setProps({ open: true })
    expect(wrapper.get('[data-testid="account-email-password"]').attributes('type')).toBe('password')
    expect(wrapper.get('button[aria-pressed]').attributes('aria-pressed')).toBe('false')
    expect(wrapper.get('button[aria-pressed]').attributes('aria-label')).toBe('显示密码')
  })
})
