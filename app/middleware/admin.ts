/** 后台路由守卫：未登录时原地弹出登录弹窗，已登录但无后台权限时回首页。 */
import { defineNuxtRouteMiddleware, navigateTo } from '#imports'
import { useAuthDialog } from '../composables/auth/useAuthDialog'
import { useAuthSession } from '../composables/auth/useAuthSession'

export default defineNuxtRouteMiddleware((to) => {
  const { isAuthenticated, isBackoffice } = useAuthSession()
  if (isBackoffice.value) return

  if (!isAuthenticated.value) {
    const { requireAuth } = useAuthDialog()
    if (requireAuth(to.fullPath)) return false
    return
  }
  return navigateTo('/')
})
