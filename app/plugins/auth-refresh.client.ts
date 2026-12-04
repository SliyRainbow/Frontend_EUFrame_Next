/**
 * 注册客户端刷新协调器，并恢复仍持有刷新会话的浏览器登录状态。
 *
 * 协调状态归当前 Nuxt 实例；刷新拒绝时清理本地会话并提示，服务端渲染不执行刷新。
 */
import { useRuntimeConfig, useRoute, useRouter } from '#imports'
import { registerRequestReplayer } from '../services/http'
import { createRefreshCoordinator, type RefreshScope } from '../services/auth/refresh-coordinator'
import { hasCurrentAccessSession, refreshSession } from '../services/auth/auth-service'
import { withAutomaticRefreshLock } from '../services/auth/session-mutation-lock'
import { hasSessionHintCookie, shouldAttemptBootRefresh, shouldSynchronizeSession } from '../services/auth/boot-refresh'
import { useAuthDialog } from '../composables/auth/useAuthDialog'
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
      // 首屏以游客身份渲染了需要登录的页面：会话恢复后原地重取一次已登录数据。
      const renderedForGuest = await nuxtApp.runWithContext(() => useAuthDialog().authDialog.value.open)
      const restored = await nuxtApp.runWithContext(() => session.fetchSession())
      if (!restored || !renderedForGuest) return
      await nuxtApp.runWithContext(() => {
        const route = useRoute()
        const { closeAuthDialog } = useAuthDialog()
        closeAuthDialog()
        // 认证回跳页由页面自身处理，不在这里重新导航。
        if (route.path.startsWith('/auth/')) return
        return useRouter().replace({ path: route.path, query: route.query, hash: route.hash, force: true })
      })
    }).catch(() => { /* Keep anonymous SSR state on transport failure; later requests may retry. */ })
  })
})
