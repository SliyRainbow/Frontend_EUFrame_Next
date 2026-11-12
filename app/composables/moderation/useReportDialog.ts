import { computed, ref } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useAuthDialog } from '../auth/useAuthDialog'
import { useFeedback } from '../ui/useFeedback'
import { submitReport, type ReportReason, type ReportTargetType } from '../../features/moderation/api/reports'

export interface ReportTargetRef {
  targetType: ReportTargetType
  targetId: string
  /** 弹窗里展示的一句话，让用户确认举报的是哪一条；可选。 */
  label?: string
}

/**
 * 举报弹窗状态与提交。
 *
 * 作品页、帖子页、评论区、个人主页都要一套"点举报 → 选原因 → 提交"的流程，
 * 差别只在 targetType/targetId，所以收敛到这里，页面只管把目标传进来。
 * 未登录时直接打开登录弹窗——后端也会拦，但先在前端给出明确去向。
 */
export function useReportDialog() {
  const { t } = useI18n()
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  const { isAuthenticated } = useAuthSession()
  const { openAuthDialog } = useAuthDialog()
  const feedback = useFeedback()

  const target = ref<ReportTargetRef | null>(null)
  const submitting = ref(false)

  const isOpen = computed(() => target.value !== null)
  const label = computed(() => target.value?.label ?? '')

  function open(next: ReportTargetRef) {
    if (!isAuthenticated.value) {
      openAuthDialog('login')
      return
    }
    target.value = next
  }

  function close() {
    target.value = null
  }

  async function submit(payload: { reason: ReportReason, detail: string }) {
    const current = target.value
    if (!current || submitting.value) return
    submitting.value = true
    try {
      await submitReport(
        { targetType: current.targetType, targetId: current.targetId },
        payload,
        { apiBase }
      )
      feedback.success({ title: t('report.success') })
      target.value = null
    } catch {
      // ApiError 已由全局 http-errors 插件 toast
    } finally {
      submitting.value = false
    }
  }

  return { target, isOpen, label, submitting, open, close, submit }
}
