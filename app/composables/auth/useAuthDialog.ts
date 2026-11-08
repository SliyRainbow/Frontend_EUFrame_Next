import { useState } from '#imports'
import type { AuthPageMode } from './useAuthNavigation'

/**
 * 登录/注册/找回密码共用同一个弹窗：全站任何入口只负责把 mode 与登录后的去向写进这里，
 * 弹窗实例挂在 app 根（见 app.vue），跨路由切换不会被卸载。
 *
 * redirect 显式存在状态里，而不是继续读地址栏——弹窗不改变 URL，
 * 页面跳走以后 `route.query.redirect` 就没了。
 */
export interface AuthDialogState {
  open: boolean
  mode: AuthPageMode
  /** 登录成功后要去的地方；空串等价于留在当前页。 */
  redirect: string
}

function initialState(): AuthDialogState {
  return { open: false, mode: 'login', redirect: '' }
}

export function useAuthDialog() {
  const authDialog = useState<AuthDialogState>('auth-dialog', initialState)

  function openAuthDialog(mode: AuthPageMode = 'login', options?: { redirect?: string }) {
    authDialog.value = { open: true, mode, redirect: options?.redirect ?? '' }
  }

  function switchAuthMode(mode: AuthPageMode) {
    authDialog.value = { ...authDialog.value, open: true, mode }
  }

  function closeAuthDialog() {
    authDialog.value = { ...authDialog.value, open: false }
  }

  return { authDialog, openAuthDialog, switchAuthMode, closeAuthDialog }
}
