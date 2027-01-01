/**
 * 管理端分页列表共享 composable：统一管理分页状态、请求取消/过期保护及尾页空页回退重试。
 */
import { ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import { useRequestScope } from '../ui/useRequestScope'

export interface PaginatedResponse<T> {
  content: T[]
  totalElements: number
  totalPages: number
  number?: number
  size?: number
}

export interface UseAdminPaginatedListOptions<T, R extends PaginatedResponse<T> = PaginatedResponse<T>> {
  fetcher: (targetPage: number, signal: AbortSignal) => Promise<R>
  /** 请求作用域标识；变化时自动取消在途请求并丢弃过期结果。 */
  identity?: MaybeRefOrGetter<string>
  /** 返回 false 时跳过加载（例如未登录或非管理员）。 */
  enabled?: MaybeRefOrGetter<boolean>
  initialPage?: number
  /** 自定义页码解析（默认使用实际请求的 1-based 目标页码）。 */
  resolvePage?: (result: R, targetPage: number) => number
  onLoaded?: (result: R, resolvedPage: number) => void
  onError?: (error: unknown) => void
}

export interface UseAdminPaginatedListResult<T> {
  rows: Ref<T[]>
  page: Ref<number>
  totalPages: Ref<number>
  totalElements: Ref<number>
  pending: Ref<boolean>
  loadFailed: Ref<boolean>
  load: (targetPage?: number) => Promise<void>
  reload: () => Promise<void>
  reset: () => void
  resetAndLoad: () => Promise<void>
  invalidate: () => void
}

export function useAdminPaginatedList<R extends PaginatedResponse<unknown>>(
  options: UseAdminPaginatedListOptions<R['content'][number], R>
): UseAdminPaginatedListResult<R['content'][number]> {
  type Item = R['content'][number]
  const initialPage = options.initialPage ?? 1

  const rows = ref<Item[]>([]) as Ref<Item[]>
  const page = ref(initialPage)
  const totalPages = ref(0)
  const totalElements = ref(0)
  const pending = ref(false)
  const loadFailed = ref(false)

  const reads = useRequestScope(options.identity ?? '')

  if (options.identity !== undefined) {
    watch(() => toValue(options.identity), () => {
      pending.value = false
    }, { flush: 'sync' })
  }

  async function load(targetPage = page.value): Promise<void> {
    if (options.enabled !== undefined && !toValue(options.enabled)) return
    const request = reads.begin(true)
    pending.value = true
    loadFailed.value = false
    try {
      let target = targetPage
      let result = await options.fetcher(target, request.signal)
      if (!request.current()) return
      if (result.content.length === 0 && result.totalPages > 0 && target > result.totalPages) {
        target = result.totalPages
        result = await options.fetcher(target, request.signal)
        if (!request.current()) return
      }
      const resolvedPage = options.resolvePage ? options.resolvePage(result, target) : target
      rows.value = result.content as Item[]
      page.value = resolvedPage
      totalPages.value = result.totalPages
      totalElements.value = result.totalElements
      options.onLoaded?.(result, resolvedPage)
    } catch (error) {
      if (!request.current()) return
      loadFailed.value = true
      options.onError?.(error)
    } finally {
      if (request.current()) pending.value = false
      request.finish()
    }
  }

  function reload(): Promise<void> {
    return load(page.value)
  }

  function reset(): void {
    reads.invalidate()
    rows.value = []
    page.value = initialPage
    totalPages.value = 0
    totalElements.value = 0
    pending.value = false
    loadFailed.value = false
  }

  function resetAndLoad(): Promise<void> {
    reset()
    return load(initialPage)
  }

  return {
    rows,
    page,
    totalPages,
    totalElements,
    pending,
    loadFailed,
    load,
    reload,
    reset,
    resetAndLoad,
    invalidate: reads.invalidate
  }
}
