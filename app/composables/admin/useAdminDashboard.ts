/**
 * 仪表盘快照由当前页面和登录会话持有，离开页面或切换账号后丢弃旧请求。
 */
import { computed, ref, watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import { fetchAdminDashboardStats, type AdminDashboardStats } from '../../features/admin/api/dashboard'
import { fetchReviewQueue } from '../../features/content/api/content-review'
import type { ReviewQueueItem } from '../../features/content/model/content-review'
import { fetchAdminUsers, type AdminUserView } from '../../features/user/api/user-admin'
import { toErrorMessage } from '../../utils/error-message'

export function useAdminDashboard() {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  const stats = ref<AdminDashboardStats | null>(null)
  const pendingContents = ref<ReviewQueueItem[]>([])
  const recentUsers = ref<AdminUserView[]>([])
  const lastUpdated = ref<string | null>(null)
  const pending = ref(false)
  const error = ref<string | null>(null)
  const queueFailed = ref(false)
  const { sessionKey } = useAuthSession()
  const reads = useRequestScope(sessionKey)
  watch(sessionKey, () => {
    stats.value = null
    pendingContents.value = []
    recentUsers.value = []
    lastUpdated.value = null
    pending.value = false
    error.value = null
    queueFailed.value = false
  }, { flush: 'sync' })

  async function load() {
    const request = reads.begin(true)
    pending.value = true
    error.value = null
    try {
      const [statsResult, pendingResult, usersResult] = await Promise.allSettled([
        fetchAdminDashboardStats({ apiBase, signal: request.signal }),
        fetchReviewQueue({ page: 1, size: 5 }, { apiBase, signal: request.signal }),
        fetchAdminUsers({ page: 1, size: 5 }, { apiBase, signal: request.signal })
      ])
      if (!request.current()) return
      // KPI 是仪表盘的最低可用契约；待办和最新用户属于增强区块。
      // 单个增强接口故障不应让整个仪表盘空白。
      if (statsResult.status === 'rejected') throw statsResult.reason
      stats.value = statsResult.value
      queueFailed.value = pendingResult.status === 'rejected'
      pendingContents.value = pendingResult.status === 'fulfilled' ? (pendingResult.value.content ?? []) : []
      recentUsers.value = usersResult.status === 'fulfilled' ? (usersResult.value.content ?? []) : []
      lastUpdated.value = new Date().toISOString()
    } catch (err) {
      if (!request.current()) return
      error.value = toErrorMessage(err, '仪表盘加载失败')
      throw err
    } finally {
      if (request.current()) pending.value = false
      request.finish()
    }
  }

  return {
    stats: computed(() => stats.value),
    pendingContents: computed(() => pendingContents.value),
    recentUsers: computed(() => recentUsers.value),
    lastUpdated: computed(() => lastUpdated.value),
    pending: computed(() => pending.value),
    error: computed(() => error.value),
    queueFailed: computed(() => queueFailed.value),
    load
  }
}
