import { useRoute, useRouter } from '#imports'
import { safeInternalRoute } from '../ui/useSafeUrl'

export type AuthPageMode = 'login' | 'register' | 'forgot-password'

const authPagePaths: Record<AuthPageMode, string> = {
  login: '/auth/login',
  register: '/auth/register',
  'forgot-password': '/auth/forgot-password'
}

function safeRedirect(value: unknown): string | undefined {
  return typeof value === 'string' ? safeInternalRoute(value) || undefined : undefined
}

export function authPagePath(mode: AuthPageMode): string {
  return authPagePaths[mode]
}

export function useAuthNavigation() {
  const route = useRoute()
  const router = useRouter()

  function currentRedirect(): string | undefined {
    const queryRedirect = safeRedirect(route.query.redirect)
    if (queryRedirect) return queryRedirect
    if (Object.values(authPagePaths).includes(route.path)) return undefined
    return safeRedirect(route.fullPath)
  }

  function goToAuthPage(mode: AuthPageMode = 'login', options?: { redirect?: string }) {
    const redirect = safeRedirect(options?.redirect) ?? currentRedirect()
    const query = redirect && redirect !== '/' ? { redirect } : undefined
    return query
      ? router.push({ path: authPagePath(mode), query })
      : router.push({ path: authPagePath(mode) })
  }

  function goBackAfterAuth(fallback = '/') {
    return router.replace(safeRedirect(route.query.redirect) ?? fallback)
  }

  return {
    authPagePath,
    goToAuthPage,
    goBackAfterAuth
  }
}
