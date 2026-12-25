/**
 * OAuth 2.0 授权码 + PKCE 授权确认页测试。
 *
 * 覆盖：未登录访客原地展示第一方登录面板、非法或未登记 redirect_uri 原地阻断不跳转、合法请求展示权限与主权边界并提交同意。
 */
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { resetNuxtImportMocks, setMockRoute } from '#imports'
import OAuthAuthorizePage from '../../app/pages/oauth/authorize.vue'

const authorizationApi = vi.hoisted(() => ({
  inspectOAuthAuthorization: vi.fn(),
  decideOAuthAuthorization: vi.fn()
}))
vi.mock('../../app/features/user/api/oauthAuthorizations', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../app/features/user/api/oauthAuthorizations')>()
  return {
    ...actual,
    ...authorizationApi
  }
})

const authState = {
  currentUser: ref<{ id: number, username: string, nickname: string } | null>(null),
  isAuthenticated: ref(false),
  bootRefreshPending: ref(false),
  sessionKey: ref('guest'),
  logout: vi.fn()
}
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => authState }))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    AuthPanel: { props: ['mode', 'redirect'], template: '<div data-testid="embedded-auth-panel" :data-redirect="redirect" />' }
  }
}

describe('OAuthAuthorizePage', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    authState.currentUser.value = null
    authState.isAuthenticated.value = false
    authState.bootRefreshPending.value = false
    authState.sessionKey.value = 'guest'
    authState.logout.mockReset()
    authorizationApi.inspectOAuthAuthorization.mockReset()
    authorizationApi.decideOAuthAuthorization.mockReset()
  })

  it('renders first-party AuthPanel in-place when visitor is not authenticated', async () => {
    setMockRoute({
      path: '/oauth/authorize',
      query: {
        response_type: 'code',
        client_id: '11111111-1111-1111-1111-111111111111',
        redirect_uri: 'https://app.example.com/cb',
        code_challenge: 'challenge_12345678901234567890123456789012345',
        code_challenge_method: 'S256'
      }
    })

    const wrapper = mount(OAuthAuthorizePage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="embedded-auth-panel"]').attributes('data-redirect'))
      .toContain('/oauth/authorize?response_type=code')
    expect(authorizationApi.inspectOAuthAuthorization).not.toHaveBeenCalled()
  })

  it('holds loading state instead of flashing AuthPanel while silent boot refresh is pending', async () => {
    authState.bootRefreshPending.value = true
    setMockRoute({
      path: '/oauth/authorize',
      query: {
        response_type: 'code',
        client_id: '11111111-1111-1111-1111-111111111111',
        redirect_uri: 'https://app.example.com/cb',
        code_challenge: 'challenge_12345678901234567890123456789012345',
        code_challenge_method: 'S256'
      }
    })

    const wrapper = mount(OAuthAuthorizePage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="oauth-authorize-loading"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="embedded-auth-panel"]').exists()).toBe(false)
    expect(authorizationApi.inspectOAuthAuthorization).not.toHaveBeenCalled()
  })

  it('rejects tampered redirectTo schemes or cross-origin targets returned after decision', async () => {
    authState.currentUser.value = { id: 7, username: 'twilight', nickname: '暮光闪闪' }
    authState.isAuthenticated.value = true
    authState.sessionKey.value = '1:7:USER'
    setMockRoute({
      path: '/oauth/authorize',
      query: {
        client_id: '11111111-1111-1111-1111-111111111111',
        redirect_uri: 'https://reader.example.com/oauth/callback',
        code_challenge: 'challenge_12345678901234567890123456789012345'
      }
    })
    authorizationApi.inspectOAuthAuthorization.mockResolvedValue({
      clientId: '11111111-1111-1111-1111-111111111111',
      applicationName: '马国第三方阅读器',
      ownerUsername: 'rainbow',
      ownerNickname: '云宝',
      redirectUri: 'https://reader.example.com/oauth/callback',
      previouslyAuthorized: false
    })
    authorizationApi.decideOAuthAuthorization.mockResolvedValue({
      redirectTo: 'javascript:alert(1)'
    })

    const wrapper = mount(OAuthAuthorizePage, { global })
    await flushPromises()

    await wrapper.get('[data-testid="oauth-deny-btn"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[role="alert"]').text()).toBeTruthy()
  })

  it('blocks invalid or unregistered redirect_uri in-place without redirecting', async () => {
    authState.currentUser.value = { id: 7, username: 'twilight', nickname: '暮光闪闪' }
    authState.isAuthenticated.value = true
    authState.sessionKey.value = '1:7:USER'
    setMockRoute({
      path: '/oauth/authorize',
      query: {
        client_id: '11111111-1111-1111-1111-111111111111',
        redirect_uri: 'https://evil.example.com/cb',
        code_challenge: 'challenge_12345678901234567890123456789012345'
      }
    })
    authorizationApi.inspectOAuthAuthorization.mockRejectedValue(new Error('回调地址未登记'))

    const wrapper = mount(OAuthAuthorizePage, { global })
    await flushPromises()

    expect(wrapper.find('[data-testid="oauth-authorize-error"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="oauth-approve-btn"]').exists()).toBe(false)
  })

  it('displays application consent prompt and submits user approval', async () => {
    authState.currentUser.value = { id: 7, username: 'twilight', nickname: '暮光闪闪' }
    authState.isAuthenticated.value = true
    authState.sessionKey.value = '1:7:USER'
    const challenge = 'challenge_12345678901234567890123456789012345'
    setMockRoute({
      path: '/oauth/authorize',
      query: {
        response_type: 'code',
        client_id: '11111111-1111-1111-1111-111111111111',
        redirect_uri: 'https://reader.example.com/oauth/callback',
        code_challenge: challenge,
        code_challenge_method: 'S256',
        state: 'state-xyz'
      }
    })
    authorizationApi.inspectOAuthAuthorization.mockResolvedValue({
      clientId: '11111111-1111-1111-1111-111111111111',
      applicationName: '马国第三方阅读器',
      ownerUsername: 'rainbow',
      ownerNickname: '云宝',
      redirectUri: 'https://reader.example.com/oauth/callback',
      previouslyAuthorized: false
    })
    authorizationApi.decideOAuthAuthorization.mockResolvedValue({
      redirectTo: ''
    })

    const wrapper = mount(OAuthAuthorizePage, { global })
    await flushPromises()

    expect(wrapper.get('[data-testid="oauth-authorize-consent"]').text()).toContain('马国第三方阅读器')
    expect(wrapper.get('[data-testid="oauth-authorize-consent"]').text()).toContain('暮光闪闪')

    await wrapper.get('[data-testid="oauth-approve-btn"]').trigger('click')
    await flushPromises()

    expect(authorizationApi.decideOAuthAuthorization).toHaveBeenCalledWith(
      {
        clientId: '11111111-1111-1111-1111-111111111111',
        redirectUri: 'https://reader.example.com/oauth/callback',
        responseType: 'code',
        codeChallenge: challenge,
        codeChallengeMethod: 'S256',
        state: 'state-xyz',
        approved: true
      },
      expect.anything()
    )
  })
})
