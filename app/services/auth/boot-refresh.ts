/**
 * B6 boot 恢复判定：SSR 渲染匿名但浏览器仍有刷新会话时，
 * 客户端启动先静默刷新再取会话，导航栏等状态恢复为已登录。
 */

/** 后端 AuthController.SESSION_HINT_COOKIE_NAME 的同名契约。 */
export const SESSION_HINT_COOKIE = 'euframe_session_hint'

/** 有提示 cookie 且当前无用户才尝试恢复（纯函数，单测锁定）。 */
export function shouldAttemptBootRefresh(hasSessionHint: boolean, currentUser: unknown): boolean {
  return hasSessionHint && currentUser == null
}

export function hasSessionHintCookie(): boolean {
  if (typeof document === 'undefined') return false
  return document.cookie
    .split(';')
    .some(part => part.trim().startsWith(SESSION_HINT_COOKIE + '='))
}
