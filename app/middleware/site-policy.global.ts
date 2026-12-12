/**
 * 全站访问策略全局路由守卫。
 *
 * SSR 首屏等待公开设置就绪后判定重定向或认证要求；客户端优先使用已水合的站点设置做同步判定，
 * 若设置尚未加载则在后台拉取并由根组件响应式监听补齐跳转，避免阻塞单页导航过渡。
 */
import { defineNuxtRouteMiddleware, navigateTo } from '#imports'
import { useAuthDialog } from '../composables/auth/useAuthDialog'
import { useAuthSession } from '../composables/auth/useAuthSession'
import { useSiteSettings } from '../composables/system/useSiteSettings'
import { evaluateRoutePolicy } from '../features/system/model/sitePolicy'

export default defineNuxtRouteMiddleware(async (to, from) => {
  const siteSettings = useSiteSettings()
  const { isAuthenticated, isAdministrator } = useAuthSession()
  const authDialog = useAuthDialog()

  if (import.meta.server && !siteSettings.loaded.value) {
    await siteSettings.ensureLoaded()
  } else if (import.meta.client && !siteSettings.loaded.value && !siteSettings.pending.value) {
    void siteSettings.ensureLoaded()
  }

  authDialog.syncRouteAuthQuery(to, isAuthenticated.value)

  const decision = evaluateRoutePolicy({
    path: to.path,
    fullPath: to.fullPath,
    redirectQuery: to.query.redirect,
    settings: siteSettings.settings.value,
    isAuthenticated: isAuthenticated.value,
    isAdministrator: isAdministrator.value
  })

  if (decision.action === 'redirect') {
    return navigateTo(decision.to, { replace: true })
  }

  if (decision.action === 'auth') {
    return authDialog.guardProtectedRoute(
      { path: to.path, fullPath: decision.redirect, query: to.query },
      from,
      decision.landingPath
    )
  }
})
