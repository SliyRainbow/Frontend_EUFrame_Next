import { ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import {
  fetchMerchantOrders,
  shipMerchantOrder,
  type MerchantOrder,
  type MerchantOrderPage,
  type ShipOrderInput
} from '../../features/commerce/api/merchantOrder'
import type { Order, OrderStatus } from '../../features/commerce/model/order'
import { ApiError } from '../../services/http'
import { useMerchantPaginatedList } from './useMerchantPaginatedList'

export interface UseMerchantOrdersOptions {
  pageSize?: number
  /** 测试注入用；生产走默认 fetcher。 */
  loader?: (params: { status?: OrderStatus | null, page: number, size: number }, signal?: AbortSignal) => Promise<MerchantOrderPage>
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

  const load: NonNullable<UseMerchantOrdersOptions['loader']> = options.loader
    ?? ((params, signal) => fetchMerchantOrders(params, { apiBase, signal }))
  const ship: NonNullable<UseMerchantOrdersOptions['shipper']> = options.shipper
    ?? ((orderId, input, signal) => shipMerchantOrder(orderId, input, { apiBase, signal }))

  /** 正在发货的订单 id；只锁那一行的按钮。 */
  const busyId = ref<string | null>(null)
  const {
    items: orders,
    filter: status,
    page,
    totalPages,
    totalElements,
    pending,
    loaded,
    failed: loadFailed,
    reads,
    writes,
    refresh,
    setFilter: filterBy,
    goToPage
  } = useMerchantPaginatedList<MerchantOrder, OrderStatus | null>({
    initialFilter: null,
    pageSize,
    load: ({ filter, page: targetPage, size }, signal) =>
      load({ status: filter, page: targetPage, size }, signal),
    onIdentityReset: () => { busyId.value = null }
  })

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
