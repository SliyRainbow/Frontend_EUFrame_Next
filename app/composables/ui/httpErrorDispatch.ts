/**
 * HTTP 错误 → 反馈分发器（纯函数，便于单测）。
 *
 * 由 plugins/http-errors.client.ts 在 client boot 时注入依赖（feedback / authSession /
 * auth page / i18n.t，只负责按 code 选择反馈分支。
 *
 * 抽出来的好处：
 * 1. plugin 只剩"接线"逻辑，分发规则单测时不必跑整个 Nuxt 启动流程；
 * 2. 规则演进时（新增 code、改文案）只动这个文件，plugin 文件不动；
 * 3. 多端复用：将来如果有 SSR 错误页 / 工具页面也要复用同一规则，只 import 这个 dispatch。
 */
import type { ApiError } from '../../services/http'

export interface FeedbackLike {
  success(input?: unknown): void
  error(input?: unknown): void
  warning(input?: unknown): void
  info(input?: unknown): void
}

export interface ErrorDispatchDeps {
  feedback: FeedbackLike
  isAuthenticated: { value: boolean }
  logout: () => void
  goToAuthPage: (mode?: 'login' | 'register' | 'forgot-password') => unknown
  /** i18n.t —— 只用于查 fallback 文案 */
  t: (key: string) => string
}

export function dispatchHttpError(error: ApiError, deps: ErrorDispatchDeps): void {
  const { feedback, isAuthenticated, logout, goToAuthPage, t } = deps

  // 40101（B6）：access 过期信号。刷新协调器负责"单飞刷新 + 重放"，
  // 走到这里说明刷新未能完成（如 SSR / 未注册）；与 401 同样处理但不算会话失效。
  if (error.code === 40101) {
    if (!error.silent) feedback.warning({ title: t('feedback.loginExpired') })
    return
  }
  // 40102（B6）：刷新令牌被拒（无效/已撤销/盗用后 family 撤销）。
  // 会话已不可恢复：清空本地会话并引导重新登录。
  if (error.code === 40102) {
    if (isAuthenticated.value) {
      logout()
      if (!error.silent) {
        feedback.warning({ title: t('feedback.loginExpired') })
        void goToAuthPage('login')
      }
    } else if (!error.silent) {
      feedback.warning({ title: t('feedback.loginRequired') })
    }
    return
  }

  // 401：登录态过期 / 未登录请求受限。
  // 已登录态先清除 session（防止后续接口继续踩 401），再决定要不要弹 UI；
  // silent 标志由调用方在 catch 里设置——通常是登录弹窗自身已经显示了内联错误。
  if (error.code === 401) {
    const wasAuthed = isAuthenticated.value
    if (wasAuthed) {
      logout()
      if (!error.silent) {
        feedback.warning({ title: t('feedback.loginExpired') })
        void goToAuthPage('login')
      }
    } else if (!error.silent) {
      feedback.warning({ title: t('feedback.loginRequired') })
    }
    return
  }

  if (error.silent) return

  // 40331：内容分级受限 —— 详情页自己渲染引导界面（登录 / 申请通行证），全局不再弹 toast。
  if (error.code === 40331) return

  if (error.code === 403) {
    feedback.error({ title: t('feedback.forbidden') })
    return
  }
  if (error.code === 429) {
    feedback.warning({ title: error.message || t('feedback.rateLimited') })
    return
  }
  if (error.code === 0) {
    feedback.error({ title: t('feedback.network') })
    return
  }
  if (error.code >= 500) {
    feedback.error({ title: t('feedback.serverError') })
    return
  }
  // 其它业务错误：直接显示后端透传的 message
  feedback.error(error.message)
}
