import { computed } from 'vue'
import { useRoute, useRouter } from '#imports'
import type { WalletTransactionType } from '../../features/user/api/wallet'

/** 统一侧栏资产入口与钱包记录标签的路由状态。 */
export function useWalletNavigation() {
  const route = useRoute()
  const router = useRouter()
  const activeTab = computed<WalletTransactionType>(() => {
    const tab = Array.isArray(route.query.tab) ? route.query.tab[0] : route.query.tab
    return tab === 'points' ? 'POINTS' : 'BALANCE'
  })

  function openWallet(tab: WalletTransactionType) {
    const current = router.currentRoute.value
    const isWallet = current.path.replace(/\/$/, '') === '/account/wallet'
    // 在钱包内切换时保留充值回跳参数，确保未确认的充值仍可刷新、重试。
    const query = isWallet ? { ...current.query } : {}
    if (tab === 'POINTS') query.tab = 'points'
    else delete query.tab
    return router.push({ path: '/account/wallet', query, ...(isWallet ? { hash: current.hash } : {}) })
  }

  return { activeTab, openWallet }
}
