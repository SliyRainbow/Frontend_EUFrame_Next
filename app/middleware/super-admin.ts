import { defineNuxtRouteMiddleware, navigateTo } from '#imports'
import { useAuthSession } from '../composables/auth/useAuthSession'

export default defineNuxtRouteMiddleware(() => {
  const { isSuperAdmin } = useAuthSession()
  if (isSuperAdmin.value) return

  return navigateTo('/admin')
})