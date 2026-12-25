import { computed, ref, watch } from 'vue'
import { useRuntimeConfig, useState } from '#imports'
import {
  ADMIN_AFTER_SALES_BADGE_KEY,
  ADMIN_COMMENTS_BADGE_KEY,
  ADMIN_COMMERCE_FINANCE_BADGE_KEY,
  ADMIN_COMMERCE_SUPPLY_BADGE_KEY,
  ADMIN_CONTENT_BADGE_KEY,
  ADMIN_FORUM_BADGE_KEY,
  ADMIN_FORUM_TOPICS_BADGE_KEY,
  ADMIN_MERCHANT_APPLICATIONS_BADGE_KEY,
  ADMIN_MODERATION_BADGE_KEY,
  ADMIN_MODERATOR_APPLICATIONS_BADGE_KEY,
  ADMIN_PRODUCTS_BADGE_KEY,
  ADMIN_REFUNDS_BADGE_KEY,
  ADMIN_REPORTS_BADGE_KEY,
  ADMIN_WITHDRAWALS_BADGE_KEY
} from '../../config/adminNavigation'
import { fetchAdminDashboardBadges } from '../../features/system/api/adminDashboard'
import { ApiError } from '../../services/http'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import { useAdminReportBadge } from './useAdminReportBadge'

const STALE_AFTER_MS = 60_000

export interface ExtraAdminCounts {
  content: number
  forumTopics: number
  comments: number
  moderatorApplications: number
  merchantApplications: number
  products: number
  afterSales: number
  refunds: number
  withdrawals: number
}

function emptyCounts(): ExtraAdminCounts {
  return {
    content: 0,
    forumTopics: 0,
    comments: 0,
    moderatorApplications: 0,
    merchantApplications: 0,
    products: 0,
    afterSales: 0,
    refunds: 0,
    withdrawals: 0
  }
}

function nonNegative(value: unknown): number {
  return Math.max(0, Number(value) || 0)
}

/**
 * 管理后台侧栏与工作台全量待办角标汇总。
 *
 * 通过单次聚合接口 `GET /api/v1/admin/dashboard/badges` 拉取当前角色可见的全部待办计数，
 * 并同步写入共享的 `useAdminReportBadge`，消除多模块并发扇出请求；任何计数异常静默回退为 0。
 */
export function useAdminNavBadges() {
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const auth = useAuthSession()
  const sessionKey = auth.sessionKey ?? ref('guest')
  const isBackoffice = auth.isBackoffice ?? computed(() => false)
  const reportBadge = useAdminReportBadge()

  const owner = useState<string>('admin-nav-badges-owner', () => sessionKey.value)
  const counts = useState<ExtraAdminCounts>('admin-nav-badges-counts', emptyCounts)
  const fetchedAt = useState<number>('admin-nav-badges-fetched-at', () => 0)
  const reads = useRequestScope(sessionKey)

  function syncOwner() {
    if (owner.value === sessionKey.value) return
    owner.value = sessionKey.value
    counts.value = emptyCounts()
    fetchedAt.value = 0
  }
  syncOwner()
  watch(sessionKey, syncOwner, { flush: 'sync' })

  async function refresh() {
    syncOwner()
    if (!isBackoffice.value) {
      counts.value = emptyCounts()
      fetchedAt.value = 0
      return
    }
    const request = reads.begin(true)
    try {
      const aggregated = await fetchAdminDashboardBadges({ apiBase, signal: request.signal })
      if (!request.current()) return
      reportBadge.seed(aggregated.openReports)
      counts.value = {
        content: nonNegative(aggregated.content),
        forumTopics: nonNegative(aggregated.forumTopics),
        comments: nonNegative(aggregated.comments),
        moderatorApplications: nonNegative(aggregated.moderatorApplications),
        merchantApplications: nonNegative(aggregated.merchantApplications),
        products: nonNegative(aggregated.products),
        afterSales: nonNegative(aggregated.afterSales),
        refunds: nonNegative(aggregated.refunds),
        withdrawals: nonNegative(aggregated.withdrawals)
      }
      fetchedAt.value = Date.now()
    } catch (error) {
      if (error instanceof ApiError) error.silent = true
    } finally {
      request.finish()
    }
  }

  async function ensureLoaded() {
    syncOwner()
    if (fetchedAt.value === 0) await refresh()
  }

  async function refreshIfStale() {
    syncOwner()
    if (Date.now() - fetchedAt.value >= STALE_AFTER_MS) await refresh()
  }

  const moderationTotal = computed(() =>
    counts.value.content
    + counts.value.forumTopics
    + counts.value.comments
    + counts.value.moderatorApplications
  )

  const badges = computed<Record<string, number>>(() => ({
    [ADMIN_MODERATION_BADGE_KEY]: moderationTotal.value,
    [ADMIN_CONTENT_BADGE_KEY]: counts.value.content,
    [ADMIN_FORUM_BADGE_KEY]: counts.value.forumTopics + counts.value.moderatorApplications,
    [ADMIN_FORUM_TOPICS_BADGE_KEY]: counts.value.forumTopics,
    [ADMIN_COMMENTS_BADGE_KEY]: counts.value.comments,
    [ADMIN_MODERATOR_APPLICATIONS_BADGE_KEY]: counts.value.moderatorApplications,
    [ADMIN_REPORTS_BADGE_KEY]: reportBadge.openTotal.value,
    [ADMIN_COMMERCE_SUPPLY_BADGE_KEY]: counts.value.merchantApplications + counts.value.products,
    [ADMIN_MERCHANT_APPLICATIONS_BADGE_KEY]: counts.value.merchantApplications,
    [ADMIN_PRODUCTS_BADGE_KEY]: counts.value.products,
    [ADMIN_COMMERCE_FINANCE_BADGE_KEY]: counts.value.afterSales + counts.value.refunds + counts.value.withdrawals,
    [ADMIN_AFTER_SALES_BADGE_KEY]: counts.value.afterSales,
    [ADMIN_REFUNDS_BADGE_KEY]: counts.value.refunds,
    [ADMIN_WITHDRAWALS_BADGE_KEY]: counts.value.withdrawals
  }))

  return {
    badges,
    counts: computed(() => counts.value),
    moderationTotal,
    openReports: reportBadge.openTotal,
    refresh,
    ensureLoaded,
    refreshIfStale
  }
}
