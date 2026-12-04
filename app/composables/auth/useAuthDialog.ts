import { useNuxtApp, useRoute, useState } from '#imports'
import { safeInternalRoute } from '../../utils/safe-url'

/** 认证弹窗支持的表单模式。 */
export type AuthMode = 'login' | 'register' | 'forgot-password'

/** Authentication dialog state belongs to the current Nuxt application or SSR request. */
export interface AuthDialogState {
  open: boolean
  mode: AuthMode
  /** Validated internal destination captured when the dialog opens. */
  redirect: string
}

function initialState(): AuthDialogState {
  return { open: false, mode: 'login', redirect: '' }
}

export function useAuthDialog() {
  const route = useRoute()
  const authDialog = useState<AuthDialogState>('auth-dialog', initialState)
  /** 用户手动关闭弹窗时所在的完整路径；策略监听不再在同一路由上重弹。 */
  const dismissedPath = useState<string>('auth-dialog-dismissed', () => '')

  function openAuthDialog(mode: AuthMode = 'login', options?: { redirect?: string }) {
    const current = route.path.startsWith('/auth/') ? '/' : safeInternalRoute(route.fullPath, '/')
    const redirect = safeInternalRoute(options?.redirect, current)
    authDialog.value = { open: true, mode, redirect: redirect.startsWith('/auth/') ? '/' : redirect }
    dismissedPath.value = ''
  }

  /**
   * 受保护路由的登录闸门：弹出登录弹窗，并告知调用方是否要中止本次导航。
   *
   * 服务端与水合阶段不能中止（中止会让首屏变成 404），此时只弹窗、放行当前路由。
   */
  function requireAuth(redirect: string) {
    openAuthDialog('login', { redirect })
    return import.meta.client && !useNuxtApp().isHydrating
  }

  function switchAuthMode(mode: AuthMode) {
    authDialog.value = { ...authDialog.value, open: true, mode }
  }

  function closeAuthDialog() {
    authDialog.value = initialState()
  }

  /** 用户主动关闭：记下当前路径，避免同一路由上的策略监听立刻把弹窗弹回来。 */
  function dismissAuthDialog() {
    closeAuthDialog()
    dismissedPath.value = route.fullPath
  }

  return { authDialog, dismissedPath, openAuthDialog, requireAuth, switchAuthMode, closeAuthDialog, dismissAuthDialog }
}
