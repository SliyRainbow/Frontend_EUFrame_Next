import { computed, ref, watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import {
  fetchMerchantOrders,
  shipMerchantOrder,
  type MerchantOrder,
  type MerchantOrderPage,
  type ShipOrderInput
} from '../../features/commerce/api/merchant-order'
import type { Order, OrderStatus } from '../../features/commerce/model/order'
import { ApiError } from '../../services/http'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'

export interface UseMerchantOrdersOptions {
  pageSize?: number
  /** 测试注入用；生产走默认 fetcher。 */
  loader?: (params: { status?: OrderStatus | null; page: number; size: number }, signal?: AbortSignal) => Promise<MerchantOrderPage>
  shipper?: (orderId: string, input: ShipOrderInput, signal?: AbortSignal) => Promise<Order>
}

const DEFAULT_PAGE_SIZE = 20

/**
 * 商户订单列表及行级操作状态。
 *
 * 列表加载与操作中的订单分别标记；发货结果更新当前行，筛选范围变化后的列表刷新由调用方协调。
 */
export function useMerchantOrders(options: UseMerchantOrdersOptions = {}) {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const pageSize = options.pageSize ?? DEFAULT_PAGE_SIZE
  const { sessionKey, isAuthenticated } = useAuthSession()

  const load: NonNullable<UseMerchantOrdersOptions['loader']> = options.loader
    ?? ((params, signal) => fetchMerchantOrders(params, { apiBase, signal }))
  const ship: NonNullable<UseMerchantOrdersOptions['shipper']> = options.shipper
    ?? ((orderId, input, signal) => shipMerchantOrder(orderId, input, { apiBase, signal }))

  const orders = ref<MerchantOrder[]>([])
  const status = ref<OrderStatus | null>(null)
  const page = ref(1)
  const totalPages = ref(0)
  const totalElements = ref(0)
  const pending = ref(false)
  const loaded = ref(false)
  const loadFailed = ref(false)
  /** 正在发货的订单 id；只锁那一行的按钮。 */
  const busyId = ref<string | null>(null)
  const identity = computed(() => JSON.stringify([sessionKey.value, status.value, page.value]))
  const reads = useRequestScope(identity)
  const writes = useRequestScope(identity)

  watch(identity, () => {
    orders.value = []
    totalPages.value = totalElements.value = 0
    pending.value = loaded.value = loadFailed.value = false
    busyId.value = null
  }, { flush: 'sync' })
  watch(sessionKey, () => { if (isAuthenticated.value) void refresh() })

  async function refresh(): Promise<void> {
    const request = reads.begin(true)
    if (!request.current()) return
    pending.value = true
    loadFailed.value = false
    try {
      const result = await load({ status: status.value, page: page.value, size: pageSize }, request.signal)
      if (!request.current()) return
      orders.value = result.content
      totalPages.value = result.totalPages
      totalElements.value = result.totalElements
      loaded.value = true
    } catch (failure) {
      if (request.current()) loadFailed.value = true
      else if (failure instanceof ApiError) failure.silent = true
    } finally {
      if (request.current()) pending.value = false
      request.finish()
    }
  }

  /** 换筛选就回到第一页——留在第 3 页看另一个状态大概率是空的。 */
  async function filterBy(next: OrderStatus | null): Promise<void> {
    status.value = next
    page.value = 1
    await refresh()
  }

  async function goToPage(next: number): Promise<void> {
    if (next < 1 || (totalPages.value > 0 && next > totalPages.value)) return
    page.value = next
    await refresh()
  }

  /**
   * 发货。
   *
   * @returns 发货后的订单；调用方据此决定是就地更新还是重拉
   *          （带「待发货」筛选时这张单已经不属于当前列表了）。
   */
  async function shipOrder(orderId: string, input: ShipOrderInput): Promise<Order | null> {
    if (busyId.value) return null
    const request = writes.begin()
    if (!request.current()) return null
    busyId.value = orderId
    try {
      const shipped = await ship(orderId, input, request.signal)
      if (!request.current()) return null
      const wasPending = pending.value
      reads.invalidate()
      pending.value = false
      const index = orders.value.findIndex(item => item.order.id === orderId)
      if (index >= 0) {
        // 就地替换：重拉会让用户刚展开的那一单收起来
        orders.value[index] = { ...orders.value[index]!, order: shipped }
      }
      if (wasPending) void refresh()
      return shipped
    } catch (failure) {
      if (!request.current()) {
        if (failure instanceof ApiError) failure.silent = true
        return null
      }
      throw failure
    } finally {
      if (request.current()) busyId.value = null
      request.finish()
    }
  }

  return {
    orders, status, page, totalPages, totalElements, pending, loaded, loadFailed, busyId, pageSize,
    refresh, filterBy, goToPage, shipOrder
  }
}
