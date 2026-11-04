/**
 * 商户平台的路由守卫。
 *
 * 与 admin 守卫同构，但判据不同：admin 看全局角色，这里看「是不是某家店的店主」——
 * 角色是单值的，说明不了商户归属（见后端 BUSINESS_MODULE_FIT 第 7 节）。
 *
 * 三种去向：
 *   未登录        → 登录页（带 redirect，登录后自动回来）
 *   登录但不是商户 → 入驻页（告诉他怎么成为商户，而不是甩一个 403）
 *   是商户        → 放行（含被停用的店：进得去、看得到状态，但经营操作后端会拒绝）
 *
 * 判断在 SSR 阶段就做完（工作台带着会话取，见 useMerchantWorkspace），结果随载荷交给浏览器。
 */
import { defineNuxtRouteMiddleware, navigateTo, useNuxtApp } from '#imports'
import { useAuthSession } from '../composables/auth/useAuthSession'
import { useMerchantWorkspace } from '../composables/commerce/useMerchantWorkspace'

export default defineNuxtRouteMiddleware(async (to) => {
  const { isAuthenticated } = useAuthSession()
  if (!isAuthenticated.value) {
    return navigateTo({ path: '/auth/login', query: { redirect: to.fullPath } })
  }

  const merchant = useMerchantWorkspace()
  // 水合服务端渲染的首屏时沿用服务端的判断，不在水合前补取：服务端没取到时（后端抖动）补取成功，
  // 客户端首屏就与服务端 HTML 对不上。这时照下面「加载失败不赶人走」放行，由 layout 挂载后再取。
  const nuxtApp = useNuxtApp()
  const hydratingServerRender = nuxtApp.isHydrating && nuxtApp.payload.serverRendered
  if (!hydratingServerRender) await merchant.ensureLoaded()

  // 加载失败（网络抖动、后端短暂不可用）时不赶人走：把人踢去入驻页，
  // 他会看到一个「你已经是商户了」的页面，比留在原地更让人困惑。
  if (!merchant.loaded.value) return

  if (!merchant.isMerchant.value) {
    return navigateTo('/account/merchant')
  }
})
