import { useRoute, useState } from '#imports'
import { safeInternalRoute } from '../../utils/safe-url'
import type { AuthPageMode } from './useAuthNavigation'

/** Authentication dialog state belongs to the current Nuxt application or SSR request. */
export interface AuthDialogState {
  open: boolean
  mode: AuthPageMode
  /** Validated internal destination captured when the dialog opens. */
  redirect: string
}

function initialState(): AuthDialogState {
  return { open: false, mode: 'login', redirect: '' }
}

export function useAuthDialog() {
  const route = useRoute()
  const authDialog = useState<AuthDialogState>('auth-dialog', initialState)

  function openAuthDialog(mode: AuthPageMode = 'login', options?: { redirect?: string }) {
    const current = route.path.startsWith('/auth/') ? '/' : safeInternalRoute(route.fullPath, '/')
    const redirect = safeInternalRoute(options?.redirect, current)
    authDialog.value = { open: true, mode, redirect: redirect.startsWith('/auth/') ? '/' : redirect }
  }

  function switchAuthMode(mode: AuthPageMode) {
    authDialog.value = { ...authDialog.value, open: true, mode }
  }

  function closeAuthDialog() {
    authDialog.value = initialState()
  }

  return { authDialog, openAuthDialog, switchAuthMode, closeAuthDialog }
}
