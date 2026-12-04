/**
 * 全站访问策略全局路由守卫。
 *
 * SSR 首屏等待公开设置就绪后判定重定向；客户端优先使用已水合的站点设置做同步判定，
 * 若设置尚未加载则在后台拉取并由根组件响应式监听补齐跳转，避免阻塞单页导航过渡。
 */
import { defineNuxtRouteMiddleware, navigateTo } from '#imports'
import { useAuthDialog } from '../composables/auth/useAuthDialog'
import { useAuthSession } from '../composables/auth/useAuthSession'
import { useSiteSettings } from '../composables/system/useSiteSettings'
import { evaluateRoutePolicy } from '../features/system/model/site-policy'

export default defineNuxtRouteMiddleware(async (to) => {
  const siteSettings = useSiteSettings()
  const { isAuthenticated, isAdministrator } = useAuthSession()

  if (import.meta.server && !siteSettings.loaded.value) {
    await siteSettings.ensureLoaded()
  } else if (import.meta.client && !siteSettings.loaded.value && !siteSettings.pending.value) {
    void siteSettings.ensureLoaded()
  }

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

  // 需要登录：原地弹出登录弹窗；服务端与水合阶段只弹窗、不中止渲染。
  if (decision.action === 'auth') {
    const { requireAuth } = useAuthDialog()
    if (requireAuth(decision.redirect)) return false
  }
})
