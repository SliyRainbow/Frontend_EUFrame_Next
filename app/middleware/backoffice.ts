/** 管理后台路由守卫：未登录访客引导完成认证，无后台权限的普通登录用户回退至首页，放行前按需加载管理后台语言包。 */
import { defineNuxtRouteMiddleware, navigateTo, useNuxtApp } from '#imports'
import { useAuthDialog } from '../composables/auth/useAuthDialog'
import { useAuthSession } from '../composables/auth/useAuthSession'
import { loadScopedLocale } from '../i18n/loadScopedLocale'

export default defineNuxtRouteMiddleware(async (to, from) => {
  const { isAuthenticated, isBackoffice } = useAuthSession()
  if (isBackoffice.value) {
    await loadScopedLocale(useNuxtApp(), 'admin')
    return
  }

  if (!isAuthenticated.value) {
    return useAuthDialog().guardProtectedRoute(to, from)
  }
  return navigateTo('/')
})
