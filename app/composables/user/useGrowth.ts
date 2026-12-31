/**
 * 成长中心数据：函数级实例。
 *
 * 与 [useCheckIn](./useCheckIn.ts) 的分工：
 * - useCheckIn：签到日历 + 签到动作（顶栏 popover 与本页大日历共享）
 * - useGrowth：等级进度、任务列表、经验流水、等级规则
 *
 * 鉴权：cookie；service 层不再要 token。
 */
import { ref, watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import {
  fetchGrowthStats,
  fetchLevelRules,
  type GrowthStatsVO,
  type LevelRuleVO
} from '../../features/user/api/growth'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'

export function useGrowth() {
  const { isAuthenticated, sessionKey } = useAuthSession()
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const requests = useRequestScope(sessionKey)

  const stats = ref<GrowthStatsVO | null>(null)
  const levelRules = ref<LevelRuleVO[] | null>(null)
  const pending = ref(false)
  const error = ref<unknown>(null)

  function reset() {
    stats.value = null
    levelRules.value = null
    pending.value = false
    error.value = null
  }

  async function load() {
    if (!isAuthenticated.value) return
    const request = requests.begin(true)
    if (!request.current()) return
    pending.value = true
    error.value = null
    try {
      const [s, rules] = await Promise.all([
        fetchGrowthStats({ apiBase, signal: request.signal }),
        fetchLevelRules({ apiBase, signal: request.signal })
      ])
      if (!request.current()) return
      stats.value = s
      levelRules.value = rules
    } catch (err) {
      if (!request.current()) return
      error.value = err
      throw err
    } finally {
      if (request.current()) pending.value = false
      request.finish()
    }
  }

  watch(sessionKey, reset, { flush: 'sync' })

  return { stats, levelRules, pending, error, load }
}
