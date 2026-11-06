/**
 * 商户工作台的待办计数。
 *
 * layout 的侧栏角标与工作台首页读同一份——各拉一次就会出现
 * 「角标显示 3 单待发货、点进去首页说 2 单」这种自相矛盾。
 *
 * 与 useMerchantWorkspace 同构：useState 承载、同一 promise 去重、失败可重试。
 */
import { computed } from 'vue'
import { useRuntimeConfig } from '#imports'
import { fetchMerchantOrderSummary, type MerchantOrderSummary } from '../../features/commerce/api/merchant-order'
import { useSessionResource } from '../auth/useSessionResource'
import type { OrderStatus } from '../../features/commerce/model/order'

function emptySummary(): MerchantOrderSummary {
  return { PENDING_PAYMENT: 0, PAID: 0, SHIPPED: 0, FULFILLED: 0, CANCELLED: 0, REFUNDED: 0 }
}

export interface UseMerchantOrderSummaryOptions {
  /** 测试注入用；生产走默认 fetcher。 */
  loader?: (signal: AbortSignal) => Promise<MerchantOrderSummary>
}

export function useMerchantOrderSummary(options: UseMerchantOrderSummaryOptions = {}) {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const load = options.loader ?? ((signal: AbortSignal) => fetchMerchantOrderSummary({ apiBase, signal }))
  const { value: summary, loaded, pending, refresh, ensureLoaded, reset } = useSessionResource('merchant-order-summary', emptySummary, load)

  /** 待发货数。商户只卖实物、每张订单都要发货，PAID 就是「已付款待发货」。 */
  const pendingShipment = computed(() => summary.value.PAID)
  const countOf = (status: OrderStatus) => summary.value[status]

  return { summary, loaded, pending, pendingShipment, countOf, refresh, ensureLoaded, reset }
}
