import { useRoute, useRouter } from '#imports'
import { safeInternalRoute } from '../../utils/safe-url'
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

/** Stable routes for direct links and authentication middleware. */
export function authPagePath(mode: AuthPageMode): string {
  return authPagePaths[mode]
}

/** Coordinates inline authentication and navigation from standalone auth pages. */
export function useAuthNavigation() {
  const route = useRoute()
  const router = useRouter()
  const { openAuthDialog } = useAuthDialog()

  function currentRedirect(): string | undefined {
    if (route.path.startsWith('/auth/')) return safeRedirect(route.query.redirect)
    return safeRedirect(route.fullPath)
  }

  function goToAuthPage(mode: AuthPageMode = 'login', options?: { redirect?: string }) {
    const redirect = safeRedirect(options?.redirect) ?? currentRedirect() ?? '/'
    if (Object.values(authPagePaths).includes(route.path)) {
      return router.push({ path: authPagePath(mode), query: redirect === '/' ? undefined : { redirect } })
    }
    openAuthDialog(mode, { redirect })
  }

  function goBackAfterAuth() {
    const redirect = safeRedirect(route.query.redirect) ?? '/'
    return router.replace(redirect.startsWith('/auth/') ? '/' : redirect)
  }

  return {
    authPagePath,
    goToAuthPage,
    goBackAfterAuth
  }
}
