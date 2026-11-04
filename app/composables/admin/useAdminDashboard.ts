/**
 * 管理员仪表盘 composable：把统计数据拉到 useState，
 * 同请求复用同一份缓存（首屏 + 仪表盘组件挂载都安全）。
 */
import { computed } from 'vue'
import { useRuntimeConfig, useState } from '#imports'
import { fetchAdminDashboardStats, type AdminDashboardStats } from '../../services/admin/dashboard'
import { fetchReviewQueue } from '../../features/content/api/content-review'
import type { ReviewQueueItem } from '../../features/content/model/content-review'
import { fetchAdminUsers, type AdminUserView } from '../../services/admin/users'
import { toErrorMessage } from '../../utils/error-message'

export function useAdminDashboard() {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  const stats = useState<AdminDashboardStats | null>('admin-dashboard-stats', () => null)
  const pendingContents = useState<ReviewQueueItem[]>('admin-dashboard-pending-contents', () => [])
  const recentUsers = useState<AdminUserView[]>('admin-dashboard-recent-users', () => [])
  const lastUpdated = useState<string | null>('admin-dashboard-last-updated', () => null)
  const pending = useState<boolean>('admin-dashboard-pending', () => false)
  const error = useState<string | null>('admin-dashboard-error', () => null)

  async function load() {
    pending.value = true
    error.value = null
    try {
      const [statsResult, pendingResult, usersResult] = await Promise.allSettled([
        fetchAdminDashboardStats({ apiBase }),
        fetchReviewQueue({ page: 1, size: 5 }, { apiBase }),
        fetchAdminUsers({ page: 1, size: 5 }, { apiBase })
      ])
      // KPI 是仪表盘的最低可用契约；待办和最新用户属于增强区块。
      // 单个增强接口故障不应让整个仪表盘空白。
      if (statsResult.status === 'rejected') throw statsResult.reason
      stats.value = statsResult.value
      pendingContents.value = pendingResult.status === 'fulfilled' ? (pendingResult.value.content ?? []) : []
      recentUsers.value = usersResult.status === 'fulfilled' ? (usersResult.value.content ?? []) : []
      lastUpdated.value = new Date().toISOString()
    } catch (err) {
      error.value = toErrorMessage(err, '仪表盘加载失败')
      throw err
    } finally {
      pending.value = false
    }
  }

  return {
    stats: computed(() => stats.value),
    pendingContents: computed(() => pendingContents.value),
    recentUsers: computed(() => recentUsers.value),
    lastUpdated: computed(() => lastUpdated.value),
    pending: computed(() => pending.value),
    error: computed(() => error.value),
    load
  }
}
