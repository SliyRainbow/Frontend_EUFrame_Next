/**
 * 商户后台的共享状态（工作台身份、待办计数）怎么取数。
 *
 * 钉住两条 SSR 边界：
 *   1. 工作台身份用带会话的请求器取——路由守卫在服务端渲染时就要判「是不是商户」，
 *      全局 $fetch 在服务端不带浏览器的 cookie，只能看到游客，渲染出的空侧栏会与浏览器首屏对不上；
 *   2. 并发去重按应用实例隔离——服务端每个请求一个实例，两个用户同时打开商户后台，
 *      后到的不能搭上先到那人的在途请求（否则自己的状态没人填）。同一实例内并发仍共用一个请求。
 */
import { resetNuxtImportMocks } from '#imports'
import { useMerchantAfterSaleSummary } from '../../app/composables/commerce/useMerchantAfterSaleSummary'
import { useMerchantOrderSummary } from '../../app/composables/commerce/useMerchantOrderSummary'
import { useMerchantWorkspace } from '../../app/composables/commerce/useMerchantWorkspace'
import type { MerchantOrderSummary } from '../../app/features/commerce/api/merchant-order'

const nuxt = vi.hoisted(() => ({ app: {} as object, requestFetch: vi.fn() }))
vi.mock('#imports', async (importOriginal) => ({
  ...(await importOriginal<typeof import('#imports')>()),
  useNuxtApp: () => nuxt.app,
  useRequestFetch: () => nuxt.requestFetch
}))

/** 挂起的加载器：由用例决定何时放行，用来制造「在途」的并发窗口。 */
function deferredLoader<T>(value: T) {
  const releases: Array<() => void> = []
  const loader = vi.fn(() => new Promise<T>((resolve) => { releases.push(() => resolve(value)) }))
  return { loader, releaseAll: () => releases.forEach((release) => release()) }
}

describe('merchant shared state', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    nuxt.app = {}
    nuxt.requestFetch.mockReset()
    useMerchantWorkspace().reset()
    useMerchantOrderSummary().reset()
    useMerchantAfterSaleSummary().reset()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('looks the workspace up through the request fetcher, so a server render carries the session', async () => {
    const globalFetch = vi.fn()
    vi.stubGlobal('$fetch', globalFetch)
    nuxt.requestFetch.mockResolvedValue({
      code: 200,
      data: {
        merchantId: 11, displayName: '夜流的小铺', summary: null, logoUrl: null, avatarUrl: null,
        status: 'ACTIVE', tierCode: 'STANDARD', active: true
      }
    })
    const merchant = useMerchantWorkspace()

    await merchant.refresh()

    expect(nuxt.requestFetch).toHaveBeenCalledWith('/api/commerce/merchant/shop', expect.anything())
    expect(globalFetch).not.toHaveBeenCalled()
    expect(merchant.workspace.value?.merchantId).toBe('11')
    expect(merchant.loaded.value).toBe(true)
  })

  it('keeps in-flight workspace lookups of different requests apart and shares them within one', async () => {
    const { loader, releaseAll } = deferredLoader(null)

    nuxt.app = {}
    const first = useMerchantWorkspace({ loader }).refresh()
    const sameRequest = useMerchantWorkspace({ loader }).refresh()
    nuxt.app = {}
    const otherRequest = useMerchantWorkspace({ loader }).refresh()

    expect(loader).toHaveBeenCalledTimes(2)
    releaseAll()
    await Promise.all([first, sameRequest, otherRequest])
  })

  it('keeps in-flight order summaries of different requests apart and shares them within one', async () => {
    const counts: MerchantOrderSummary = { PENDING_PAYMENT: 0, PAID: 2, SHIPPED: 0, FULFILLED: 0, CANCELLED: 0, REFUNDED: 0 }
    const { loader, releaseAll } = deferredLoader(counts)

    nuxt.app = {}
    const first = useMerchantOrderSummary({ loader }).refresh()
    const sameRequest = useMerchantOrderSummary({ loader }).refresh()
    nuxt.app = {}
    const otherRequest = useMerchantOrderSummary({ loader }).refresh()

    expect(loader).toHaveBeenCalledTimes(2)
    releaseAll()
    await Promise.all([first, sameRequest, otherRequest])
    expect(useMerchantOrderSummary({ loader }).pendingShipment.value).toBe(2)
  })

  it('counts the after-sale to-dos from the list endpoint, one tiny page per status', async () => {
    const globalFetch = vi.fn(async (_url: string, options: { query: { status: string } }) => ({
      code: 200,
      data: { content: [], totalElements: options.query.status === 'REQUESTED' ? 2 : 1, totalPages: 1, number: 0, size: 1 }
    }))
    vi.stubGlobal('$fetch', globalFetch)
    const afterSales = useMerchantAfterSaleSummary()

    await afterSales.refresh()

    // 角标只要个数：两个待办状态各取 size=1 的一页、读 totalElements
    expect(globalFetch).toHaveBeenCalledWith('/api/commerce/merchant/after-sales',
      expect.objectContaining({ query: { status: 'REQUESTED', page: 1, size: 1 } }))
    expect(globalFetch).toHaveBeenCalledWith('/api/commerce/merchant/after-sales',
      expect.objectContaining({ query: { status: 'RETURN_SHIPPED', page: 1, size: 1 } }))
    expect(afterSales.todo.value).toEqual({ REQUESTED: 2, RETURN_SHIPPED: 1 })
    expect(afterSales.total.value).toBe(3)

    afterSales.reset()
    expect(afterSales.total.value).toBe(0)
  })

  it('keeps in-flight after-sale counts of different requests apart and shares them within one', async () => {
    const releases: Array<() => void> = []
    const counter = vi.fn(() => new Promise<number>((resolve) => { releases.push(() => resolve(1)) }))

    nuxt.app = {}
    const first = useMerchantAfterSaleSummary({ counter }).refresh()
    const sameRequest = useMerchantAfterSaleSummary({ counter }).refresh()
    nuxt.app = {}
    const otherRequest = useMerchantAfterSaleSummary({ counter }).refresh()

    // 每次刷新数两个状态：同一请求内共用一次，另一个请求自己再数一次
    expect(counter).toHaveBeenCalledTimes(4)
    releases.forEach((release) => release())
    await Promise.all([first, sameRequest, otherRequest])
  })
})
