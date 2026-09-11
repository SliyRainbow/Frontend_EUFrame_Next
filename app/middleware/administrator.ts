import { defineNuxtRouteMiddleware, navigateTo } from '#imports'
import { useAuthSession } from '../composables/auth/useAuthSession'

/** 管理员专属页面守卫；审核员仍可进入通用后台。 */
export default defineNuxtRouteMiddleware(() => {
  const { isAdministrator } = useAuthSession()
  if (isAdministrator.value) return
  return navigateTo('/admin')
})
