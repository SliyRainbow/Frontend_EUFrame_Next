/**
 * 管理端统一错误处理助手：同步标记 ApiError 为 silent 避免全局 http-errors 插件重复弹错，
 * 并通过反馈系统展示错误详情或本地化兜底文案。
 */
import { useI18n } from '#imports'
import { useFeedback } from '../ui/useFeedback'
import { ApiError } from '../../services/http'

export function useAdminErrorHandler(defaultFallbackKey = 'admin.common.operationFailed') {
  const { t } = useI18n()
  const feedback = useFeedback()

  return (error: unknown, fallbackKey?: string): void => {
    if (error instanceof ApiError) error.silent = true
    feedback.error(error instanceof Error ? error : t(fallbackKey ?? defaultFallbackKey))
  }
}
