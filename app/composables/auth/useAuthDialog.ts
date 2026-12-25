import { navigateTo, useNuxtApp, useRouter, useState } from '#imports'
import { safeInternalRoute } from '../../utils/safeUrl'

/** 全站统一认证弹窗支持的表单模式。 */
export type AuthMode = 'login' | 'register' | 'forgot-password'

/** 认证弹窗在当前 Nuxt 实例或单次 SSR 请求周期内的状态。 */
export interface AuthDialogState {
  open: boolean
  mode: AuthMode
  /** 经站内安全校验后的认证完成回跳路径。 */
  redirect: string
}

const VALID_AUTH_MODES: ReadonlySet<string> = new Set<AuthMode>([
  'login',
  'register',
  'forgot-password'
])

function initialState(): AuthDialogState {
  return { open: false, mode: 'login', redirect: '' }
}

/** 解析路由查询参数中的 `auth` 模式标识；非法或缺省值返回 `null`。 */
export function parseAuthModeQuery(value: unknown): AuthMode | null {
  const raw = Array.isArray(value) ? value[0] : value
  if (typeof raw !== 'string' || !VALID_AUTH_MODES.has(raw)) return null
  return raw as AuthMode
}

/** 判断路由查询对象是否携带显式的认证弹窗唤起参数。 */
export function hasRouteAuthQuery(query: Record<string, unknown> | undefined): boolean {
  return Boolean(query && parseAuthModeQuery(query.auth))
}

function sanitizeDestination(candidate: string | undefined, fallback = '/'): string {
  const safe = safeInternalRoute(candidate, fallback)
  if (safe.startsWith('/auth/')) return '/'
  return safe
}

/**
 * 构造无安全前置页（如 SSR 直连受保护路由）时的公开承载路由目标，
 * 通过查询参数将认证模式与受保护回跳地址跨 302 重定向传递至公开页唤起弹窗。
 */
export function buildAuthLandingRoute(
  redirect: string,
  landingPath = '/',
  mode: AuthMode = 'login'
): { path: string, query: Record<string, string> } {
  const target = sanitizeDestination(redirect, '/')
  return {
    path: landingPath,
    query: target === '/' ? { auth: mode } : { auth: mode, redirect: target }
  }
}

export function useAuthDialog() {
  // 禁止在此处调用 useRoute()：本组合式函数会被全局与命名路由中间件调用，
  // 在中间件执行期调用 useRoute() 会触发 Nuxt 4 [NUXT_E2005] 告警；中间件路径均显式传入 to/from，
  // 组件交互期统一通过 router.currentRoute.value 按需读取当前已提交路由。
  const router = useRouter()
  const authDialog = useState<AuthDialogState>('auth-dialog', initialState)
  /** 记录访客主动关闭认证弹窗时所在的完整路径，防止同一路由上的策略监听立即重复弹窗。 */
  const dismissedPath = useState<string>('auth-dialog-dismissed', () => '')

  function resolveCurrentDestination(): string {
    const currentRoute = router.currentRoute.value
    if (currentRoute.path.startsWith('/auth/')) return '/'
    if (parseAuthModeQuery(currentRoute.query.auth)) {
      const rawRedirect = Array.isArray(currentRoute.query.redirect)
        ? currentRoute.query.redirect[0]
        : currentRoute.query.redirect
      return sanitizeDestination(typeof rawRedirect === 'string' ? rawRedirect : undefined, '/')
    }
    return sanitizeDestination(currentRoute.fullPath, '/')
  }

  function openAuthDialog(mode: AuthMode = 'login', options?: { redirect?: string }) {
    const current = resolveCurrentDestination()
    const redirect = sanitizeDestination(options?.redirect, current)
    authDialog.value = { open: true, mode, redirect }
    dismissedPath.value = ''
  }

  function switchAuthMode(mode: AuthMode) {
    authDialog.value = { ...authDialog.value, open: true, mode }
  }

  function closeAuthDialog() {
    authDialog.value = initialState()
  }

  /**
   * 访客主动关闭认证弹窗：清理弹窗态并记录当前路径；
   * 若当前地址栏携带一次性 `auth` 唤起参数则一并原地擦除，保持公开页地址整洁。
   */
  function dismissAuthDialog() {
    const currentRoute = router.currentRoute.value
    closeAuthDialog()
    if (!import.meta.server && parseAuthModeQuery(currentRoute.query.auth)) {
      const nextQuery: Record<string, string | string[]> = {}
      for (const [key, value] of Object.entries(currentRoute.query)) {
        if (key === 'auth' || key === 'redirect' || value == null) continue
        nextQuery[key] = Array.isArray(value)
          ? value.filter((item): item is string => typeof item === 'string')
          : String(value)
      }
      const search = new URLSearchParams()
      for (const [key, value] of Object.entries(nextQuery)) {
        for (const entry of Array.isArray(value) ? value : [value]) search.append(key, entry)
      }
      const queryText = search.toString()
      dismissedPath.value = queryText ? `${currentRoute.path}?${queryText}` : currentRoute.path
      void router.replace({ path: currentRoute.path, query: nextQuery })
      return
    }
    dismissedPath.value = currentRoute.fullPath
  }

  /** 将路由查询参数中的一次性认证意图同步至认证弹窗状态。 */
  function syncRouteAuthQuery(
    targetRoute: { path: string, query: Record<string, unknown> },
    isAuthenticated: boolean
  ): boolean {
    const mode = parseAuthModeQuery(targetRoute.query.auth)
    if (!mode || isAuthenticated) return false
    const rawRedirect = Array.isArray(targetRoute.query.redirect)
      ? targetRoute.query.redirect[0]
      : targetRoute.query.redirect
    openAuthDialog(mode, { redirect: typeof rawRedirect === 'string' ? rawRedirect : '/' })
    return true
  }

  /**
   * 受保护路由的统一认证守卫：
   * 1. 客户端站内导航（已存在安全前置页）：原地弹出认证弹窗并中止本次导航（返回 `false`）；
   * 2. 已处于公开承载页（如关闭游客浏览时的首页）：原地登记弹窗意图，避免自身循环重定向；
   * 3. SSR 直连或首屏无前置页：重定向至公开承载页并附带认证查询参数，杜绝向未登录访客渲染受保护布局壳。
   */
  function guardProtectedRoute(
    to: { path?: string, fullPath: string, query?: Record<string, unknown> },
    from?: { fullPath?: string },
    landingPath = '/'
  ) {
    const nuxtApp = useNuxtApp()
    const canInterceptInPlace = !import.meta.server
      && typeof window !== 'undefined'
      && !nuxtApp.isHydrating
      && Boolean(from?.fullPath && from.fullPath !== to.fullPath)

    if (canInterceptInPlace) {
      openAuthDialog('login', { redirect: to.fullPath })
      return false
    }

    if (to.path === landingPath) {
      const rawRedirect = parseAuthModeQuery(to.query?.auth) && typeof to.query?.redirect === 'string'
        ? to.query.redirect
        : to.fullPath
      openAuthDialog('login', { redirect: rawRedirect })
      return
    }

    return navigateTo(buildAuthLandingRoute(to.fullPath, landingPath), { replace: true })
  }

  return {
    authDialog,
    dismissedPath,
    openAuthDialog,
    switchAuthMode,
    closeAuthDialog,
    dismissAuthDialog,
    syncRouteAuthQuery,
    guardProtectedRoute,
    hasRouteAuthQuery
  }
}
