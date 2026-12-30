/**
 * 应用反馈入口，将成功、错误、警告和信息映射到统一 Toast 样式及本地化文案。
 */
import { useNuxtApp } from '#imports'
import { useToast, type Md3ToastAction } from './useToast'
import { ApiError } from '../../services/http'
import { resolveErrorMessage } from '../../utils/errorMessage'

type ToastInput = string | Error | { title?: string; description?: string; action?: Md3ToastAction } | null | undefined

interface NormalizedToast {
  title: string
  description?: string
  action?: Md3ToastAction
}

interface FeedbackApi {
  success(input?: ToastInput): void
  error(input?: ToastInput): void
  warning(input?: ToastInput): void
  info(input?: ToastInput): void
}

interface I18nLike {
  t(key: string, values?: Record<string, unknown>): string
}

const COLORS = {
  success: 'success',
  error: 'error',
  warning: 'warning',
  info: 'primary'
} as const

const ICONS = {
  success: 'i-lucide-check-circle-2',
  error: 'i-lucide-alert-circle',
  warning: 'i-lucide-alert-triangle',
  info: 'i-lucide-info'
} as const

type Variant = keyof typeof COLORS

function normalize(variant: Variant, input: ToastInput, fallbackTitle: string): NormalizedToast {
  if (input == null) return { title: fallbackTitle }
  if (typeof input === 'string') {
    // 业务最常见用法：feedback.success('已收藏')。把这条消息当 description，
    // 让 title 走语义化的"操作成功"——视觉上 title 加粗 + description 灰字，层级更清晰。
    return variant === 'error' || variant === 'warning'
      ? { title: input }                              // 错误 / 警告：消息本身放 title 更醒目
      : { title: fallbackTitle, description: input }  // 成功 / 信息：消息当辅助文字
  }
  if (input instanceof Error) {
    const msg = input.message?.trim()
    return msg ? { title: msg } : { title: fallbackTitle }
  }
  const title = input.title?.trim()
  const description = input.description?.trim()
  const action = input.action
  if (!title && !description) return { title: fallbackTitle, ...(action ? { action } : {}) }
  return {
    title: title || fallbackTitle,
    ...(description ? { description } : {}),
    ...(action ? { action } : {})
  }
}

export function useFeedback(): FeedbackApi {
  const toast = useToast()
  /**
   * 从 Nuxt 实例读取全局翻译器，支持组件和插件等调用上下文。
   */
  const nuxtApp = useNuxtApp() as { $i18n?: I18nLike }
  const i18n: I18nLike = nuxtApp.$i18n ?? { t: (key: string) => key }

  function dispatch(variant: Variant, input: ToastInput) {
    const fallback = i18n.t(`feedback.${variant}.default`)
    if (input instanceof ApiError) {
      // 后端具体文案 > messageKey 译文 > 通用兜底，统一走同一套优先级
      input = resolveErrorMessage(input, i18n.t, `feedback.${variant}.default`)
    }
    const { title, description, action } = normalize(variant, input, fallback)
    toast.add({
      title,
      ...(description ? { description } : {}),
      ...(action ? { action } : {}),
      color: COLORS[variant],
      icon: ICONS[variant]
    })
  }

  return {
    success: (input) => dispatch('success', input),
    error: (input) => dispatch('error', input),
    warning: (input) => dispatch('warning', input),
    info: (input) => dispatch('info', input)
  }
}
