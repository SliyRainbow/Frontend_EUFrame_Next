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
import { resolveErrorMessage } from '../../utils/error-message'
import { ApiProblemCode } from '../../services/api-problem-code'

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

/**
 * 会话结束（刷新令牌被拒）：清掉本地登录态，提示一次「登录已过期」。
 *
 * 由刷新协调器在发现时调用（plugins/auth-refresh.client.ts 的 onSessionInvalid），不放在各个请求的错误里：
 * 等这次刷新的请求可能有好几个；而且轮到它们的错误时本地登录态已经清掉，再凭「现在是不是游客」判断，
 * 就会把过期说成「请先登录」。
 */
export function announceSessionEnded(deps: Pick<ErrorDispatchDeps, 'feedback' | 'logout' | 't'>): void {
  deps.logout()
  deps.feedback.warning({ title: deps.t('feedback.loginExpired') })
}

export function dispatchHttpError(error: ApiError, deps: ErrorDispatchDeps): void {
  const { feedback, isAuthenticated, logout, goToAuthPage, t } = deps

  // auth.refresh_rejected（B6）：刷新令牌被拒（无效/已撤销/盗用后 family 撤销）。会话结束已由协调器清理并提示过
  // （announceSessionEnded），这里不再重复；会话在刷新途中换了人时协调器不清理，这里更不能替新会话登出。
  if (error.code === ApiProblemCode.REFRESH_REJECTED) return
  // auth.access_expired（B6）：access 过期且没能续上。刷新被拒时本地登录态已由协调器清掉、也提示过；
  // 本地还登录着，说明会话没有结束（比如刷新成功后重放仍是 auth.access_expired），才由这里提示。
  if (error.code === ApiProblemCode.ACCESS_EXPIRED) {
    if (isAuthenticated.value && !error.silent) feedback.warning({ title: t('feedback.loginExpired') })
    return
  }

  // 401：登录态过期 / 未登录请求受限。
  // 已登录态先清除 session（防止后续接口继续踩 401），再决定要不要弹 UI；
  // silent 标志由调用方在 catch 里设置——通常是登录弹窗自身已经显示了内联错误。
  if (error.code === 'auth.invalid_credentials' || error.code === 'auth.account_disabled') {
    if (!error.silent) feedback.error(resolveErrorMessage(error, t, 'feedback.error.default'))
    return
  }

  if (error.status === 401) {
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

  // content.rating_restricted：内容分级受限 —— 详情页自己渲染引导界面（登录 / 申请通行证），全局不再弹 toast。
  if (error.code === ApiProblemCode.RATING_RESTRICTED) return

  if (error.status === 403) {
    feedback.error({ title: t('feedback.forbidden') })
    return
  }
  if (error.status === 429) {
    feedback.warning({ title: resolveErrorMessage(error, t, 'feedback.rateLimited') })
    return
  }
  if (error.status === 0) {
    feedback.error({ title: t('feedback.network') })
    return
  }
  if (error.status >= 500) {
    feedback.error({ title: t('feedback.serverError') })
    return
  }
  // 其它业务错误：后端具体文案 > messageKey 译文 > 通用兜底
  feedback.error(resolveErrorMessage(error, t, 'feedback.error.default'))
}
