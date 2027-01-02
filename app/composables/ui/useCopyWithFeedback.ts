/**
 * 统一的剪贴板复制与 Toast 反馈入口。
 *
 * 封装空文本与剪贴板 API 守卫、异步写入异常捕获，以及可选的请求有效性检查（避免弹窗切换或页面离开后弹出过期提示）。
 */
import { useFeedback } from './useFeedback'

export type CopyFeedbackMessage = string | { title?: string, description?: string }

export interface CopyWithFeedbackOptions {
  successMessage: CopyFeedbackMessage
  errorMessage?: CopyFeedbackMessage
  isCurrent?: () => boolean
}

export function useCopyWithFeedback() {
  const feedback = useFeedback()

  async function copyText(
    text: string | null | undefined,
    options: CopyWithFeedbackOptions
  ): Promise<boolean> {
    if (!text) return false
    if (typeof navigator === 'undefined' || typeof navigator.clipboard?.writeText !== 'function') {
      if (options.errorMessage && (options.isCurrent?.() ?? true)) {
        feedback.error(options.errorMessage)
      }
      return false
    }
    try {
      await navigator.clipboard.writeText(text)
      if (options.isCurrent?.() ?? true) {
        feedback.success(options.successMessage)
      }
      return true
    } catch {
      if (options.errorMessage && (options.isCurrent?.() ?? true)) {
        feedback.error(options.errorMessage)
      }
      return false
    }
  }

  return { copyText }
}
