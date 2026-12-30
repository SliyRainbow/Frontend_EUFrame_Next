/**
 * 首次建站安装向导页（/setup）错误播报与字段级 ARIA 绑定测试。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import SetupPage from '../../app/pages/setup.vue'
import { ApiError } from '../../app/services/http'
import { apiProblem } from '../fixtures/api-problem'

const bootstrapApi = vi.hoisted(() => ({
  fetchSiteBootstrapStatus: vi.fn(),
  initializeSiteBootstrap: vi.fn()
}))
vi.mock('../../app/features/system/api/bootstrap', () => bootstrapApi)

const auth = vi.hoisted(() => ({ login: vi.fn() }))
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => auth }))

const siteSettings = vi.hoisted(() => ({
  refresh: vi.fn(async () => undefined)
}))
vi.mock('../../app/composables/system/useSiteSettings', () => ({
  useSiteSettings: () => siteSettings,
  broadcastSiteSettingsChanged: vi.fn()
}))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

describe('SetupPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    bootstrapApi.fetchSiteBootstrapStatus.mockReset().mockResolvedValue({
      initialized: false,
      siteName: 'EUFrame',
      usernameMinLength: 3,
      passwordMinLength: 8
    })
    bootstrapApi.initializeSiteBootstrap.mockReset().mockResolvedValue(undefined)
    auth.login.mockReset().mockResolvedValue(undefined)
  })

  it('announces client validation errors via role="alert" and links the invalid input', async () => {
    const wrapper = mount(SetupPage, { global })
    await flushPromises()

    const alert = wrapper.get('[data-testid="setup-error"]')
    const alertId = alert.attributes('id')
    expect(alert.attributes('role')).toBe('alert')
    expect(alert.attributes('aria-atomic')).toBe('true')
    expect(alert.text()).toBe('')

    // Empty site name -> only siteName marked invalid
    await wrapper.get('[data-testid="setup-site-name"]').setValue('   ')
    await wrapper.get('[data-testid="site-setup-form"]').trigger('submit')

    expect(alert.text()).toBeTruthy()
    expect(wrapper.get('[data-testid="setup-site-name"]').attributes('aria-invalid')).toBe('true')
    expect(wrapper.get('[data-testid="setup-site-name"]').attributes('aria-describedby')).toBe(alertId)
    expect(wrapper.get('[data-testid="setup-admin-confirm-password"]').attributes('aria-invalid')).toBeUndefined()

    // Fix site name, mismatch passwords -> only confirmPassword marked invalid
    await wrapper.get('[data-testid="setup-site-name"]').setValue('My Site')
    await wrapper.get('[data-testid="setup-admin-password"]').setValue('Password123')
    await wrapper.get('[data-testid="setup-admin-confirm-password"]').setValue('Password456')
    await wrapper.get('[data-testid="site-setup-form"]').trigger('submit')

    expect(wrapper.get('[data-testid="setup-site-name"]').attributes('aria-invalid')).toBeUndefined()
    expect(wrapper.get('[data-testid="setup-admin-confirm-password"]').attributes('aria-invalid')).toBe('true')
    expect(wrapper.get('[data-testid="setup-admin-confirm-password"]').attributes('aria-describedby')).toBe(alertId)
    expect(bootstrapApi.initializeSiteBootstrap).not.toHaveBeenCalled()
  })

  it('silences ApiError, links form inputs to setup-error alert, and clears on retry success', async () => {
    const apiErr = new ApiError(400, '管理员邮箱格式不正确', 'setup.invalid', apiProblem(400, 'setup.invalid', '管理员邮箱格式不正确'))
    bootstrapApi.initializeSiteBootstrap.mockRejectedValueOnce(apiErr).mockResolvedValueOnce(undefined)

    const wrapper = mount(SetupPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="setup-admin-email"]').setValue('admin@example.test')
    await wrapper.get('[data-testid="setup-admin-password"]').setValue('Password123')
    await wrapper.get('[data-testid="setup-admin-confirm-password"]').setValue('Password123')
    await wrapper.get('[data-testid="site-setup-form"]').trigger('submit')
    await flushPromises()

    const alert = wrapper.get('[data-testid="setup-error"]')
    const alertId = alert.attributes('id')
    expect(apiErr.silent).toBe(true)
    expect(alert.text()).toBe('管理员邮箱格式不正确')
    expect(wrapper.get('[data-testid="setup-admin-email"]').attributes('aria-invalid')).toBe('true')
    expect(wrapper.get('[data-testid="setup-admin-email"]').attributes('aria-describedby')).toBe(alertId)

    await wrapper.get('[data-testid="site-setup-form"]').trigger('submit')
    await flushPromises()

    expect(alert.text()).toBe('')
    expect(wrapper.get('[data-testid="setup-admin-email"]').attributes('aria-invalid')).toBeUndefined()
  })
})
