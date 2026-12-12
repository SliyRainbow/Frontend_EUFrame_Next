/** 管理后台路由守卫：未登录访客引导完成认证，无后台权限的普通登录用户回退至首页。 */
import { defineNuxtRouteMiddleware, navigateTo } from '#imports'
import { useAuthDialog } from '../composables/auth/useAuthDialog'
import { useAuthSession } from '../composables/auth/useAuthSession'

export default defineNuxtRouteMiddleware((to, from) => {
  const { isAuthenticated, isBackoffice } = useAuthSession()
  if (isBackoffice.value) return

  if (!isAuthenticated.value) {
    return useAuthDialog().guardProtectedRoute(to, from)
  }
  return navigateTo('/')
})
