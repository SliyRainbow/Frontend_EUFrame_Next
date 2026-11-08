/**
 * 登录弹窗：由全局状态驱动，标题跟着模式走；关掉就是关掉，不留下独立页面。
 */
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { navigateTo, resetNuxtImportMocks, setMockRoute } from '#imports'
import AuthDialog from '../../../app/components/auth/AuthDialog.vue'
import { useAuthDialog } from '../../../app/composables/auth/useAuthDialog'
import { useAuthSession } from '../../../app/composables/auth/useAuthSession'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    Teleport: true
  }
}

describe('AuthDialog', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    useAuthDialog().closeAuthDialog()
    useAuthSession().invalidateSession()
  })

  it('stays out of the DOM until an entry opens it', () => {
    const wrapper = mount(AuthDialog, { global })
    expect(wrapper.find('[data-testid="auth-dialog"]').exists()).toBe(false)
  })

  it('renders the split layout with the illustration on the left and the form on the right', async () => {
    const wrapper = mount(AuthDialog, { global })

    useAuthDialog().openAuthDialog('login', { redirect: '/community' })
    await nextTick()

    const dialog = wrapper.get('[data-testid="auth-dialog"]')
    expect(dialog.attributes('role')).toBe('dialog')
    // 左图：纯装饰，读屏跳过
    const art = wrapper.get('[data-testid="auth-dialog-art"]')
    expect(art.attributes('src')).toBe('/auth/panel.webp')
    expect(art.element.closest('[aria-hidden="true"]')).toBeTruthy()
    // 右栏：标题与登录表单
    expect(wrapper.get('[data-testid="auth-panel-title"]').text()).toBe('欢迎回来')
    expect(wrapper.get('[data-testid="auth-login-form"]')).toBeTruthy()
  })

  it('follows the mode and can be closed from its close button', async () => {
    const dialog = useAuthDialog()
    const wrapper = mount(AuthDialog, { global })

    dialog.openAuthDialog('register')
    await nextTick()
    expect(wrapper.get('[data-testid="auth-panel-title"]').text()).toBe('创建账号')

    await wrapper.get('.modal-dialog__close').trigger('click')
    expect(dialog.authDialog.value.open).toBe(false)
  })

  it('waits for the role projection before resuming a protected destination', async () => {
    setMockRoute({ path: '/video/678', query: {} })
    mount(AuthDialog, { global })
    const dialog = useAuthDialog()
    const session = useAuthSession()
    dialog.openAuthDialog('login', { redirect: '/admin' })
    session.currentUser.value = { id: '42', username: 'editor', nickname: 'Editor', email: '', avatarUrl: '', avatarGradient: '', role: '' }
    await nextTick()
    expect(dialog.authDialog.value.open).toBe(true)
    expect(navigateTo).not.toHaveBeenCalled()
    session.currentUser.value = { ...session.currentUser.value, role: 'EDITOR' }
    await nextTick()
    expect(dialog.authDialog.value.open).toBe(false)
    expect(navigateTo).toHaveBeenCalledWith('/admin', { replace: true })
  })

  it('clears a pending destination when the reader leaves the page', async () => {
    setMockRoute({ path: '/video/678', query: {} })
    mount(AuthDialog, { global })
    const dialog = useAuthDialog()
    dialog.openAuthDialog()
    setMockRoute({ path: '/music/1' })
    await nextTick()
    expect(dialog.authDialog.value).toEqual({ open: false, mode: 'login', redirect: '' })
  })
})
