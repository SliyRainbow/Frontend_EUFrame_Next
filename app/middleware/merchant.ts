/**
 * 商户平台路由守卫，按登录身份与店铺所有权决定访问。
 *
 * 未登录时原地弹出登录弹窗，未入驻时进入申请页；暂停经营的店主仍可查看工作台，写权限由业务接口控制。
 */
import { defineNuxtRouteMiddleware, navigateTo, useNuxtApp } from '#imports'
import { useAuthDialog } from '../composables/auth/useAuthDialog'
import { useAuthSession } from '../composables/auth/useAuthSession'
import { useMerchantWorkspace } from '../composables/commerce/useMerchantWorkspace'

export default defineNuxtRouteMiddleware(async (to) => {
  const { isAuthenticated } = useAuthSession()
  if (!isAuthenticated.value) {
    const { requireAuth } = useAuthDialog()
    if (requireAuth(to.fullPath)) return false
    return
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
