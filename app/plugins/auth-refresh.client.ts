/**
 * 客户端会话刷新接线（B6）：把刷新协调器注册进 http 层，并在启动时
 * 恢复"SSR 渲染为匿名但浏览器仍有刷新会话"的登录态。
 *
 * - 协调器状态（在途请求、刷新代次）挂在当前 Nuxt 应用实例上，SSR 请求隔离；
 * - onSessionInvalid 丢弃本地会话并提示一次「登录已过期」（announceSessionEnded），
 *   刷新被拒意味着刷新令牌无效或 family 被盗用撤销，唯一出路是重新登录；
 * - boot 恢复：access 过期时 SSR 必然渲染匿名（服务端无刷新能力），但非
 *   HttpOnly 的 euframe_session_hint 标记"浏览器里还有刷新会话"——据此先
 *   静默刷新再取一次会话，导航栏等 SSR 状态随即恢复为已登录；
 * - SSR 不注册任何东西：服务端渲染对同一请求只打一次后端。
 */
import { useRuntimeConfig, useRoute, navigateTo } from '#imports'
import { safeInternalRoute } from '../composables/ui/useSafeUrl'
import { registerRequestReplayer } from '../services/http'
import { createRefreshCoordinator, type RefreshScope } from '../services/auth/refresh-coordinator'
import { hasCurrentAccessSession, refreshSession } from '../services/auth/auth-service'
import { withAutomaticRefreshLock } from '../services/auth/session-mutation-lock'
import { hasSessionHintCookie, shouldAttemptBootRefresh, shouldSynchronizeSession } from '../services/auth/boot-refresh'
import { useAuthSession } from '../composables/auth/useAuthSession'
import { useFeedback } from '../composables/ui/useFeedback'
import { announceSessionEnded } from '../composables/ui/httpErrorDispatch'
import { observeSessionChanges } from '../services/auth/session-events'

const refreshScopes = new WeakMap<object, RefreshScope>()

export default defineNuxtPlugin((nuxtApp) => {
  if (import.meta.server) return

  const existing = refreshScopes.get(nuxtApp)
  const scope: RefreshScope = existing ?? {}
  refreshScopes.set(nuxtApp, scope)

  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const session = useAuthSession()

  const coordinator = createRefreshCoordinator(scope, {
    refresh: () => refreshSession({ apiBase }),
    exclusive: withAutomaticRefreshLock,
    isSessionCurrent: () => hasCurrentAccessSession({ apiBase }, session.currentUser.value?.id),
    sessionKey: () => session.sessionKey.value,
    // 刷新被拒：会话结束，只在这里清理并提示一次，等这次刷新的各个请求不再各自提示（见 announceSessionEnded）
    onSessionInvalid: () => {
      nuxtApp.runWithContext(() => {
        const i18n = (nuxtApp as { $i18n?: { t: (key: string) => string } }).$i18n
        announceSessionEnded({
          feedback: useFeedback(),
          logout: useAuthSession().invalidateSession,
          t: i18n?.t.bind(i18n) ?? ((key: string) => key)
        })
      })
    }
  })

  const unregister = registerRequestReplayer(coordinator.withRefresh)
  // 切回标签页、别的标签页登录或退出时核对会话；游客没有会话可核对，不发请求（见 shouldSynchronizeSession）
  const unobserve = observeSessionChanges(externalChange => nuxtApp.runWithContext(() =>
    shouldSynchronizeSession(hasSessionHintCookie(), session.currentUser.value)
      ? session.synchronizeSession(externalChange)
      : Promise.resolve(null)))
  if (import.meta.hot) import.meta.hot.dispose(() => { unregister(); coordinator.close(); unobserve() })

  nuxtApp.runWithContext(() => {
    if (!shouldAttemptBootRefresh(hasSessionHintCookie(), session.currentUser.value)) return
    void coordinator.refreshOnce().then(async (outcome) => {
      if (outcome !== 'refreshed') return
      const restored = await nuxtApp.runWithContext(() => session.fetchSession())
      if (!restored) return
      await nuxtApp.runWithContext(() => {
        const route = useRoute()
        const target = typeof route.query.redirect === 'string' ? safeInternalRoute(route.query.redirect) : ''
        // SSR may have redirected a protected page before browser-only refresh ran.
        if (route.path === '/auth/login' && target) return navigateTo(target, { replace: true })
      })
    }).catch(() => { /* Keep anonymous SSR state on transport failure; later requests may retry. */ })
  })
})
