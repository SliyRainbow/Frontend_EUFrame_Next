/**
 * 注册客户端刷新协调器，并恢复仍持有刷新会话的浏览器登录状态。
 *
 * 协调状态归当前 Nuxt 实例；刷新拒绝时清理本地会话并提示，服务端渲染不执行刷新。
 */
import { useRuntimeConfig, useRoute, navigateTo } from '#imports'
import { safeInternalRoute } from '../utils/safeUrl'
import { registerRequestReplayer } from '../services/http'
import { createRefreshCoordinator, type RefreshScope } from '../services/auth/refreshCoordinator'
import { hasCurrentAccessSession, refreshSession } from '../services/auth/authService'
import { withAutomaticRefreshLock } from '../services/auth/sessionMutationLock'
import { hasSessionHintCookie, shouldAttemptBootRefresh, shouldSynchronizeSession } from '../services/auth/bootRefresh'
import { useAuthDialog } from '../composables/auth/useAuthDialog'
import { useAuthSession } from '../composables/auth/useAuthSession'
import { useFeedback } from '../composables/ui/useFeedback'
import { announceSessionEnded } from '../services/httpErrorDispatch'
import { observeSessionChanges } from '../services/auth/sessionEvents'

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
    if (!shouldAttemptBootRefresh(hasSessionHintCookie(), session.currentUser.value)) {
      session.bootRefreshPending.value = false
      return
    }
    // 同步对齐 SSR 的 bootRefreshPending 状态，将真实续期与会话写回延后至 app:suspense:resolve（异步布局与页面水合全部落定）后单次执行，
    // 防止本地/快网环境下续期在 AsyncComponentWrapper / Suspense 水合中途返回而改写 currentUser 导致 Hydration Mismatch。
    session.bootRefreshPending.value = true
    let bootRefreshStarted = false
    nuxtApp.hook('app:suspense:resolve', () => {
      if (bootRefreshStarted) return
      bootRefreshStarted = true
      void coordinator.refreshOnce().then(async (outcome) => {
        if (outcome !== 'refreshed') return
        const restored = await nuxtApp.runWithContext(() => session.fetchSession())
        if (!restored) return
        await nuxtApp.runWithContext(() => {
          const route = useRoute()
          const { authDialog, closeAuthDialog, hasRouteAuthQuery } = useAuthDialog()
          const pendingRedirect = authDialog.value.open
            ? safeInternalRoute(authDialog.value.redirect)
            : (hasRouteAuthQuery(route.query) && typeof route.query.redirect === 'string'
                ? safeInternalRoute(route.query.redirect)
                : '')
          closeAuthDialog()
          // 恢复会话后回到首屏因访问 Cookie 过期而被暂存的受保护目标路由，并清理一次性认证查询参数。
          if (pendingRedirect && pendingRedirect !== route.fullPath) {
            return navigateTo(pendingRedirect, { replace: true })
          }
          if (hasRouteAuthQuery(route.query)) {
            return navigateTo(route.path || '/', { replace: true })
          }
        })
      }).catch(() => {
        /* Keep anonymous SSR state on transport failure; later requests may retry. */
      }).finally(() => {
        session.bootRefreshPending.value = false
      })
    })
  })
})
