/**
 * B6 boot 恢复判定：SSR 渲染匿名但浏览器仍有刷新会话时，
 * 客户端启动先静默刷新再取会话，导航栏等状态恢复为已登录。
 */

/** 后端 AuthController.SESSION_HINT_COOKIE_NAME 的同名契约。 */
export const SESSION_HINT_COOKIE = 'euframe_session_hint'

/** 后端 JwtAuthenticationFilter.AUTH_COOKIE_NAME 的同名契约：HttpOnly，浏览器脚本读不到，服务端渲染看得见。 */
export const ACCESS_COOKIE = 'euframe_token'

/**
 * 服务端渲染要不要替这个请求问 /api/v1/me/profile（纯函数，单测锁定）：带着访问令牌 cookie 才问。
 * 游客不问；访问令牌已过期、被浏览器丢掉的也不问——服务端没法刷新，照样按未登录渲染，
 * 由浏览器启动后凭提示 cookie 刷新恢复（见 shouldAttemptBootRefresh）。
 */
export function carriesAccessCookie(cookieHeader: string | undefined): boolean {
  return hasCookie(cookieHeader ?? '', ACCESS_COOKIE)
}

/**
 * 服务端渲染识别请求是否携带会话存在性提示 cookie（纯函数，单测锁定）：
 * 当访问令牌缺席或已过期而提示 cookie 仍在时，标记客户端即将执行静默续期，避免先下发即将被推翻的游客推荐流。
 */
export function carriesSessionHintCookie(cookieHeader: string | undefined): boolean {
  return hasCookie(cookieHeader ?? '', SESSION_HINT_COOKIE)
}

/** 有提示 cookie 且当前无用户才尝试恢复（纯函数，单测锁定）。 */
export function shouldAttemptBootRefresh(hasSessionHint: boolean, currentUser: unknown): boolean {
  return hasSessionHint && currentUser == null
}

/**
 * 切回标签页、或别的标签页登录退出之后，要不要向服务器核对会话（纯函数，单测锁定）。
 * 这个标签页有用户（可能已在别处退出），或浏览器里有提示 cookie（可能已在别处登录）才核对；
 * 两样都没有就是游客，没有会话可核对——别的标签页登录时会写下提示 cookie，到那时再核对不迟。
 */
export function shouldSynchronizeSession(hasSessionHint: boolean, currentUser: unknown): boolean {
  return hasSessionHint || currentUser != null
}

export function hasSessionHintCookie(): boolean {
  if (typeof document === 'undefined') return false
  return hasCookie(document.cookie, SESSION_HINT_COOKIE)
}

function hasCookie(cookieHeader: string, name: string): boolean {
  return cookieHeader
    .split(';')
    .some(part => part.trim().startsWith(name + '=') && part.trim().length > name.length + 1)
}
