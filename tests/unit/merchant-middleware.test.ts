/**
 * 商户平台的路由守卫。
 *
 * 这是 `/merchant/**` 的第一道边界，钉住三条去向：未登录去登录页（带 redirect）、
 * 不是商户去入驻页、是商户放行。另外钉住「加载失败不赶人走」——
 * 把已是商户的人踢去入驻页，他只会看到一个自相矛盾的页面。
 *
 * 还钉住水合：浏览器接手服务端渲染的首屏时沿用服务端的判断、不在水合前补取——
 * 补取的结果与服务端 HTML 不一致就是水合不匹配。
 *
 * 真正的权限判定在后端（每个用例都按店主身份查），这里只决定把人送去哪。
 */
import { navigateTo, resetNuxtImportMocks, useNuxtApp } from '#imports'
import { ref } from 'vue'
import merchantMiddleware from '../../app/middleware/merchant'
import { useAuthDialog } from '../../app/composables/auth/useAuthDialog'
import { useMerchantWorkspace } from '../../app/composables/commerce/useMerchantWorkspace'
import type { MerchantWorkspace } from '../../app/features/commerce/model/merchantWorkspace'

const authState = { isAuthenticated: ref(false), sessionKey: ref('A') }
vi.mock('../../app/composables/auth/useAuthSession', () => ({
  useAuthSession: () => authState
}))

const workspaceApi = vi.hoisted(() => ({ fetchMyShop: vi.fn(), updateShopProfile: vi.fn() }))
vi.mock('../../app/features/commerce/api/merchantWorkspace', () => workspaceApi)

function workspace(): MerchantWorkspace {
  return {
    merchantId: '11',
    displayName: '夜流的小铺',
    summary: null,
    logoUrl: null,
    avatarUrl: null,
    status: 'ACTIVE',
    tierCode: 'STANDARD',
    active: true,
    canFulfilOrders: true
  }
}

const route = { path: '/merchant/orders', fullPath: '/merchant/orders' } as Parameters<typeof merchantMiddleware>[0]
const from = { path: '/', fullPath: '/' } as Parameters<typeof merchantMiddleware>[1]

function run() {
  return (merchantMiddleware as unknown as (to: typeof route, f: typeof from) => Promise<unknown>)(route, from)
}

/** 模拟浏览器正在水合：serverRendered 为 false 即纯客户端渲染（服务端没出 HTML）。 */
function hydrating(serverRendered: boolean) {
  const nuxtApp = useNuxtApp()
  nuxtApp.isHydrating = true
  nuxtApp.payload.serverRendered = serverRendered
}

describe('merchant route middleware', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    useAuthDialog().closeAuthDialog()
    useMerchantWorkspace().reset()
    workspaceApi.fetchMyShop.mockReset()
    authState.isAuthenticated.value = false
  })

  afterEach(() => {
    const nuxtApp = useNuxtApp()
    nuxtApp.isHydrating = false
    nuxtApp.payload.serverRendered = true
  })

  it('opens the login dialog in place for an in-app guest navigation and skips workspace API probes', async () => {
    const result = await run()

    expect(result).toBe(false)
    expect(useAuthDialog().authDialog.value).toEqual({
      open: true,
      mode: 'login',
      redirect: '/merchant/orders'
    })
    expect(navigateTo).not.toHaveBeenCalled()
    // 没登录就不该白问一次后端
    expect(workspaceApi.fetchMyShop).not.toHaveBeenCalled()
  })

  it('redirects direct guest entry to the home landing route without exposing the merchant workspace shell', async () => {
    hydrating(true)
    await (merchantMiddleware as unknown as (to: typeof route, f: typeof route) => Promise<unknown>)(route, route)

    expect(navigateTo).toHaveBeenCalledWith(
      { path: '/', query: { auth: 'login', redirect: '/merchant/orders' } },
      { replace: true }
    )
    expect(workspaceApi.fetchMyShop).not.toHaveBeenCalled()
  })

  it('sends a signed-in non-merchant to the onboarding page', async () => {
    authState.isAuthenticated.value = true
    workspaceApi.fetchMyShop.mockResolvedValue(null)

    await run()

    // 给一个「怎么成为商户」的去处，而不是甩一个 403
    expect(navigateTo).toHaveBeenCalledWith('/account/merchant')
  })

  it('lets a merchant through', async () => {
    authState.isAuthenticated.value = true
    workspaceApi.fetchMyShop.mockResolvedValue(workspace())

    await run()

    expect(navigateTo).not.toHaveBeenCalled()
  })

  it('lets a suspended shop through so the owner can see why', async () => {
    // 停用的店进得去、看得到状态；不能经营由后端在每个用例上拒绝
    authState.isAuthenticated.value = true
    workspaceApi.fetchMyShop.mockResolvedValue({ ...workspace(), status: 'SUSPENDED', active: false, canFulfilOrders: true })

    await run()

    expect(navigateTo).not.toHaveBeenCalled()
  })

  it('does not evict anyone when the workspace lookup fails', async () => {
    // 网络抖动时把已是商户的人踢去入驻页，他只会看到「你已经是商户了」
    authState.isAuthenticated.value = true
    workspaceApi.fetchMyShop.mockRejectedValue(new Error('boom'))

    await run()

    expect(navigateTo).not.toHaveBeenCalled()
  })

  it('trusts the server-rendered decision while hydrating instead of asking again first', async () => {
    // 服务端没取到（后端抖动）：水合前补取成功，客户端首屏就与服务端 HTML 对不上。
    // 照「加载失败不赶人走」放行，由 layout 挂载后再取
    authState.isAuthenticated.value = true
    workspaceApi.fetchMyShop.mockResolvedValue(workspace())
    hydrating(true)

    await run()

    expect(workspaceApi.fetchMyShop).not.toHaveBeenCalled()
    expect(navigateTo).not.toHaveBeenCalled()
  })

  it('still asks while hydrating a page the server did not render', async () => {
    authState.isAuthenticated.value = true
    workspaceApi.fetchMyShop.mockResolvedValue(null)
    hydrating(false)

    await run()

    expect(navigateTo).toHaveBeenCalledWith('/account/merchant')
  })

  it('reuses the cached workspace instead of asking again on every route change', async () => {
    authState.isAuthenticated.value = true
    workspaceApi.fetchMyShop.mockResolvedValue(workspace())

    await run()
    await run()

    expect(workspaceApi.fetchMyShop).toHaveBeenCalledTimes(1)
  })
})
