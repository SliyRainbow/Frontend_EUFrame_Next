/**
 * 商户工作台的共享身份状态。
 *
 * 商户平台的路由守卫、layout 页头、各页面的停用判断都读同一份——
 * 每处各拉一次既多几轮往返，也会出现「守卫放行了、页头却说没有店铺」这种自相矛盾。
 *
 * 缓存策略与 useSiteSettings 同构：useState 承载状态、同一 promise 去重并发请求、
 * 失败不标记 loaded 以便重试。
 */
import { computed } from 'vue'
import { useNuxtApp, useRequestFetch, useRuntimeConfig, useState } from '#imports'
import { fetchMyShop, updateShopProfile } from '../../features/commerce/api/merchant-workspace'
import type { Fetcher } from '../../services/http'
import type { MerchantWorkspace, ShopProfileInput } from '../../features/commerce/model/merchant-workspace'

/**
 * 并发去重用的在途请求，按 Nuxt 应用实例隔离。
 *
 * <p>不能放 useState：Promise 不可序列化，进 SSR 载荷会在水合时炸掉。也不能是模块级变量：
 * 服务端所有请求共用同一份模块，两个用户同时打开商户后台，后到的会搭上先到那人的在途请求、
 * 自己的状态却没人填。服务端每个请求一个应用实例，按它存进 WeakMap（与 useSiteSettings 同一做法）。</p>
 */
const activeRequests = new WeakMap<object, Promise<void>>()

export interface UseMerchantWorkspaceOptions {
  /** 测试注入用；生产走默认 fetcher。 */
  loader?: () => Promise<MerchantWorkspace | null>
  updater?: (input: ShopProfileInput) => Promise<MerchantWorkspace>
}

export function useMerchantWorkspace(options: UseMerchantWorkspaceOptions = {}) {
  const nuxtApp = useNuxtApp()
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  /*
   * 路由守卫在 SSR 阶段就要知道"是不是商户"。服务端的全局 $fetch 不带浏览器的 cookie（Nuxt 的安全默认），
   * 取到的永远是游客视角——服务端渲染出空侧栏，客户端带着会话再取一次，首屏就与服务端 HTML 对不上。
   * useRequestFetch 在服务端转发本次请求的 cookie，在浏览器里就是全局 $fetch。
   * 必须在 setup 同步阶段取：await 之后 Nuxt 上下文就没了。
   */
  const sessionFetcher = useRequestFetch() as Fetcher

  const load = options.loader ?? (() => fetchMyShop({ apiBase, fetcher: sessionFetcher }))
  const send = options.updater ?? ((input: ShopProfileInput) => updateShopProfile(input, { apiBase }))

  const workspace = useState<MerchantWorkspace | null>('merchant-workspace', () => null)
  const loaded = useState<boolean>('merchant-workspace-loaded', () => false)
  const pending = useState<boolean>('merchant-workspace-pending', () => false)
  const saving = useState<boolean>('merchant-workspace-saving', () => false)

  /** 是不是商户。null 与「还没加载」是两回事，所以要配合 loaded 一起读。 */
  const isMerchant = computed(() => workspace.value !== null)
  /**
   * 店铺不能经营（被平台暂停或关闭）：仍能进后台查看，但改商品、回复评价、改店铺资料后端一律拒绝。
   * 各页据此收起这些「经营」类的写操作。
   */
  const suspended = computed(() => workspace.value !== null && !workspace.value.active)
  /**
   * 店铺还能履约：发货、答复售后、改退货地址。被暂停的店仍然能（已付款的单要发、买家的钱在等着），
   * 关闭的店不能。与 suspended 是两件事——暂停时发货按钮照给。
   * 工作台还没取到时不收起入口，与 suspended 同口径（守卫取失败时也放行，layout 挂载后会重取；后端仍会把关）。
   */
  const canFulfilOrders = computed(() => workspace.value === null || workspace.value.canFulfilOrders)

  async function refresh(): Promise<void> {
    const existing = activeRequests.get(nuxtApp)
    if (existing) return existing
    const request = (async () => {
      pending.value = true
      try {
        workspace.value = await load()
        loaded.value = true
      } catch {
        // 失败不标记 loaded，ensureLoaded 后续可重试；错误提示由全局钩子负责。
        // 这里刻意不把 workspace 清空——一次网络抖动不该让页面以为用户失去了店铺。
        loaded.value = false
      } finally {
        pending.value = false
        activeRequests.delete(nuxtApp)
      }
    })()
    activeRequests.set(nuxtApp, request)
    return request
  }

  /** 尚未成功加载时拉取；已加载则直接返回，不重复往返。 */
  async function ensureLoaded(): Promise<void> {
    if (loaded.value) return
    await refresh()
  }

  async function saveProfile(input: ShopProfileInput): Promise<void> {
    if (saving.value) return
    saving.value = true
    try {
      workspace.value = await send(input)
    } finally {
      saving.value = false
    }
  }

  /** 登出等场景下清空，避免换账号后仍显示上一个人的店铺。 */
  function reset(): void {
    workspace.value = null
    loaded.value = false
  }

  return {
    workspace,
    loaded,
    pending,
    saving,
    isMerchant,
    suspended,
    canFulfilOrders,
    refresh,
    ensureLoaded,
    saveProfile,
    reset
  }
}
