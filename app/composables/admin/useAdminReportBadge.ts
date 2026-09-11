/**
 * 举报中心待处置计数（侧栏角标）。
 *
 * 共享单例：侧栏与举报中心页面看到的是同一个数字，处置完一条立刻掉一个，
 * 不需要刷新页面。取数走已有的 `/api/admin/reports/summary`，不新增后端接口。
 *
 * 计数只在管理端 layout 里被拉取；公开端侧栏拿不到、也不会去请求 admin 接口。
 */
import { readonly, ref } from 'vue'
import { fetchAdminReportSummary } from '../../services/admin/reports'

/** 焦点回到窗口时最多这么频繁地重新取数，避免来回切标签页刷接口。 */
const REFRESH_THROTTLE_MS = 30_000

const openTotal = ref(0)
const loaded = ref(false)
let inflight: Promise<void> | null = null
let lastLoadedAt = 0

async function load(): Promise<void> {
  // 并发调用（layout 挂载 + 页面自己刷新）合并成一次请求
  if (inflight) return inflight
  inflight = (async () => {
    try {
      const summary = await fetchAdminReportSummary()
      openTotal.value = summary.openTotal
      loaded.value = true
      lastLoadedAt = Date.now()
    } catch {
      // 角标是辅助信息，取数失败就维持旧值，不打扰管理员——真正的错误提示留给举报中心页面。
    } finally {
      inflight = null
    }
  })()
  return inflight
}

export function useAdminReportBadge() {
  return {
    openTotal: readonly(openTotal),
    loaded: readonly(loaded),
    /** 首次进入管理端时取数；已有数据则直接复用。 */
    ensureLoaded: () => (loaded.value ? Promise.resolve() : load()),
    /** 处置完举报后调用，立即反映到侧栏。 */
    refresh: load,
    /** 窗口重新获得焦点时的节流刷新。 */
    refreshIfStale: () => (Date.now() - lastLoadedAt >= REFRESH_THROTTLE_MS ? load() : Promise.resolve())
  }
}
