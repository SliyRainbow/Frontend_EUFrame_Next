import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import { navigateTo, resetNuxtImportMocks, setMockRoute } from '#imports'
import AuthDialog from '../../../app/components/auth/AuthDialog.vue'
import { useAuthDialog } from '../../../app/composables/auth/useAuthDialog'

const sessionState = {
  currentUser: ref<{ id: string, role: string } | null>(null),
  isAuthenticated: ref(false),
  bootRefreshPending: ref(false)
}

vi.mock('../../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => sessionState
}))

const ModalDialogStub = defineComponent({
  name: 'ModalDialog',
  props: {
    open: { type: Boolean, default: false }
  },
  emits: ['close'],
  setup(props, { emit, slots }) {
    return () => props.open
      ? h('div', { 'data-testid': 'auth-dialog' }, [
          h('button', { 'data-testid': 'stub-close', 'onClick': () => emit('close') }),
          slots.default?.()
        ])
      : null
  }
})

const AuthPanelStub = defineComponent({
  name: 'AuthPanel',
  props: {
    mode: { type: String, required: true },
    redirect: { type: String, default: '/' }
  },
  setup(props) {
    return () => h('div', { 'data-testid': 'auth-panel-stub', 'data-mode': props.mode, 'data-redirect': props.redirect })
  }
})

describe('AuthDialog component', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    sessionState.currentUser.value = null
    sessionState.isAuthenticated.value = false
    sessionState.bootRefreshPending.value = false
    const dialog = useAuthDialog()
    dialog.closeAuthDialog()
    dialog.dismissedPath.value = ''
  })

  it('suppresses dialog presentation while silent boot refresh is pending and reveals it once refresh settles unauthenticated', async () => {
    setMockRoute({ path: '/', query: { auth: 'login', redirect: '/creator/content' } })
    sessionState.bootRefreshPending.value = true
    const dialog = useAuthDialog()
    dialog.openAuthDialog('login', { redirect: '/creator/content' })

    const wrapper = mount(AuthDialog, {
      global: {
        stubs: { ModalDialog: ModalDialogStub, AuthPanel: AuthPanelStub }
      }
    })

    expect(wrapper.find('[data-testid="auth-dialog"]').exists()).toBe(false)

    sessionState.bootRefreshPending.value = false
    await nextTick()
    expect(wrapper.find('[data-testid="auth-dialog"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="auth-panel-stub"]').attributes('data-redirect')).toBe('/creator/content')
  })

  it('keeps the dialog open when navigating to a landing URL carrying auth query and closes on regular navigation', async () => {
    setMockRoute({ path: '/video', query: {} })
    const dialog = useAuthDialog()
    dialog.openAuthDialog('login', { redirect: '/video' })

    const wrapper = mount(AuthDialog, {
      global: {
        stubs: { ModalDialog: ModalDialogStub, AuthPanel: AuthPanelStub }
      }
    })
    expect(wrapper.find('[data-testid="auth-dialog"]').exists()).toBe(true)

    setMockRoute({ path: '/', query: { auth: 'register', redirect: '/community' } })
    await nextTick()
    expect(wrapper.find('[data-testid="auth-dialog"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="auth-panel-stub"]').attributes('data-mode')).toBe('register')
    expect(wrapper.find('[data-testid="auth-panel-stub"]').attributes('data-redirect')).toBe('/community')

    setMockRoute({ path: '/docs/terms', query: {} })
    await nextTick()
    expect(wrapper.find('[data-testid="auth-dialog"]').exists()).toBe(false)
  })

  it('navigates to the validated destination once user role settles after authentication', async () => {
    setMockRoute({ path: '/', query: { auth: 'login', redirect: '/admin/users' } })
    useAuthDialog().openAuthDialog('login', { redirect: '/admin/users' })

    mount(AuthDialog, {
      global: {
        stubs: { ModalDialog: ModalDialogStub, AuthPanel: AuthPanelStub }
      }
    })

    sessionState.currentUser.value = { id: '1', role: 'ADMIN' }
    sessionState.isAuthenticated.value = true
    await nextTick()

    expect(useAuthDialog().authDialog.value.open).toBe(false)
    expect(navigateTo).toHaveBeenCalledWith('/admin/users', { replace: true })
  })
})
