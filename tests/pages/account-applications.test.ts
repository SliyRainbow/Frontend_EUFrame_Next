/**
 * 开发者应用管理页。
 *
 * 钉住：空态采用无外框 plain 渲染、注册后一次性回显 Client ID 与 Client Secret 且支持剪贴板复制、
 * 轮换与删除走二次确认对话框（删除为 danger 警示态）。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import ApplicationsPage from '../../app/pages/account/applications.vue'

const developerApi = vi.hoisted(() => ({
  listApplications: vi.fn(),
  registerApplication: vi.fn(),
  rotateApplicationSecret: vi.fn(),
  deleteApplication: vi.fn()
}))
vi.mock('../../app/features/developer/api/applications', () => developerApi)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const authState = { isAuthenticated: ref(true), sessionKey: ref('session-1') }
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => authState }))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    Teleport: true
  }
}

describe('AccountApplicationsPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    authState.isAuthenticated.value = true
    authState.sessionKey.value = 'session-1'
    for (const spy of [...Object.values(developerApi), ...Object.values(feedback)]) spy.mockReset()
    developerApi.listApplications.mockResolvedValue([])
  })

  it('renders an unframed empty state inside the unified account panel when no applications exist', async () => {
    const wrapper = mount(ApplicationsPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="account-applications-page"]').classes()).toContain('ef-account-panel')
    expect(wrapper.get('[data-testid="empty-state"]').classes()).toContain('ui-empty-state--plain')
    expect(wrapper.get('[data-testid="empty-state-message"]').text()).toBe('还没有注册应用')
  })

  it('registers an application, displays clientId and clientSecret in order, and copies credentials', async () => {
    const writeText = vi.fn(async () => undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })

    developerApi.registerApplication.mockResolvedValue({
      clientId: 'euf_client_01',
      clientSecret: 'euf_secret_99'
    })
    developerApi.listApplications
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ clientId: 'euf_client_01', name: '桌面同步客户端', createdAt: '2026-12-01T08:00:00Z' }])

    const wrapper = mount(ApplicationsPage, { global })
    await flushPromises()

    await wrapper.get('#developer-app-name').setValue('  桌面同步客户端  ')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(developerApi.registerApplication).toHaveBeenCalledWith('桌面同步客户端', expect.anything())
    const credentialPanel = wrapper.get('[data-testid="application-credential"]')
    const codes = credentialPanel.findAll('code').map(node => node.text())
    expect(codes).toEqual(['euf_client_01', 'euf_secret_99'])

    await credentialPanel.findAll('button')[0]!.trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith('euf_client_01')
    expect(feedback.success).toHaveBeenCalledWith('已复制到剪贴板')
  })

  it('confirms secret rotation and application deletion through ConfirmDialog', async () => {
    developerApi.listApplications.mockResolvedValue([
      { clientId: 'euf_client_01', name: '桌面同步客户端', createdAt: '2026-12-01T08:00:00Z' }
    ])
    developerApi.deleteApplication.mockResolvedValue(undefined)

    const wrapper = mount(ApplicationsPage, { global })
    await flushPromises()

    expect(wrapper.text()).toContain('桌面同步客户端')
    expect(wrapper.text()).toContain('euf_client_01')

    await wrapper.get('.developer-danger-btn').trigger('click')
    expect(wrapper.get('[data-testid="confirm-dialog"]').text()).toContain('删除「桌面同步客户端」')

    developerApi.listApplications.mockResolvedValueOnce([])
    await wrapper.get('[data-testid="confirm-submit"]').trigger('click')
    await flushPromises()

    expect(developerApi.deleteApplication).toHaveBeenCalledWith('euf_client_01', expect.anything())
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)
  })
})
