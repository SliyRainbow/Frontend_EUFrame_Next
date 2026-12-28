import { watch } from 'vue'
import { navigateTo, useRoute } from '#imports'
import { useAuthDialog } from './useAuthDialog'
import { useAuthSession } from './useAuthSession'
import { safeInternalRoute } from '../../utils/safeUrl'

/**
 * Keeps route auth query parameters (`?auth=login|register|forgot-password`) and
 * post-login role settlement synchronized with `useAuthDialog()` even before
 * `AuthDialog.vue` is lazily loaded.
 */
export function useAuthDialogSync() {
  const route = useRoute()
  const { authDialog, closeAuthDialog, syncRouteAuthQuery } = useAuthDialog()
  const { currentUser, isAuthenticated } = useAuthSession()

  /** Close the dialog and resume the validated destination after authentication. */
  function finishAuth() {
    if (!authDialog.value.open) return
    const target = safeInternalRoute(authDialog.value.redirect) || '/'
    closeAuthDialog()
    if (target !== route.fullPath) void navigateTo(target, { replace: true })
  }

  // The login response has no role; wait for /users/me before running route guards.
  watch(() => currentUser.value?.role, (role) => {
    if (role) finishAuth()
  })

  watch(() => route.fullPath, () => {
    if (syncRouteAuthQuery(route, isAuthenticated.value)) return
    closeAuthDialog()
  })

  return { finishAuth }
}
