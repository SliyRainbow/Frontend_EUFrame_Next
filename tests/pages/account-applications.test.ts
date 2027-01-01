/**
 * 开发者与访问凭证中心页测试。
 *
 * 覆盖：OAuth 2.0 应用注册与凭据一次性回显、个人访问令牌（PAT）签发与吊销、已授权应用撤销，以及二次确认弹窗。
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { resetNuxtImportMocks } from '#imports'
import ApplicationsPage from '../../app/pages/account/applications.vue'

const developerApi = vi.hoisted(() => ({
  listApplications: vi.fn(),
  registerApplication: vi.fn(),
  updateApplication: vi.fn(),
  rotateApplicationSecret: vi.fn(),
  deleteApplication: vi.fn()
}))
vi.mock('../../app/features/user/api/developerApplications', () => developerApi)

const tokenApi = vi.hoisted(() => ({
  listPersonalTokens: vi.fn(),
  issuePersonalToken: vi.fn(),
  revokePersonalToken: vi.fn()
}))
vi.mock('../../app/features/user/api/personalTokens', () => tokenApi)

const authorizationApi = vi.hoisted(() => ({
  listAuthorizedApplications: vi.fn(),
  revokeAuthorizedApplication: vi.fn()
}))
vi.mock('../../app/features/user/api/oauthAuthorizations', () => authorizationApi)

const feedback = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }))
vi.mock('../../app/composables/ui/useFeedback', () => ({ useFeedback: () => feedback }))

const authState = { currentUser: ref<{ id: number } | null>({ id: 1 }), isAuthenticated: ref(true), sessionKey: ref('session-1') }
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => authState }))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    Teleport: true
  }
}

describe('AccountApplicationsPage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    authState.isAuthenticated.value = true
    authState.sessionKey.value = 'session-1'
    for (const spy of [
      ...Object.values(developerApi),
      ...Object.values(tokenApi),
      ...Object.values(authorizationApi),
      ...Object.values(feedback)
    ]) {
      spy.mockReset()
    }
    developerApi.listApplications.mockResolvedValue([])
    tokenApi.listPersonalTokens.mockResolvedValue([])
    authorizationApi.listAuthorizedApplications.mockResolvedValue([])
  })

  it('renders an unframed empty state inside the unified account panel when no applications exist', async () => {
    const wrapper = mount(ApplicationsPage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="account-applications-page"]').classes()).toContain('ef-account-panel')
    expect(wrapper.get('[data-testid="empty-state"]').classes()).toContain('ui-empty-state--plain')
    expect(wrapper.get('[data-testid="empty-state-message"]').text()).toBe('还没有注册应用')
  })

  it('registers a confidential OAuth application with redirect URIs, displays credentials once, and copies Client ID', async () => {
    const writeText = vi.fn(async () => undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })

    developerApi.registerApplication.mockResolvedValue({
      clientId: 'euf_client_01',
      name: '桌面同步客户端',
      confidential: true,
      clientSecret: 'efs_secret_99',
      redirectUris: ['https://reader.example.com/callback'],
      createdAt: '2026-12-01T08:00:00Z'
    })
    developerApi.listApplications
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          clientId: 'euf_client_01',
          name: '桌面同步客户端',
          confidential: true,
          redirectUris: ['https://reader.example.com/callback'],
          createdAt: '2026-12-01T08:00:00Z'
        }
      ])

    const wrapper = mount(ApplicationsPage, { global })
    await flushPromises()

    await wrapper.get('#developer-app-name').setValue('  桌面同步客户端  ')
    await wrapper.get('#developer-app-redirects').setValue('https://reader.example.com/callback\n')
    await wrapper.get('[data-testid="oauth-application-form"]').trigger('submit')
    await flushPromises()

    expect(developerApi.registerApplication).toHaveBeenCalledWith(
      {
        name: '桌面同步客户端',
        confidential: true,
        redirectUris: ['https://reader.example.com/callback']
      },
      expect.anything()
    )
    const credentialPanel = wrapper.get('[data-testid="application-credential"]')
    const codes = credentialPanel.findAll('code').map(node => node.text())
    expect(codes).toEqual(['euf_client_01', 'efs_secret_99'])

    await credentialPanel.findAll('button')[0]!.trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenCalledWith('euf_client_01')
    expect(feedback.success).toHaveBeenCalledWith('已复制到剪贴板')

    // 切换至个人令牌页签再切回应用页签：一次性 Client Secret 仍保留且不会重复拉取列表
    const callsBeforeSwitch = developerApi.listApplications.mock.calls.length
    await wrapper.get('[data-testid="developer-tab-tokens"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
    await wrapper.get('[data-testid="developer-tab-applications"]').trigger('click')
    await flushPromises()
    expect(developerApi.listApplications).toHaveBeenCalledTimes(callsBeforeSwitch)
    expect(wrapper.get('[data-testid="application-credential"]').text()).toContain('efs_secret_99')
  })

  it('switches to Personal Access Tokens tab, issues a PAT once, and revokes via ConfirmDialog', async () => {
    tokenApi.issuePersonalToken.mockResolvedValue({
      id: '101',
      name: '同步脚本',
      token: 'efp_full_secret_token_value',
      tokenPrefix: 'efp_full_sec',
      createdAt: '2026-12-01T08:00:00Z',
      expiresAt: '2027-03-01T08:00:00Z'
    })
    tokenApi.listPersonalTokens
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        {
          id: '101',
          name: '同步脚本',
          tokenPrefix: 'efp_full_sec',
          createdAt: '2026-12-01T08:00:00Z',
          expiresAt: '2027-03-01T08:00:00Z',
          lastUsedAt: null
        }
      ])
    tokenApi.revokePersonalToken.mockResolvedValue(undefined)

    const wrapper = mount(ApplicationsPage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="developer-tab-tokens"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()

    await wrapper.get('#personal-token-name').setValue('同步脚本')
    await wrapper.get('[data-testid="personal-token-form"]').trigger('submit')
    await flushPromises()

    expect(tokenApi.issuePersonalToken).toHaveBeenCalledWith({ name: '同步脚本', expiresInDays: 90 }, expect.anything())
    expect(wrapper.get('[data-testid="personal-token-secret"]').text()).toContain('efp_full_secret_token_value')

    await wrapper.get('.developer-danger-btn').trigger('click')
    expect(wrapper.get('[data-testid="confirm-dialog"]').text()).toContain('同步脚本')

    tokenApi.listPersonalTokens.mockResolvedValueOnce([])
    await wrapper.get('[data-testid="confirm-submit"]').trigger('click')
    await flushPromises()

    expect(tokenApi.revokePersonalToken).toHaveBeenCalledWith('101', expect.anything())
  })

  it('confirms application deletion through ConfirmDialog', async () => {
    developerApi.listApplications.mockResolvedValue([
      {
        clientId: 'euf_client_01',
        name: '桌面同步客户端',
        confidential: true,
        redirectUris: ['https://reader.example.com/callback'],
        createdAt: '2026-12-01T08:00:00Z'
      }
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

  it('supports arrow-key navigation, roving tabindex, and avoids dangling aria-controls on lazily mounted panels', async () => {
    const wrapper = mount(ApplicationsPage, { global, attachTo: document.body })
    await flushPromises()

    const tablist = wrapper.get('[role="tablist"]')
    const appTab = wrapper.get('[data-testid="developer-tab-applications"]')
    const tokensTab = wrapper.get('[data-testid="developer-tab-tokens"]')
    const authTab = wrapper.get('[data-testid="developer-tab-authorized"]')

    expect(appTab.attributes('tabindex')).toBe('0')
    expect(tokensTab.attributes('tabindex')).toBe('-1')
    expect(authTab.attributes('tabindex')).toBe('-1')
    expect(appTab.attributes('aria-controls')).toBe('developer-panel-applications')
    expect(tokensTab.attributes('aria-controls')).toBeUndefined()
    expect(authTab.attributes('aria-controls')).toBeUndefined()

    await tablist.trigger('keydown', { key: 'ArrowRight' })
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(tokensTab.attributes('aria-selected')).toBe('true')
    expect(tokensTab.attributes('tabindex')).toBe('0')
    expect(appTab.attributes('tabindex')).toBe('-1')
    expect(tokensTab.attributes('aria-controls')).toBe('developer-panel-tokens')
    expect(wrapper.get('#developer-panel-tokens').attributes('aria-labelledby')).toBe('developer-tab-tokens')
    expect(document.activeElement).toBe(tokensTab.element)

    wrapper.unmount()
  })

  it('lazy-loads inactive tokens and authorized panels via defineAsyncComponent and resolves both on tab switch', async () => {
    const source = readFileSync(resolve(process.cwd(), 'app/pages/account/applications.vue'), 'utf8')
    expect(source).not.toMatch(/^\s*import\s+[^\n]*DeveloperPersonalTokensPanel\.vue/m)
    expect(source).not.toMatch(/^\s*import\s+[^\n]*DeveloperAuthorizedAppsPanel\.vue/m)
    expect(source).toContain('import DeveloperOAuthAppsPanel from \'../../components/account/developer/DeveloperOAuthAppsPanel.vue\'')
    expect(source).toContain('defineAsyncComponent(() => import(\'../../components/account/developer/DeveloperPersonalTokensPanel.vue\'))')
    expect(source).toContain('defineAsyncComponent(() => import(\'../../components/account/developer/DeveloperAuthorizedAppsPanel.vue\'))')

    authorizationApi.listAuthorizedApplications.mockResolvedValue([
      {
        clientId: 'euf_ext_01',
        applicationName: '外部阅读器',
        ownerUsername: 'alice',
        ownerNickname: 'Alice',
        authorizedAt: '2026-12-01T08:00:00Z',
        lastUsedAt: null
      }
    ])

    const wrapper = mount(ApplicationsPage, { global })
    await flushPromises()

    expect(tokenApi.listPersonalTokens).not.toHaveBeenCalled()
    expect(authorizationApi.listAuthorizedApplications).not.toHaveBeenCalled()
    expect(wrapper.find('#developer-panel-tokens').exists()).toBe(false)
    expect(wrapper.find('#developer-panel-authorized').exists()).toBe(false)

    await wrapper.get('[data-testid="developer-tab-tokens"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(tokenApi.listPersonalTokens).toHaveBeenCalledTimes(1)
    expect(wrapper.get('#developer-panel-tokens').find('[data-testid="personal-token-form"]').exists()).toBe(true)

    await wrapper.get('[data-testid="developer-tab-authorized"]').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(authorizationApi.listAuthorizedApplications).toHaveBeenCalledTimes(1)
    expect(wrapper.get('#developer-panel-authorized').text()).toContain('外部阅读器')

    // 切回令牌页签：保留已挂载异步面板且不重复请求
    await wrapper.get('[data-testid="developer-tab-tokens"]').trigger('click')
    await flushPromises()
    expect(tokenApi.listPersonalTokens).toHaveBeenCalledTimes(1)
    expect(authorizationApi.listAuthorizedApplications).toHaveBeenCalledTimes(1)
  })
})
