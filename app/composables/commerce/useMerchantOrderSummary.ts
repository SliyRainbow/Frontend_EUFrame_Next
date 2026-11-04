/**
 * 商户工作台的待办计数。
 *
 * layout 的侧栏角标与工作台首页读同一份——各拉一次就会出现
 * 「角标显示 3 单待发货、点进去首页说 2 单」这种自相矛盾。
 *
 * 与 useMerchantWorkspace 同构：useState 承载、同一 promise 去重、失败可重试。
 */
import { computed } from 'vue'
import { useNuxtApp, useRuntimeConfig, useState } from '#imports'
import { fetchMerchantOrderSummary, type MerchantOrderSummary } from '../../features/commerce/api/merchant-order'
import type { OrderStatus } from '../../features/commerce/model/order'

/** 在途请求按 Nuxt 应用实例隔离（理由见 useMerchantWorkspace：Promise 进不了 SSR 载荷，模块级变量又会跨请求串用）。 */
const activeRequests = new WeakMap<object, Promise<void>>()

function emptySummary(): MerchantOrderSummary {
  return { PENDING_PAYMENT: 0, PAID: 0, SHIPPED: 0, FULFILLED: 0, CANCELLED: 0, REFUNDED: 0 }
}

export interface UseMerchantOrderSummaryOptions {
  /** 测试注入用；生产走默认 fetcher。 */
  loader?: () => Promise<MerchantOrderSummary>
}

export function useMerchantOrderSummary(options: UseMerchantOrderSummaryOptions = {}) {
  const nuxtApp = useNuxtApp()
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const load = options.loader ?? (() => fetchMerchantOrderSummary({ apiBase }))

  const summary = useState<MerchantOrderSummary>('merchant-order-summary', emptySummary)
  const loaded = useState<boolean>('merchant-order-summary-loaded', () => false)
  const pending = useState<boolean>('merchant-order-summary-pending', () => false)

  /** 待发货数。商户只卖实物、每张订单都要发货，PAID 就是「已付款待发货」。 */
  const pendingShipment = computed(() => summary.value.PAID)
  const countOf = (status: OrderStatus) => summary.value[status]

  async function refresh(): Promise<void> {
    const existing = activeRequests.get(nuxtApp)
    if (existing) return existing
    const request = (async () => {
      pending.value = true
      try {
        summary.value = await load()
        loaded.value = true
      } catch {
        // 角标取不到不该打断页面：保留上一次的值，错误提示交给全局钩子
        loaded.value = false
      } finally {
        pending.value = false
        activeRequests.delete(nuxtApp)
      }
    })()
    activeRequests.set(nuxtApp, request)
    return request
  }

  async function ensureLoaded(): Promise<void> {
    if (loaded.value) return
    await refresh()
  }

  /** 登出/换账号时清空，避免新用户看到上一个人的待办数字。 */
  function reset(): void {
    summary.value = emptySummary()
    loaded.value = false
  }

  return { summary, loaded, pending, pendingShipment, countOf, refresh, ensureLoaded, reset }
}
