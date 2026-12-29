/**
 * 账户治理中心状态管理：我的举报（分页 + 状态筛选）与我的处罚及申诉提交。
 *
 * 采用 useRequestScope(sessionKey) 隔离会话切换与并发请求，避免慢响应覆盖新筛选或新账号的数据。
 */
import { computed, ref, watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import {
  fetchMyReports,
  type MyReportItem,
  type ReportStatus
} from '../../features/moderation/api/reports'
import {
  fetchMySanctions,
  submitSanctionAppeal,
  type MyAppealItem,
  type MySanctionItem
} from '../../features/moderation/api/sanctions'

export type ReportStatusFilter = '' | ReportStatus

const REPORTS_PAGE_SIZE = 20

export function useAccountModeration() {
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const { sessionKey } = useAuthSession()

  const reportReads = useRequestScope(sessionKey)
  const sanctionReads = useRequestScope(sessionKey)
  const appealWrites = useRequestScope(sessionKey)

  const reports = ref<MyReportItem[]>([])
  const reportStatus = ref<ReportStatusFilter>('')
  const reportPage = ref(1)
  const reportTotalPages = ref(0)
  const reportTotalElements = ref(0)
  const reportsLoaded = ref(false)
  const reportsPending = ref(false)
  const reportsError = ref<unknown>(null)

  const sanctions = ref<MySanctionItem[]>([])
  const sanctionsLoaded = ref(false)
  const sanctionsPending = ref(false)
  const sanctionsError = ref<unknown>(null)
  const appealSubmitting = ref(false)

  watch(sessionKey, () => {
    reports.value = []
    reportStatus.value = ''
    reportPage.value = 1
    reportTotalPages.value = 0
    reportTotalElements.value = 0
    reportsLoaded.value = false
    reportsPending.value = false
    reportsError.value = null

    sanctions.value = []
    sanctionsLoaded.value = false
    sanctionsPending.value = false
    sanctionsError.value = null
    appealSubmitting.value = false
  }, { flush: 'sync' })

  async function loadReports(page = reportPage.value) {
    const targetPage = Math.max(1, page)
    const request = reportReads.begin(true)
    reportsPending.value = true
    reportsError.value = null
    try {
      const result = await fetchMyReports(
        { status: reportStatus.value || undefined, page: targetPage, size: REPORTS_PAGE_SIZE },
        { apiBase, signal: request.signal }
      )
      if (!request.current()) return
      reports.value = result.content
      reportPage.value = targetPage
      reportTotalPages.value = result.totalPages
      reportTotalElements.value = result.totalElements
      reportsLoaded.value = true
    } catch (error) {
      if (request.current()) {
        reportsError.value = error
      }
    } finally {
      if (request.current()) {
        reportsPending.value = false
      }
      request.finish()
    }
  }

  async function setReportStatus(status: ReportStatusFilter) {
    if (reportStatus.value === status && reportsLoaded.value && !reportsError.value) return
    reportStatus.value = status
    await loadReports(1)
  }

  async function goToReportPage(page: number) {
    if (page < 1) return
    if (reportTotalPages.value > 0 && page > reportTotalPages.value) return
    await loadReports(page)
  }

  async function loadSanctions(force = false) {
    if (sanctionsPending.value || (sanctionsLoaded.value && !force)) return
    const request = sanctionReads.begin(true)
    sanctionsPending.value = true
    sanctionsError.value = null
    try {
      const list = await fetchMySanctions({ limit: 50 }, { apiBase, signal: request.signal })
      if (!request.current()) return
      sanctions.value = list
      sanctionsLoaded.value = true
    } catch (error) {
      if (request.current()) {
        sanctionsError.value = error
      }
    } finally {
      if (request.current()) {
        sanctionsPending.value = false
      }
      request.finish()
    }
  }

  async function submitAppeal(sanctionId: string, reason: string): Promise<MyAppealItem | null> {
    const trimmed = reason.trim()
    if (!trimmed || appealSubmitting.value) return null
    const request = appealWrites.begin()
    appealSubmitting.value = true
    try {
      const appeal = await submitSanctionAppeal(sanctionId, { reason: trimmed }, { apiBase, signal: request.signal })
      if (!request.current()) return null
      sanctions.value = sanctions.value.map(item =>
        item.id === sanctionId
          ? {
              ...item,
              latestAppealStatus: appeal.status,
              latestAppeal: {
                id: appeal.id,
                status: appeal.status,
                reason: appeal.reason,
                reviewNote: appeal.reviewNote,
                createdAt: appeal.createdAt,
                reviewedAt: appeal.reviewedAt
              }
            }
          : item
      )
      return appeal
    } finally {
      if (request.current()) {
        appealSubmitting.value = false
      }
      request.finish()
    }
  }

  return {
    reports: computed(() => reports.value),
    reportStatus: computed(() => reportStatus.value),
    reportPage: computed(() => reportPage.value),
    reportTotalPages: computed(() => reportTotalPages.value),
    reportTotalElements: computed(() => reportTotalElements.value),
    reportsLoaded: computed(() => reportsLoaded.value),
    reportsPending: computed(() => reportsPending.value),
    reportsError: computed(() => reportsError.value),
    sanctions: computed(() => sanctions.value),
    sanctionsLoaded: computed(() => sanctionsLoaded.value),
    sanctionsPending: computed(() => sanctionsPending.value),
    sanctionsError: computed(() => sanctionsError.value),
    appealSubmitting: computed(() => appealSubmitting.value),
    loadReports,
    setReportStatus,
    goToReportPage,
    loadSanctions,
    submitAppeal
  }
}
