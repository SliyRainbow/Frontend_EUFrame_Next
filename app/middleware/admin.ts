/**
 * 管理后台路由守卫。
 *
 * 与登录守卫的差别：
 *   - 登录守卫只判 isAuthenticated；这里要求登录 **且** 角色是 ADMIN/SUPER_ADMIN。
 *   - 后端接口本身受 @PreAuthorize 兜底，前端守卫只为减少误请求 + 体验优化。
 *
 * 时序：与 auth.ts 同样依赖 plugins/auth-session.server.ts 已经把 user 写进 useState，
 * 客户端 hydrate 即可拿到 role；不存在 middleware 早于 hydrate 的坑。
 *
 * 防闪现：SSR 阶段也必须 navigateTo 跳走，否则非管理员硬刷新 /admin 时浏览器
 * 会先收到一份完整的 admin HTML（侧栏 / 仪表盘骨架都画出来了），客户端 hydrate
 * 完才被守卫拦下——视觉上是"闪了一下后台 UI 又被踢出去"。即便后台数据是
 * onMounted 才请求、不会真的泄露，但这个闪烁本身就是体验和信任问题。
 *
 * 唯一只跑在客户端的分支是 useAuthDialog().openAuthDialog —— 对话框是 SPA 状态，
 * SSR 不渲染。所以未登录访客在 SSR 直接被跳回首页（不弹对话框），SPA 里点进 /admin
 * 才会触发对话框；这种取舍合理：直接敲 /admin URL 进来的几乎不可能是普通访客。
 */
import { defineNuxtRouteMiddleware, navigateTo } from '#imports'
import { useAuthDialog } from '../composables/auth/useAuthDialog'
import { useAuthSession } from '../composables/auth/useAuthSession'

export default defineNuxtRouteMiddleware(() => {
  const { isAuthenticated, isAdmin } = useAuthSession()
  if (isAdmin.value) return

  if (import.meta.client && !isAuthenticated.value) {
    const { openAuthDialog } = useAuthDialog()
    openAuthDialog('login')
  }
  return navigateTo('/')
})
