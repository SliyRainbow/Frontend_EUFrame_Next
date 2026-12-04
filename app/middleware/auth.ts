/** 未登录访问受保护路由时原地弹出登录弹窗：站内导航中止，直接打开链接则放行并在页面上弹窗。 */
import { defineNuxtRouteMiddleware } from '#imports'
import { useAuthDialog } from '../composables/auth/useAuthDialog'
import { useAuthSession } from '../composables/auth/useAuthSession'

export default defineNuxtRouteMiddleware((to) => {
  const { isAuthenticated } = useAuthSession()
  if (isAuthenticated.value) return

  const { requireAuth } = useAuthDialog()
  if (requireAuth(to.fullPath)) return false
})
