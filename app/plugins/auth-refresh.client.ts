/**
 * 客户端会话刷新接线（B6）：把刷新协调器注册进 http 层。
 *
 * - 协调器状态（在途请求、刷新代次）挂在当前 Nuxt 应用实例上，SSR 请求隔离；
 * - onSessionInvalid 复用 useAuthSession().logout（丢弃本地会话并清 cookie），
 *   刷新被拒意味着刷新令牌无效或 family 被盗用撤销，唯一出路是重新登录；
 * - SSR 不注册：服务端渲染对同一请求只打一次后端，40101 直接按未登录处理。
 */
import { useRuntimeConfig } from '#imports'
import { registerRequestReplayer } from '../services/http'
import { createRefreshCoordinator, type RefreshScope } from '../services/auth/refresh-coordinator'
import { refreshSession } from '../services/auth/auth-service'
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

  registerRequestReplayer((request) => coordinator.withRefresh(request as () => Promise<unknown>) as Promise<never>)
})
