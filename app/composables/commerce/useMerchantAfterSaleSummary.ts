/**
 * 商户后台的售后待办计数：待答复（REQUESTED）与待确认收到退货（RETURN_SHIPPED）。
 *
 * 侧栏角标与售后页的筛选读同一份（与 useMerchantOrderSummary 同构：useState 承载、同一 promise 去重、
 * 失败保留上一次的值）。后端没有售后的汇总接口，就用列表接口取 size=1 的一页、读 totalElements——
 * 两次很轻的查询，换来不必为一个角标再开一个端点。
 */
import { computed } from 'vue'
import { useRuntimeConfig } from '#imports'
import { fetchMerchantAfterSales } from '../../features/commerce/api/merchant-after-sale'
import { useSessionResource } from '../auth/useSessionResource'
import type { AfterSaleStatus } from '../../features/commerce/model/after-sale'

/** 店主要动手的两种状态。 */
export type MerchantAfterSaleTodoStatus = Extract<AfterSaleStatus, 'REQUESTED' | 'RETURN_SHIPPED'>
export type MerchantAfterSaleTodo = Record<MerchantAfterSaleTodoStatus, number>

function emptyTodo(): MerchantAfterSaleTodo {
  return { REQUESTED: 0, RETURN_SHIPPED: 0 }
}

export interface UseMerchantAfterSaleSummaryOptions {
  /** 测试注入用：某个状态有几张；生产走列表接口的 totalElements。 */
  counter?: (status: MerchantAfterSaleTodoStatus, signal: AbortSignal) => Promise<number>
}

export function useMerchantAfterSaleSummary(options: UseMerchantAfterSaleSummaryOptions = {}) {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const count = options.counter ?? (async (status: MerchantAfterSaleTodoStatus, signal: AbortSignal) =>
    (await fetchMerchantAfterSales({ status, page: 1, size: 1 }, { apiBase, signal })).totalElements)

  const { value: todo, loaded, refresh, ensureLoaded, reset } = useSessionResource('merchant-after-sale-todo', emptyTodo, async signal => {
    const [requested, returnShipped] = await Promise.all([count('REQUESTED', signal), count('RETURN_SHIPPED', signal)])
    return { REQUESTED: requested, RETURN_SHIPPED: returnShipped }
  })

  /** 角标上的数：两种待办合计。 */
  const total = computed(() => todo.value.REQUESTED + todo.value.RETURN_SHIPPED)

  return { todo, loaded, total, refresh, ensureLoaded, reset }
}
