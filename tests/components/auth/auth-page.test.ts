import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks, setMockRoute, useI18n } from '#imports'
import AuthPage from '../../../app/components/auth/AuthPage.vue'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'
import { normalizePublicSettings, useSiteSettings } from '../../../app/composables/system/useSiteSettings'

const global = {
  stubs: {
    NuxtLink: {
      props: ['to'],
      template: '<a :href="typeof to === \'string\' ? to : to.path"><slot /></a>'
    },
    UIcon: { props: ['name'], template: '<span :name="name" />' }
  }
}

describe('AuthPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    setMockRoute({ path: '/auth/login', query: {} })
    useAuthSession().logout()
  })

  // useState 的桩在用例之间共用：改过的站点设置要还原
  afterEach(() => {
    useSiteSettings().settings.value = normalizePublicSettings({})
  })

  it('renders the login page inside a normal page shell without a dialog viewport', () => {
    const wrapper = mount(AuthPage, { props: { mode: 'login' }, global })

    expect(wrapper.get('[data-testid="auth-page"]')).toBeTruthy()
    expect(wrapper.get('[data-testid="auth-page-card"]')).toBeTruthy()
    expect(wrapper.get('[data-testid="auth-page-title"]').text()).toContain('欢迎回来')
    expect(wrapper.text()).not.toContain('Account')
    expect(wrapper.get('[data-testid="auth-page-title"]').classes()).toContain('text-[var(--md-sys-color-on-surface)]')
    expect(wrapper.get('[data-testid="auth-login-form"]')).toBeTruthy()
    expect(wrapper.find('[data-testid="auth-dialog-viewport"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="auth-link-register"]').attributes('href')).toBe('/auth/register')
    expect(wrapper.get('[data-testid="auth-link-forgot-password"]').attributes('href')).toBe('/auth/forgot-password')
  })

  it('renders register and forgot-password as separate route modes', () => {
    const register = mount(AuthPage, { props: { mode: 'register' }, global })
    expect(register.get('[data-testid="auth-register-form"]')).toBeTruthy()
    expect(register.get('[data-testid="auth-link-login"]').attributes('href')).toBe('/auth/login')

    useSiteSettings().settings.value = normalizePublicSettings({ registration: { mailAvailable: true } })
    const forgot = mount(AuthPage, { props: { mode: 'forgot-password' }, global })
    expect(forgot.get('[data-testid="auth-reset-form"]')).toBeTruthy()
    expect(forgot.get('[data-testid="auth-link-login"]').attributes('href')).toBe('/auth/login')
    expect(forgot.find('[data-testid="auth-link-forgot-password"]').exists()).toBe(false)
  })

  it.each(['login', 'register', 'forgot-password'] as const)('keeps %s inputs on their unified field shell', (mode) => {
    const wrapper = mount(AuthPage, { props: { mode }, global })

    for (const input of wrapper.findAll('input')) {
      expect(input.classes()).toContain('auth-field-input')
      expect(input.element.parentElement?.classList.contains('auth-field-shell')).toBe(true)
    }
  })

  it('keeps auth copy translated when switching locale', async () => {
    const i18n = useI18n()
    const wrapper = mount(AuthPage, { props: { mode: 'login' }, global })

    await i18n.setLocale('en-US')
    expect(wrapper.get('[data-testid="auth-page-title"]').text()).toBe('Welcome back')
    expect(wrapper.get('[data-testid="auth-login-account"]').attributes('placeholder')).toBe('Enter email or username')
  })
})
