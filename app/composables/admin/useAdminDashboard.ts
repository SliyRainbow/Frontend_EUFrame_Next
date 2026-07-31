/**
 * 管理员仪表盘 composable：把统计数据拉到 useState，
 * 同请求复用同一份缓存（首屏 + 仪表盘组件挂载都安全）。
 */
import { computed } from 'vue'
import { useRuntimeConfig, useState } from '#imports'
import { fetchAdminDashboardStats, type AdminDashboardStats } from '../../services/admin/dashboard'
import { toErrorMessage } from '../../utils/error-message'

export function useAdminDashboard() {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  const stats = useState<AdminDashboardStats | null>('admin-dashboard-stats', () => null)
  const pending = useState<boolean>('admin-dashboard-pending', () => false)
  const error = useState<string | null>('admin-dashboard-error', () => null)

  async function load() {
    pending.value = true
    error.value = null
    try {
      stats.value = await fetchAdminDashboardStats({ apiBase })
    } catch (err) {
      error.value = toErrorMessage(err, '仪表盘加载失败')
      throw err
    } finally {
      pending.value = false
    }
  }

  return {
    stats: computed(() => stats.value),
    pending: computed(() => pending.value),
    error: computed(() => error.value),
    load
  }
}
