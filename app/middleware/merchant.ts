/**
 * 商户平台路由守卫，按登录身份与店铺所有权决定访问。
 *
 * 未登录时通过统一认证弹窗引导登录，未入驻时进入申请页；暂停经营的店主仍可查看工作台，写权限由业务接口控制。
 */
import { defineNuxtRouteMiddleware, navigateTo, useNuxtApp } from '#imports'
import { useAuthDialog } from '../composables/auth/useAuthDialog'
import { useAuthSession } from '../composables/auth/useAuthSession'
import { useMerchantWorkspace } from '../composables/commerce/useMerchantWorkspace'
import { loadScopedLocale } from '../i18n/loadScopedLocale'

export default defineNuxtRouteMiddleware(async (to, from) => {
  const { isAuthenticated } = useAuthSession()
  if (!isAuthenticated.value) {
    return useAuthDialog().guardProtectedRoute(to, from)
  }

  const merchant = useMerchantWorkspace()
  // 水合服务端渲染的首屏时沿用服务端的判断，不在水合前补取，避免服务端抖动时补取成功造成水合不一致。
  const nuxtApp = useNuxtApp()
  const hydratingServerRender = nuxtApp.isHydrating && nuxtApp.payload.serverRendered
  if (!hydratingServerRender) await merchant.ensureLoaded()

  // 加载失败（网络抖动、后端短暂不可用）时不将已入驻商户误重定向至申请页。
  if (!merchant.loaded.value) {
    await loadScopedLocale(nuxtApp, 'merchant')
    return
  }

  if (!merchant.isMerchant.value) {
    return navigateTo('/account/merchant')
  }

  await loadScopedLocale(nuxtApp, 'merchant')
})
