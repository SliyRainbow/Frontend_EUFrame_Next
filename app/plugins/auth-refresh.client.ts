/**
 * 客户端会话刷新接线（B6）：把刷新协调器注册进 http 层，并在启动时
 * 恢复"SSR 渲染为匿名但浏览器仍有刷新会话"的登录态。
 *
 * - 协调器状态（在途请求、刷新代次）挂在当前 Nuxt 应用实例上，SSR 请求隔离；
 * - onSessionInvalid 复用 useAuthSession().logout（丢弃本地会话并清 cookie），
 *   刷新被拒意味着刷新令牌无效或 family 被盗用撤销，唯一出路是重新登录；
 * - boot 恢复：access 过期时 SSR 必然渲染匿名（服务端无刷新能力），但非
 *   HttpOnly 的 euframe_session_hint 标记"浏览器里还有刷新会话"——据此先
 *   静默刷新再取一次会话，导航栏等 SSR 状态随即恢复为已登录；
 * - SSR 不注册任何东西：服务端渲染对同一请求只打一次后端。
 */
import { useRuntimeConfig } from '#imports'
import { registerRequestReplayer } from '../services/http'
import { createRefreshCoordinator, type RefreshScope } from '../services/auth/refresh-coordinator'
import { refreshSession } from '../services/auth/auth-service'
import { hasSessionHintCookie, shouldAttemptBootRefresh } from '../services/auth/boot-refresh'
import { useAuthSession } from '../composables/auth/useAuthSession'

const REFRESH_SCOPE_KEY = Symbol.for('euframe.auth-refresh.scope')

export default defineNuxtPlugin((nuxtApp) => {
  if (import.meta.server) return

  const existing = (nuxtApp as unknown as { [key: symbol]: RefreshScope | undefined })[REFRESH_SCOPE_KEY]
  const scope: RefreshScope = existing ?? {}
  ;(nuxtApp as unknown as { [key: symbol]: RefreshScope | undefined })[REFRESH_SCOPE_KEY] = scope

  const apiBase = useRuntimeConfig().public.apiBase as string | undefined

  const coordinator = createRefreshCoordinator(scope, {
    refresh: () => refreshSession({ apiBase }),
    onSessionInvalid: () => {
      nuxtApp.runWithContext(() => {
        const { logout } = useAuthSession()
        void logout()
      })
    }
  })

  registerRequestReplayer((request) => coordinator.withRefresh(request))

  nuxtApp.runWithContext(() => {
    const session = useAuthSession()
    if (!shouldAttemptBootRefresh(hasSessionHintCookie(), session.currentUser.value)) return
    void coordinator.refreshOnce().then((outcome) => {
      if (outcome !== 'refreshed') return
      nuxtApp.runWithContext(() => {
        void session.fetchSession()
      })
    })
  })
})
