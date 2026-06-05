import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { resetNuxtImportMocks, useI18n } from '#imports'
import AuthDialog from '../../../app/components/auth/AuthDialog.vue'
import { useAuthDialog } from '../../../app/composables/auth/useAuthDialog'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' }
  }
}

describe('AuthDialog', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    useAuthDialog().closeAuthDialog()
    useAuthSession().logout()
  })

  it('opens in login mode and switches between register and password reset flows', async () => {
    const dialog = useAuthDialog()
    const wrapper = mount(AuthDialog, { global })

    expect(wrapper.find('[data-testid="auth-dialog-panel"]').exists()).toBe(false)

    dialog.openAuthDialog('login')
    await nextTick()

    expect(wrapper.get('[data-testid="auth-dialog-title"]').text()).toContain('欢迎回来')
    expect(wrapper.find('[data-testid="auth-login-form"]').exists()).toBe(true)

    await wrapper.get('[data-testid="auth-switch-register"]').trigger('click')
    expect(dialog.authDialogMode.value).toBe('register')
    expect(wrapper.get('[data-testid="auth-dialog-title"]').text()).toContain('创建账号')
    expect(wrapper.find('[data-testid="auth-register-form"]').exists()).toBe(true)

    await wrapper.get('[data-testid="auth-switch-reset"]').trigger('click')
    expect(dialog.authDialogMode.value).toBe('forgot-password')
    expect(wrapper.get('[data-testid="auth-dialog-title"]').text()).toContain('找回密码')
    expect(wrapper.find('[data-testid="auth-reset-form"]').exists()).toBe(true)
  })

  it('uses the reference-inspired visual shell with animation hooks and social entry points', async () => {
    const dialog = useAuthDialog()
    const wrapper = mount(AuthDialog, { global })

    dialog.openAuthDialog('login')
    await nextTick()

    const backdrop = wrapper.get('[data-testid="auth-dialog-backdrop"]')
    const panel = wrapper.get('[data-testid="auth-dialog-panel"]')
    const viewport = wrapper.get('[data-testid="auth-dialog-viewport"]')

    expect(viewport.classes()).toEqual(expect.arrayContaining(['items-center', 'overflow-y-auto']))
    expect(viewport.classes()).not.toContain('items-end')
    expect(backdrop.classes()).toEqual(expect.arrayContaining(['auth-dialog-backdrop', 'backdrop-blur-md']))
    expect(panel.classes()).toEqual(expect.arrayContaining(['auth-dialog-panel', 'max-h-[calc(100dvh-2rem)]', 'max-w-[28rem]', 'overflow-y-auto', 'rounded-[16px]']))
    expect(panel.classes()).not.toContain('max-w-[32.5rem]')
    expect(panel.classes()).not.toContain('rounded-3xl')
    expect(wrapper.get('[data-testid="auth-mode-content"]').classes()).toContain('auth-mode-content')
    expect(wrapper.get('[data-testid="auth-login-account-shell"]').classes()).toEqual(expect.arrayContaining(['h-12', 'rounded-[12px]', 'bg-slate-50']))
    expect(wrapper.get('[data-testid="auth-login-submit"]').classes()).toEqual(expect.arrayContaining(['h-12', 'rounded-[14px]']))
    expect(wrapper.get('[data-testid="auth-social-qq"]').classes()).toContain('size-10')
    expect(wrapper.find('[data-testid="auth-social-qq"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="auth-social-wechat"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="auth-social-weibo"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="auth-social-github"]').exists()).toBe(true)
  })

  it('renders auth copy from i18n messages in English', async () => {
    const i18n = useI18n()
    const dialog = useAuthDialog()
    const wrapper = mount(AuthDialog, { global })

    await i18n.setLocale('en-US')
    dialog.openAuthDialog('login')
    await nextTick()

    expect(wrapper.get('[data-testid="auth-dialog-title"]').text()).toBe('Welcome back')
    expect(wrapper.get('[data-testid="auth-dialog-subtitle"]').text()).toContain('Sign in to explore')
    expect(wrapper.get('[data-testid="auth-login-account"]').attributes('placeholder')).toBe('Enter email or username')
    expect(wrapper.get('[data-testid="auth-login-submit"]').text()).toContain('Sign in')
    expect(wrapper.get('[data-testid="auth-dialog-terms"]').text()).toContain('User Agreement')
    expect(wrapper.get('[data-testid="auth-dialog-terms"]').text()).toContain('Privacy Policy')
  })

  it('logs in through the backend auth endpoint and exposes the signed-in user + token', async () => {
    const dialog = useAuthDialog()
    const session = useAuthSession()
    const wrapper = mount(AuthDialog, { global })

    // 桩掉 $fetch：模拟 /api/auth/login 返回真实后端 LoginResponse
    const fetchMock = vi.fn(async (url: string) => {
      if (url === '/api/auth/login') {
        return {
          code: 200,
          data: { token: 'jwt-token-abc', id: 7, username: 'demo', nickname: 'User_Lava', avatar: '' }
        }
      }
      throw new Error(`Unexpected fetch url: ${url}`)
    })
    ;(globalThis as Record<string, unknown>).$fetch = fetchMock

    dialog.openAuthDialog('login')
    await nextTick()
    await wrapper.get('[data-testid="auth-login-account"]').setValue('demo@euframe.local')
    await wrapper.get('[data-testid="auth-login-password"]').setValue('password123')
    await wrapper.get('[data-testid="auth-login-form"]').trigger('submit')
    await nextTick()
    await nextTick()

    expect(fetchMock).toHaveBeenCalledWith('/api/auth/login', expect.objectContaining({
      method: 'POST',
      body: { account: 'demo@euframe.local', password: 'password123' }
    }))
    expect(session.isAuthenticated.value).toBe(true)
    expect(session.currentUser.value?.nickname).toBe('User_Lava')
    expect(session.authToken.value).toBe('jwt-token-abc')
    expect(dialog.isAuthDialogOpen.value).toBe(false)
  })
})
