/**
 * 钱包流水：函数级实例。负责分页加载 + 类型筛选切换。
 *
 * 余额 / 积分两个数字（顶部摘要卡）从 [useCurrentUserProfile](./useCurrentUserProfile.ts)
 * 拿，本 composable 只管下方流水表。
 */
import { computed, ref } from 'vue'
import { useRuntimeConfig } from '#imports'
import {
  fetchWalletHistory,
  type WalletHistoryRequest,
  type WalletTransactionType,
  type WalletTransactionVO
} from '../../services/user/wallet'
import type { SpringPage } from '../../services/http'
import { useAuthSession } from '../auth/useAuthSession'

const DEFAULT_SIZE = 20

export function useWallet() {
  const { isAuthenticated } = useAuthSession()
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  const page = ref<SpringPage<WalletTransactionVO> | null>(null)
  const pending = ref(false)
  const error = ref<unknown>(null)

  /** 当前查询条件，切筛选时改这里就触发 reload */
  const filterType = ref<WalletTransactionType | undefined>(undefined)
  const currentPage = ref(1)
  const pageSize = ref(DEFAULT_SIZE)

  const items = computed(() => page.value?.content ?? [])
  const totalElements = computed(() => page.value?.totalElements ?? 0)
  const totalPages = computed(() => page.value?.totalPages ?? 0)

  async function load(req: WalletHistoryRequest = {}) {
    if (!isAuthenticated.value) return
    if (req.page !== undefined) currentPage.value = req.page
    if (req.size !== undefined) pageSize.value = req.size
    if (req.type !== undefined) filterType.value = req.type

    pending.value = true
    error.value = null
    try {
      page.value = await fetchWalletHistory(
        { page: currentPage.value, size: pageSize.value, type: filterType.value },
        { apiBase }
      )
    } catch (err) {
      error.value = err
      throw err
    } finally {
      pending.value = false
    }
  }

  function setFilter(type: WalletTransactionType | undefined) {
    filterType.value = type
    currentPage.value = 1
    return load()
  }

  function goToPage(p: number) {
    currentPage.value = p
    return load()
  }

  return {
    items,
    page,
    totalElements,
    totalPages,
    currentPage,
    pageSize,
    filterType,
    pending,
    error,
    load,
    setFilter,
    goToPage
  }
}
