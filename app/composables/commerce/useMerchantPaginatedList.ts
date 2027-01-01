import { computed, ref, watch, type ComputedRef, type Ref } from 'vue'
import { ApiError } from '../../services/http'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'

export interface MerchantPage<T> {
  content: T[]
  totalPages: number
  totalElements: number
}

export interface UseMerchantPaginatedListOptions<T, F> {
  initialFilter: F
  pageSize: number
  load: (params: { filter: F, page: number, size: number }, signal: AbortSignal) => Promise<MerchantPage<T>>
  /** Invoked synchronously when session, filter, or page identity changes. */
  onIdentityReset?: () => void
  /** Whether `goToPage` ignores pages beyond `totalPages` once `totalPages > 0`. Defaults to `true`. */
  clampToTotalPages?: boolean
}

export interface UseMerchantPaginatedListResult<T, F> {
  items: Ref<T[]>
  filter: Ref<F>
  page: Ref<number>
  totalPages: Ref<number>
  totalElements: Ref<number>
  pending: Ref<boolean>
  loaded: Ref<boolean>
  failed: Ref<boolean>
  identity: ComputedRef<string>
  reads: ReturnType<typeof useRequestScope>
  writes: ReturnType<typeof useRequestScope>
  refresh: () => Promise<void>
  setFilter: (next: F) => Promise<void>
  goToPage: (next: number) => Promise<void>
}

/**
 * 商户分页列表共享状态机：统一管理会话作用域身份、读写请求作用域、分页刷新与过期错误静默。
 */
export function useMerchantPaginatedList<T, F>(
  options: UseMerchantPaginatedListOptions<T, F>
): UseMerchantPaginatedListResult<T, F> {
  const { sessionKey, isAuthenticated } = useAuthSession()
  const clampToTotalPages = options.clampToTotalPages ?? true

  const items = ref<T[]>([]) as Ref<T[]>
  const filter = ref<F>(options.initialFilter) as Ref<F>
  const page = ref(1)
  const totalPages = ref(0)
  const totalElements = ref(0)
  const pending = ref(false)
  const loaded = ref(false)
  const failed = ref(false)

  const identity = computed(() => JSON.stringify([sessionKey.value, filter.value, page.value]))
  const reads = useRequestScope(identity)
  const writes = useRequestScope(identity)

  watch(identity, () => {
    items.value = []
    totalPages.value = 0
    totalElements.value = 0
    pending.value = false
    loaded.value = false
    failed.value = false
    options.onIdentityReset?.()
  }, { flush: 'sync' })

  watch(sessionKey, () => {
    if (isAuthenticated.value) void refresh()
  })

  async function refresh(): Promise<void> {
    const request = reads.begin(true)
    if (!request.current()) return
    pending.value = true
    failed.value = false
    try {
      const result = await options.load(
        { filter: filter.value, page: page.value, size: options.pageSize },
        request.signal
      )
      if (!request.current()) return
      items.value = result.content
      totalPages.value = result.totalPages
      totalElements.value = result.totalElements
      loaded.value = true
    } catch (failure) {
      if (request.current()) failed.value = true
      else if (failure instanceof ApiError) failure.silent = true
    } finally {
      if (request.current()) pending.value = false
      request.finish()
    }
  }

  async function setFilter(next: F): Promise<void> {
    filter.value = next
    page.value = 1
    await refresh()
  }

  async function goToPage(next: number): Promise<void> {
    if (next < 1 || (clampToTotalPages && totalPages.value > 0 && next > totalPages.value)) return
    page.value = next
    await refresh()
  }

  return {
    items,
    filter,
    page,
    totalPages,
    totalElements,
    pending,
    loaded,
    failed,
    identity,
    reads,
    writes,
    refresh,
    setFilter,
    goToPage
  }
}
