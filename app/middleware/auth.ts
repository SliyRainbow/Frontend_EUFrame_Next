/** Redirect unauthenticated visitors to the layout-backed login page. */
import { defineNuxtRouteMiddleware, navigateTo } from '#imports'
import { useAuthSession } from '../composables/auth/useAuthSession'

export default defineNuxtRouteMiddleware((to) => {
  const { isAuthenticated } = useAuthSession()
  if (isAuthenticated.value) return

  return navigateTo({ path: '/auth/login', query: { redirect: to.fullPath } })
})
