/**
 * 登录弹窗：由全局状态驱动，标题跟着模式走；关掉就是关掉，不留下独立页面。
 */
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import AuthDialog from '../../../app/components/auth/AuthDialog.vue'
import { useAuthDialog } from '../../../app/composables/auth/useAuthDialog'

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
})
