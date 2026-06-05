/**
 * 全局反馈出口：把 toast 调用收敛在一个 composable 里，
 * 业务方只调 success / error / warning / info 四种语义化方法。
 *
 * 设计原则：
 * - **薄包装**：底层用 @nuxt/ui 的 useToast()，仅做"语义 → color/icon"映射 +
 *   i18n fallback，不再做组件、不引第三方库；模块体积零增量。
 * - **业务零绑定**：方法只接受 { title?, description? }，不暴露 useToast 的全部
 *   原始参数（duration / actions / id 等）。如果将来真的需要进度条 / undo 这种
 *   复杂能力，再开新方法，避免一开始就把 API 撑大。
 * - **后端 message 优先**：error(message) 直接显示后端透传的 ApiError.message；
 *   缺失 message 时才走 i18n fallback "操作失败，请稍后重试"。
 *
 * 用法：
 *   const feedback = useFeedback()
 *   feedback.success('已收藏')
 *   feedback.success({ title: '已签到', description: `+${exp} 经验` })
 *   feedback.error(err)               // 自动取 err.message
 *   feedback.error({ description: '操作失败', title: '收藏失败' })
 */
import { useToast, useNuxtApp } from '#imports'

type ToastInput = string | Error | { title?: string; description?: string } | null | undefined

interface NormalizedToast {
  title: string
  description?: string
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
  if (!title && !description) return { title: fallbackTitle }
  return {
    title: title || fallbackTitle,
    ...(description ? { description } : {})
  }
}

export function useFeedback(): FeedbackApi {
  const toast = useToast()
  // 兼容两种调用上下文：
  // - 在 setup() 里调用：走 #imports 的 useI18n （或测试里的 stub）
  // - 在 plugin / runtime 钩子里调用（无 setup）：useI18n 会抛"Must be called at the top of a setup function"。
  //   退路是 useNuxtApp().$i18n —— Nuxt i18n 模块在 SSR/CSR 都把全局 composer 注入到这个 key。
  const nuxtApp = useNuxtApp() as { $i18n?: I18nLike }
  const i18n: I18nLike = nuxtApp.$i18n ?? { t: (key: string) => key }

  function dispatch(variant: Variant, input: ToastInput) {
    const fallback = i18n.t(`feedback.${variant}.default`)
    const { title, description } = normalize(variant, input, fallback)
    toast.add({
      title,
      ...(description ? { description } : {}),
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
