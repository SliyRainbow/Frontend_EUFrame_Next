import { computed, watch } from 'vue'
import { useRuntimeConfig, useState } from '#imports'
import {
  ADMIN_AFTER_SALES_BADGE_KEY,
  ADMIN_COMMENTS_BADGE_KEY,
  ADMIN_CONTENT_BADGE_KEY,
  ADMIN_MERCHANT_APPLICATIONS_BADGE_KEY,
  ADMIN_PRODUCTS_BADGE_KEY,
  ADMIN_REFUNDS_BADGE_KEY,
  ADMIN_REPORTS_BADGE_KEY,
  ADMIN_WITHDRAWALS_BADGE_KEY
} from '../../config/admin-navigation'
import { fetchReviewQueue } from '../../features/content/api/content-review'
import { fetchModerationComments } from '../../features/content/api/comment-moderation'
import { fetchMerchantApplications } from '../../features/commerce/api/merchant-application-review'
import { fetchAdminProducts } from '../../features/commerce/api/product-review'
import { fetchAdminAfterSales } from '../../features/commerce/api/after-sale-admin'
import { fetchAdminRefunds } from '../../features/commerce/api/refund-admin'
import { fetchAdminWithdrawals } from '../../features/commerce/api/withdrawal-admin'
import { ApiError } from '../../services/http'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import { useAdminReportBadge } from './useAdminReportBadge'

const STALE_AFTER_MS = 60_000

interface ExtraAdminCounts {
  content: number
  comments: number
  merchantApplications: number
  products: number
  afterSales: number
  refunds: number
  withdrawals: number
}

function emptyCounts(): ExtraAdminCounts {
  return {
    content: 0,
    comments: 0,
    merchantApplications: 0,
    products: 0,
    afterSales: 0,
    refunds: 0,
    withdrawals: 0
  }
}

async function silentCount(run: () => Promise<{ totalElements: number }>): Promise<number> {
  try {
    const page = await run()
    return Math.max(0, page.totalElements ?? 0)
  } catch (error) {
    if (error instanceof ApiError) error.silent = true
    return 0
  }
}

/**
 * 管理后台侧栏全量待办角标汇总。
 *
 * <p>严格按当前会话角色取数：审核员只取作品待审与举报待办，管理员额外拉取商城入驻、商品待审、
 * 待裁定售后、结果不明退款与排队提现。任何单项计数故障静默退回 0，不阻塞后台使用。</p>
 */
export function useAdminNavBadges() {
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const { isBackoffice, isAdministrator, sessionKey } = useAuthSession()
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
    const admin = isAdministrator.value
    try {
      const [, content, comments, merchantApplications, products, afterSales, refunds, withdrawals] = await Promise.all([
        reportBadge.refresh(),
        silentCount(() => fetchReviewQueue({ page: 1, size: 1 }, { apiBase, signal: request.signal })),
        silentCount(() => fetchModerationComments({ status: 'pending', page: 1, size: 1 }, { apiBase, signal: request.signal })),
        admin
          ? silentCount(() => fetchMerchantApplications({ status: 'PENDING', page: 1, size: 1 }, { apiBase, signal: request.signal }))
          : Promise.resolve(0),
        admin
          ? silentCount(() => fetchAdminProducts({ status: 'IN_REVIEW', page: 1, size: 1 }, { apiBase, signal: request.signal }))
          : Promise.resolve(0),
        admin
          ? silentCount(() => fetchAdminAfterSales({ status: 'ESCALATED', page: 1, size: 1 }, { apiBase, signal: request.signal }))
          : Promise.resolve(0),
        admin
          ? silentCount(() => fetchAdminRefunds({ status: 'UNKNOWN', page: 1, size: 1 }, { apiBase, signal: request.signal }))
          : Promise.resolve(0),
        admin
          ? silentCount(() => fetchAdminWithdrawals({ status: 'REQUESTED', page: 1, size: 1 }, { apiBase, signal: request.signal }))
          : Promise.resolve(0)
      ])
      if (!request.current()) return
      counts.value = { content, comments, merchantApplications, products, afterSales, refunds, withdrawals }
      fetchedAt.value = Date.now()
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

  const badges = computed<Record<string, number>>(() => ({
    [ADMIN_CONTENT_BADGE_KEY]: counts.value.content,
    [ADMIN_COMMENTS_BADGE_KEY]: counts.value.comments,
    [ADMIN_REPORTS_BADGE_KEY]: reportBadge.openTotal.value,
    [ADMIN_MERCHANT_APPLICATIONS_BADGE_KEY]: counts.value.merchantApplications,
    [ADMIN_PRODUCTS_BADGE_KEY]: counts.value.products,
    [ADMIN_AFTER_SALES_BADGE_KEY]: counts.value.afterSales,
    [ADMIN_REFUNDS_BADGE_KEY]: counts.value.refunds,
    [ADMIN_WITHDRAWALS_BADGE_KEY]: counts.value.withdrawals
  }))

  return {
    badges,
    counts: computed(() => counts.value),
    refresh,
    ensureLoaded,
    refreshIfStale
  }
}
