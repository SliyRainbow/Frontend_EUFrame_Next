import { useRoute } from '#imports'
import { safeInternalRoute } from '../ui/useSafeUrl'
import { useAuthDialog } from './useAuthDialog'

export type AuthPageMode = 'login' | 'register' | 'forgot-password'

const authPagePaths: Record<AuthPageMode, string> = {
  login: '/auth/login',
  register: '/auth/register',
  'forgot-password': '/auth/forgot-password'
}

function safeRedirect(value: unknown): string | undefined {
  return typeof value === 'string' ? safeInternalRoute(value) || undefined : undefined
}

/** 三个 auth 路由仍然存在，但只作为外链与中间件重定向的入口（见 pages/auth/*.vue）。 */
export function authPagePath(mode: AuthPageMode): string {
  return authPagePaths[mode]
}

/**
 * 登录入口：不换页，直接打开全站登录弹窗。
 *
 * 之前这里 push 到 /auth/login；改成弹窗后所有调用点（顶栏、侧栏、点赞、评论、下载……）
 * 都不用改，只有落到弹窗里的 redirect 需要自己算——弹窗不改变地址栏，
 * 所以必须在打开的那一刻把“登录成功后去哪”记进弹窗状态。
 */
export function useAuthNavigation() {
  const route = useRoute()
  const { openAuthDialog } = useAuthDialog()

  function currentRedirect(): string | undefined {
    const queryRedirect = safeRedirect(route.query.redirect)
    if (queryRedirect) return queryRedirect
    if (Object.values(authPagePaths).includes(route.path)) return undefined
    return safeRedirect(route.fullPath)
  }

  function goToAuthPage(mode: AuthPageMode = 'login', options?: { redirect?: string }) {
    openAuthDialog(mode, { redirect: safeRedirect(options?.redirect) ?? currentRedirect() ?? '' })
  }

  return {
    authPagePath,
    goToAuthPage
  }
}
