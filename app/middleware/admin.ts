/** Protect admin routes and send guests to the layout-backed login page. */
import { defineNuxtRouteMiddleware, navigateTo } from '#imports'
import { useAuthSession } from '../composables/auth/useAuthSession'

export default defineNuxtRouteMiddleware((to) => {
  const { isAuthenticated, isBackoffice } = useAuthSession()
  if (isBackoffice.value) return

  if (!isAuthenticated.value) {
    return navigateTo({ path: '/auth/login', query: { redirect: to.fullPath } })
  }
  return navigateTo('/')
})
