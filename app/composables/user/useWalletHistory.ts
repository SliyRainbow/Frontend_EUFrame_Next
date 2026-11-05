import { computed, onMounted, onScopeDispose, reactive, ref, watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import { ApiError, type SpringPage } from '../../services/http'
import { fetchWalletHistory, type WalletTransactionType, type WalletTransactionVO } from '../../services/user/wallet'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'

interface WalletHistoryState {
  page: SpringPage<WalletTransactionVO> | null
  current: number
  pending: boolean
  error: unknown
}

/** Per-view wallet history. Tab caches and pending reads never survive a session change. */
export function useWalletHistory() {
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const { currentUser, isAuthenticated, sessionKey } = useAuthSession()
  const activeTab = ref<WalletTransactionType>('BALANCE')
  const empty = (): WalletHistoryState => ({ page: null, current: 1, pending: false, error: null })
  const states = reactive<Record<WalletTransactionType, WalletHistoryState>>({ BALANCE: empty(), POINTS: empty() })
  const requests = { BALANCE: useRequestScope(sessionKey), POINTS: useRequestScope(sessionKey) }
  let mounted = false

  async function loadTab(tab: WalletTransactionType, page = 1): Promise<boolean> {
    if (!isAuthenticated.value || !Number.isInteger(page) || page < 1) return false
    const request = requests[tab].begin(true)
    if (!request.current()) return false
    const owner = currentUser.value?.id
    states[tab] = { page: states[tab].current === page ? states[tab].page : null, current: page, pending: true, error: null }
    try {
      const result = await fetchWalletHistory({ page, size: 20, type: tab }, { apiBase, signal: request.signal })
      if (!request.current()) return false
      if (result.content.some(row => row.userId !== owner)) throw new Error('Wallet response ownership mismatch')
      states[tab].page = result
      return true
    } catch (error) {
      if (error instanceof ApiError) error.silent = true
      if (request.current()) states[tab].error = error
      return false
    } finally {
      if (request.current()) states[tab].pending = false
      request.finish()
    }
  }

  function setTab(tab: WalletTransactionType) {
    activeTab.value = tab
    if (!states[tab].page && !states[tab].pending) void loadTab(tab)
  }

  watch(sessionKey, () => {
    states.BALANCE = empty()
    states.POINTS = empty()
  }, { flush: 'sync' })
  watch(sessionKey, () => { if (mounted && isAuthenticated.value) void loadTab(activeTab.value) })
  onMounted(() => { mounted = true; void loadTab(activeTab.value) })
  onScopeDispose(() => { mounted = false })

  const currentState = computed(() => states[activeTab.value])
  return {
    activeTab: computed(() => activeTab.value), currentState,
    items: computed(() => currentState.value.page?.content ?? []),
    totalPages: computed(() => currentState.value.page?.totalPages ?? 0),
    totalElements: computed(() => currentState.value.page?.totalElements ?? 0),
    pending: computed(() => currentState.value.pending),
    error: computed(() => currentState.value.error),
    setTab, loadTab, goToPage: (page: number) => { void loadTab(activeTab.value, page) }
  }
}
