/** Shared client-side admin navigation guard for components that need one. */
import { navigateTo } from '#imports'
import { useAuthNavigation } from '../auth/useAuthNavigation'
import { useAuthSession } from '../auth/useAuthSession'

export function useAdminGuard() {
  const { isAuthenticated, isAdmin } = useAuthSession()
  const { goToAuthPage } = useAuthNavigation()

  function requireAdmin() {
    if (isAdmin.value) return
    if (import.meta.server) return
    if (!isAuthenticated.value) return goToAuthPage('login')
    return navigateTo('/')
  }

  return {
    isAdmin,
    requireAdmin
  }
}
