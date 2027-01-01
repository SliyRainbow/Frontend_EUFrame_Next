/**
 * 登录弹窗主体：三种模式共用一套外框，切换模式只换中间的表单，不导航、不重新打开弹窗。
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { mount, flushPromises } from '@vue/test-utils'
import { nextTick } from 'vue'
import { resetNuxtImportMocks, setMockRoute, useI18n } from '#imports'
import AuthPanel from '../../../app/components/auth/AuthPanel.vue'
import { useAuthDialog } from '../../../app/composables/auth/useAuthDialog'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'
import { normalizePublicSettings, useSiteSettings } from '../../../app/composables/system/useSiteSettings'

const global = {
  stubs: {
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    UIcon: { props: ['name'], template: '<span :name="name" />' }
  }
}

/** happy-dom 不做布局，getBoundingClientRect 全是 0；按选择器给一个确定的高度。 */
function stubLayoutHeight(heightOf: (element: HTMLElement) => number) {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const height = heightOf(this as HTMLElement)
    return { x: 0, y: 0, top: 0, left: 0, right: 0, bottom: height, width: 400, height, toJSON: () => ({}) } as DOMRect
  })
}

describe('AuthPanel', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    setMockRoute({ path: '/community', query: {} })
    useAuthSession().invalidateSession()
    useAuthDialog().openAuthDialog('login')
  })

  // useState 的桩在用例之间共用：改过的站点设置要还原
  afterEach(() => {
    vi.useRealTimers()
    useSiteSettings().settings.value = normalizePublicSettings({})
    useAuthDialog().closeAuthDialog()
    vi.restoreAllMocks()
  })

  it('renders the login form with its title and subtitle', () => {
    const wrapper = mount(AuthPanel, { props: { mode: 'login' }, global })

    expect(wrapper.get('[data-testid="auth-panel"]')).toBeTruthy()
    expect(wrapper.get('[data-testid="auth-panel-title"]').text()).toBe('欢迎回来')
    expect(wrapper.get('[data-testid="auth-panel-subtitle"]').text()).toBe('登录以体验更多精彩内容')
    expect(wrapper.get('[data-testid="auth-login-form"]')).toBeTruthy()
    expect(wrapper.get('[data-testid="auth-link-register"]')).toBeTruthy()
    expect(wrapper.get('[data-testid="auth-link-forgot-password"]')).toBeTruthy()
    expect(wrapper.get('[data-testid="auth-panel-terms"] a[href="/docs/terms"]').text()).toBe('用户协议')
    expect(wrapper.get('[data-testid="auth-panel-terms"] a[href="/docs/privacy"]').text()).toBe('隐私政策')
  })

  it('switches between login, register and reset inside the same dialog', async () => {
    const wrapper = mount(AuthPanel, { props: { mode: 'login' }, global })

    await wrapper.get('[data-testid="auth-link-register"]').trigger('click')
    expect(wrapper.emitted('modeChange')?.[0]).toEqual(['register'])

    await wrapper.get('[data-testid="auth-link-forgot-password"]').trigger('click')
    expect(wrapper.emitted('modeChange')?.[1]).toEqual(['forgot-password'])
  })

  it('crossfades modes and hands the slot height over to the incoming form', async () => {
    vi.useFakeTimers()
    stubLayoutHeight(element => element.classList.contains('auth-mode-slot') ? 300 : 420)

    const wrapper = mount(AuthPanel, { props: { mode: 'login' }, global })
    const slot = wrapper.get('.auth-mode-slot').element as HTMLElement

    await wrapper.setProps({ mode: 'register' })
    await nextTick()
    await flushPromises()

    // 切换瞬间钉住旧高度，新表单进场后改成它的自然高度——中间由 CSS 插值，卡片不会塌一下
    expect(slot.style.height).toBe('420px')
    expect(slot.classList.contains('auth-mode-slot--resizing')).toBe(true)

    await vi.advanceTimersByTimeAsync(400)
    expect(slot.style.height).toBe('')
    expect(slot.classList.contains('auth-mode-slot--resizing')).toBe(false)
  })

  it('renders register and reset modes with a way back to login', async () => {
    useSiteSettings().settings.value = normalizePublicSettings({ registration: { mailAvailable: true } })

    const register = mount(AuthPanel, { props: { mode: 'register' }, global })
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(register.get('[data-testid="auth-register-form"]')).toBeTruthy()
    await register.get('[data-testid="auth-link-login"]').trigger('click')
    expect(register.emitted('modeChange')?.[0]).toEqual(['login'])

    const forgot = mount(AuthPanel, { props: { mode: 'forgot-password' }, global })
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(forgot.get('[data-testid="auth-reset-form"]')).toBeTruthy()
    expect(forgot.find('[data-testid="auth-link-forgot-password"]').exists()).toBe(false)
  })

  it('resolves lazy-loaded register and reset forms when switching modes on a mounted panel', async () => {
    useSiteSettings().settings.value = normalizePublicSettings({ registration: { mailAvailable: true } })

    const wrapper = mount(AuthPanel, { props: { mode: 'login' }, global })
    expect(wrapper.get('[data-testid="auth-login-form"]')).toBeTruthy()

    await wrapper.setProps({ mode: 'register' })
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(wrapper.get('[data-testid="auth-register-form"]')).toBeTruthy()

    await wrapper.setProps({ mode: 'forgot-password' })
    await vi.dynamicImportSettled()
    await flushPromises()
    expect(wrapper.get('[data-testid="auth-reset-form"]')).toBeTruthy()

    await wrapper.setProps({ mode: 'login' })
    await flushPromises()
    expect(wrapper.get('[data-testid="auth-login-form"]')).toBeTruthy()
  })

  it('keeps AuthLoginForm static while lazy-loading AuthRegisterForm and AuthResetPasswordForm', () => {
    const source = readFileSync(resolve(process.cwd(), 'app/components/auth/AuthPanel.vue'), 'utf8')

    expect(source).toContain('import AuthLoginForm from \'./AuthLoginForm.vue\'')
    expect(source).not.toContain('import AuthRegisterForm from')
    expect(source).not.toContain('import AuthResetPasswordForm from')
    expect(source).toContain('defineAsyncComponent(() => import(\'./AuthRegisterForm.vue\'))')
    expect(source).toContain('defineAsyncComponent(() => import(\'./AuthResetPasswordForm.vue\'))')
  })

  it.each(['login', 'register', 'forgot-password'] as const)('keeps %s inputs on their unified field shell', async (mode) => {
    const wrapper = mount(AuthPanel, { props: { mode }, global })
    await vi.dynamicImportSettled()
    await flushPromises()

    for (const input of wrapper.findAll('input')) {
      expect(input.classes()).toContain('auth-field-input')
      expect(input.element.parentElement?.classList.contains('auth-field-shell')).toBe(true)
    }
  })

  it('keeps auth copy translated when switching locale', async () => {
    const i18n = useI18n()
    const wrapper = mount(AuthPanel, { props: { mode: 'login' }, global })

    await i18n.setLocale('en-US')
    expect(wrapper.get('[data-testid="auth-panel-subtitle"]').text()).toBe('Sign in to explore more content')
    expect(wrapper.get('[data-testid="auth-login-account"]').attributes('placeholder')).toBe('Enter email or username')
  })
})
