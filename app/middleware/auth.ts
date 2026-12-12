/** 登录态路由守卫：站内跳转时原地唤起认证弹窗并中止导航；直连访问时重定向至首页唤起认证弹窗。 */
import { defineNuxtRouteMiddleware } from '#imports'
import { useAuthDialog } from '../composables/auth/useAuthDialog'
import { useAuthSession } from '../composables/auth/useAuthSession'

export default defineNuxtRouteMiddleware((to, from) => {
  const { isAuthenticated } = useAuthSession()
  if (isAuthenticated.value) return

  return useAuthDialog().guardProtectedRoute(to, from)
})
