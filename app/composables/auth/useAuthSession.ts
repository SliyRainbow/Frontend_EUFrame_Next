import { computed, getCurrentInstance } from 'vue'
import { useRuntimeConfig, useState } from '#imports'
import type { AuthUserDTO, LoginRequestDTO, PasswordResetRequestDTO, RegisterRequestDTO } from '../../services/auth/auth-service'
import { fetchCurrentSession, fetchWebSocketTicket, loginWithPassword, logoutSession, registerAccount, requestPasswordReset } from '../../services/auth/auth-service'

/**
 * 鉴权会话单例。
 *
 * 鉴权方式：HttpOnly cookie（euframe_token）。
 * - REST：浏览器把 cookie 自动带到后端，前端代码完全读不到 token。
 *   这是抵御 XSS 的关键——即使页面被注入恶意 JS，也偷不走持久令牌。
 * - WebSocket：STOMP 子协议无法读 HttpOnly cookie，前端在连 WS 前调
 *   /api/auth/ws-ticket 拿一张 5 分钟有效的"票"，仅作 WS 鉴权用。短期票泄露风险有限。
 *
 * 状态存储：Nuxt useState
 *   - per-request 隔离：每个 SSR 请求拿到独立的 state，多用户并发时不会串台。
 *   - 自动 hydration：SSR 写入的 user 序列化到 payload，client 端继承同一份引用。
 *   - 注意：每次 useAuthSession() 调用都会调一次 useState；同 key 后续调用拿的是已存在的 ref。
 *
 * SSR 协作：
 * - 入口插件 [auth-session.ts](../plugins/auth-session.ts) 在 SSR 阶段调 /api/users/me。
 *   由 nuxt routeRules 反向代理到真正的后端，保证前后端同源、cookie 自然在。
 */

export const AUTH_SESSION_STORAGE_KEY = 'euframe_auth_session'

type LogoutHook = () => void
const logoutHooks: Set<LogoutHook> = new Set()

export function registerLogoutHook(hook: LogoutHook): () => void {
  logoutHooks.add(hook)
  return () => logoutHooks.delete(hook)
}

function notifyLogoutHooks() {
  for (const hook of logoutHooks) {
    try { hook() } catch { /* hook 自身故障不要阻断登出主流程 */ }
  }
}

export function useAuthSession() {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  // useState 让每个 SSR 请求拿独立 state；同一 request scope 多次调用拿同一份 ref。
  // 客户端单实例（整个 SPA 共享一份）——这点跟模块级 ref 表现一致。
  const currentUser = useState<AuthUserDTO | null>('auth-session-user', () => null)
  const authToken = useState<string | null>('auth-session-token', () => null)
  const isAuthenticated = computed(() => currentUser.value !== null)
  /**
   * 后台访问分为 ADMIN 管理员与 EDITOR 审核员。
   * 仅作为前端导航/守卫的乐观判断，敏感操作仍由后端鉴权兜底。
   */
  const isBackoffice = computed(() => {
    const role = currentUser.value?.role ?? ''
    return role === 'ADMIN' || role === 'EDITOR'
  })
  const isAdmin = computed(() => currentUser.value?.role === 'ADMIN')
  const isAdministrator = isAdmin

  async function fetchSession(): Promise<AuthUserDTO | null> {
    try {
      const user = await fetchCurrentSession({ apiBase })
      currentUser.value = user
      return user
    } catch {
      currentUser.value = null
      return null
    }
  }

  /**
   * 登录/注册响应不带 role 等扩展字段，调用一次 /api/users/me 把缺失的部分 merge 回来。
   * 与 fetchSession() 不同：本函数只在拉到合法 user 时才覆盖，失败/空响应保留原状态，
   * 避免因 /me 抖动把刚登录成功的 user 抹回 null。
   */
  async function refreshUserFromServer() {
    try {
      const fresh = await fetchCurrentSession({ apiBase })
      if (fresh) currentUser.value = fresh
    } catch {
      // 保留登录响应里的轻量 user，等下一次主动调用再补
    }
  }

  async function login(payload: LoginRequestDTO) {
    const session = await loginWithPassword(payload, { apiBase })
    currentUser.value = session.user
    // authToken 仅承载短期 WS ticket；浏览器登录响应不再含长期 JWT。
    authToken.value = null
    // 登录响应缺少 role 等扩展字段，再调一次 /me 把权威 profile 拉回来。
    // 失败/空响应只是不刷新，不会抹掉刚登录成功的 user。
    await refreshUserFromServer()
    return session.user
  }

  async function register(payload: RegisterRequestDTO) {
    const session = await registerAccount(payload, { apiBase })
    currentUser.value = session.user
    // authToken 仅承载短期 WS ticket；浏览器登录响应不再含长期 JWT。
    authToken.value = null
    await refreshUserFromServer()
    return session.user
  }

  async function resetPassword(payload: PasswordResetRequestDTO) {
    return requestPasswordReset(payload, { apiBase })
  }

  async function logout() {
    try {
      await logoutSession({ apiBase })
    } catch {
      // 后端清 cookie 失败不阻断前端登出
    }
    currentUser.value = null
    authToken.value = null
    cleanupLegacyStorage()
    notifyLogoutHooks()
  }

  /**
   * WS 连接前调一次：从后端拿 5 分钟有效的 ticket，写进 authToken。
   * - 已经有未过期的 token？为简单起见仍然 refresh 一次（开销小）。
   * - 拿不到 ticket（未登录 / 网络异常）→ 清空旧 ticket，避免重用过期票据。
   * 返回值同时是 ticket，方便调用方一次性拿到。
   */
  async function ensureWebSocketTicket(): Promise<string | null> {
    if (!isAuthenticated.value) return null
    const ticket = await fetchWebSocketTicket({ apiBase })
    authToken.value = ticket
    return ticket
  }

  if (getCurrentInstance()) {
    // 留空：currentUser 已经由 SSR 预填或登录响应填入
  }

  return {
    currentUser,
    authToken,
    isAuthenticated,
    isBackoffice,
    isAdmin,
    isAdministrator,
    fetchSession,
    ensureWebSocketTicket,
    login,
    register,
    resetPassword,
    logout,
    /** @deprecated 保留 no-op 兼容老调用方 */
    hydrate: () => { /* no-op */ }
  }
}

function cleanupLegacyStorage() {
  if (typeof window === 'undefined') return
  try { window.localStorage.removeItem(AUTH_SESSION_STORAGE_KEY) } catch { /* ignore */ }
}
