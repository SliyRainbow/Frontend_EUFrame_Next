/**
 * 商户工作台的共享身份状态。
 *
 * 商户平台的路由守卫、layout 页头、各页面的停用判断都读同一份——
 * 每处各拉一次既多几轮往返，也会出现「守卫放行了、页头却说没有店铺」这种自相矛盾。
 *
 * 会话资源统一处理共享读取、并发去重、换号清空和失败重试。
 */
import { computed, getCurrentScope, onScopeDispose, watch } from 'vue'
import { useRequestFetch, useRuntimeConfig, useState } from '#imports'
import { fetchMyShop, updateShopProfile } from '../../features/commerce/api/merchant-workspace'
import { useAuthSession } from '../auth/useAuthSession'
import { useSessionResource } from '../auth/useSessionResource'
import { useRequestScope, type ScopedRequest } from '../ui/useRequestScope'
import type { Fetcher } from '../../services/http'
import type { MerchantWorkspace, ShopProfileInput } from '../../features/commerce/model/merchant-workspace'

export interface UseMerchantWorkspaceOptions {
  /** 测试注入用；生产走默认 fetcher。 */
  loader?: (signal: AbortSignal) => Promise<MerchantWorkspace | null>
  updater?: (input: ShopProfileInput, signal: AbortSignal) => Promise<MerchantWorkspace>
}

export function useMerchantWorkspace(options: UseMerchantWorkspaceOptions = {}) {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  /*
   * 路由守卫在 SSR 阶段就要知道"是不是商户"。服务端的全局 $fetch 不带浏览器的 cookie（Nuxt 的安全默认），
   * 取到的永远是游客视角——服务端渲染出空侧栏，客户端带着会话再取一次，首屏就与服务端 HTML 对不上。
   * useRequestFetch 在服务端转发本次请求的 cookie，在浏览器里就是全局 $fetch。
   * 必须在 setup 同步阶段取：await 之后 Nuxt 上下文就没了。
   */
  const sessionFetcher = useRequestFetch() as Fetcher

  const load = options.loader ?? ((signal: AbortSignal) => fetchMyShop({ apiBase, fetcher: sessionFetcher, signal }))
  const send = options.updater ?? ((input: ShopProfileInput, signal: AbortSignal) => updateShopProfile(input, { apiBase, signal }))
  const resource = useSessionResource<MerchantWorkspace | null>('merchant-workspace', () => null, load)
  const { value: workspace, loaded, pending, refresh, ensureLoaded, reset } = resource
  const { sessionKey } = useAuthSession()
  const writes = useRequestScope(() => `${sessionKey.value}:${resource.generation.value}`)
  const saving = useState<boolean>('merchant-workspace-saving', () => false)
  let inFlight: ScopedRequest | null = null
  watch(resource.generation, () => { saving.value = false; inFlight = null }, { flush: 'sync' })
  if (getCurrentScope()) onScopeDispose(() => { if (inFlight) saving.value = false })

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
  /** 当前站点是否开启商品上架审核。 */
  const requireProductReview = computed(() => workspace.value?.requireProductReview === true)

  async function saveProfile(input: ShopProfileInput): Promise<boolean> {
    if (saving.value) return false
    const request = writes.begin()
    inFlight = request
    saving.value = true
    try {
      const result = await send(input, request.signal)
      if (!request.current()) return false
      resource.replace(result)
      return true
    } catch (failure) {
      if (request.current()) throw failure
      return false
    } finally {
      if (request.current()) saving.value = false
      if (inFlight === request) inFlight = null
      request.finish()
    }
  }

  return {
    workspace,
    loaded,
    pending,
    saving,
    isMerchant,
    suspended,
    canFulfilOrders,
    requireProductReview,
    refresh,
    ensureLoaded,
    saveProfile,
    reset
  }
}
