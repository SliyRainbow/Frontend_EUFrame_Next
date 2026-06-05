/**
 * 全局 HTTP 错误处理插件。
 *
 * 在客户端启动时注册 service 层的 errorHook，把所有 ApiError 路由到统一的反馈出口。
 * 真正的分发规则在 [httpErrorDispatch](../composables/ui/httpErrorDispatch.ts) 里——
 * 这里只做"接线"。
 *
 * 关键约束：
 * 1. plugin 顶层 setup 里不要调 useI18n() —— @nuxtjs/i18n 的 useI18n 必须在
 *    Vue setup 里调，否则抛 "Must be called at the top of a setup function"。
 *    我们走 useNuxtApp().$i18n，这是 i18n 模块注入的全局 composer，plugin 里可用。
 * 2. errorHook 是从 unwrap()（fetch 回调）里同步触发的，可能脱离 Nuxt context；
 *    用 nuxtApp.runWithContext 包一层，让回调里的 useFeedback / useState 能正常解析。
 *
 * 静默逃生口：调用方在 catch 里 form 内联展示了错误后，在抛出前把 err.silent 置为 true，
 * 规则会跳过 toast，避免内联文案 + toast 双重提示。
 *
 * 不在这里 redirect /login：登录是个全局弹窗（useAuthDialog）而非独立页面。
 */
import { registerHttpErrorHook } from '../services/http'
import { useAuthSession } from '../composables/auth/useAuthSession'
import { useAuthDialog } from '../composables/auth/useAuthDialog'
import { useFeedback } from '../composables/ui/useFeedback'
import { dispatchHttpError } from '../composables/ui/httpErrorDispatch'

export default defineNuxtPlugin((nuxtApp) => {
  registerHttpErrorHook((error) => {
    nuxtApp.runWithContext(() => {
      const { logout, isAuthenticated } = useAuthSession()
      const { openAuthDialog } = useAuthDialog()
      const feedback = useFeedback()
      const i18n = (nuxtApp as { $i18n?: { t: (key: string) => string } }).$i18n
      const t = i18n?.t.bind(i18n) ?? ((key: string) => key)

      dispatchHttpError(error, { feedback, isAuthenticated, logout, openAuthDialog, t })
    })
  })
})
