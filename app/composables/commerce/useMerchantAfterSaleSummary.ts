/**
 * 商户后台的售后待办计数：待答复（REQUESTED）与待确认收到退货（RETURN_SHIPPED）。
 *
 * 侧栏角标与售后页的筛选读同一份（与 useMerchantOrderSummary 同构：useState 承载、同一 promise 去重、
 * 失败保留上一次的值）。后端没有售后的汇总接口，就用列表接口取 size=1 的一页、读 totalElements——
 * 两次很轻的查询，换来不必为一个角标再开一个端点。
 */
import { computed } from 'vue'
import { useNuxtApp, useRuntimeConfig, useState } from '#imports'
import { fetchMerchantAfterSales } from '../../features/commerce/api/merchant-after-sale'
import type { AfterSaleStatus } from '../../features/commerce/model/after-sale'

/** 店主要动手的两种状态。 */
export type MerchantAfterSaleTodoStatus = Extract<AfterSaleStatus, 'REQUESTED' | 'RETURN_SHIPPED'>
export type MerchantAfterSaleTodo = Record<MerchantAfterSaleTodoStatus, number>

/** 在途请求按 Nuxt 应用实例隔离（理由见 useMerchantWorkspace：Promise 进不了 SSR 载荷，模块级变量又会跨请求串用）。 */
const activeRequests = new WeakMap<object, Promise<void>>()

function emptyTodo(): MerchantAfterSaleTodo {
  return { REQUESTED: 0, RETURN_SHIPPED: 0 }
}

export interface UseMerchantAfterSaleSummaryOptions {
  /** 测试注入用：某个状态有几张；生产走列表接口的 totalElements。 */
  counter?: (status: MerchantAfterSaleTodoStatus) => Promise<number>
}

export function useMerchantAfterSaleSummary(options: UseMerchantAfterSaleSummaryOptions = {}) {
  const nuxtApp = useNuxtApp()
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const count = options.counter ?? (async (status: MerchantAfterSaleTodoStatus) =>
    (await fetchMerchantAfterSales({ status, page: 1, size: 1 }, { apiBase })).totalElements)

  const todo = useState<MerchantAfterSaleTodo>('merchant-after-sale-todo', emptyTodo)
  const loaded = useState<boolean>('merchant-after-sale-todo-loaded', () => false)

  /** 角标上的数：两种待办合计。 */
  const total = computed(() => todo.value.REQUESTED + todo.value.RETURN_SHIPPED)

  async function refresh(): Promise<void> {
    const existing = activeRequests.get(nuxtApp)
    if (existing) return existing
    const request = (async () => {
      try {
        const [requested, returnShipped] = await Promise.all([count('REQUESTED'), count('RETURN_SHIPPED')])
        todo.value = { REQUESTED: requested, RETURN_SHIPPED: returnShipped }
        loaded.value = true
      } catch {
        // 角标取不到不该打断页面：保留上一次的值，错误提示交给全局钩子
        loaded.value = false
      } finally {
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
    todo.value = emptyTodo()
    loaded.value = false
  }

  return { todo, loaded, total, refresh, ensureLoaded, reset }
}
