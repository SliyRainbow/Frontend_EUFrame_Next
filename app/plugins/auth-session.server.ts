/**
 * SSR-side 会话预填：让首屏 HTML 直接渲染登录态 + 用户中心数据。
 *
 * 文件名 *.server.ts —— Nuxt 自动只在 SSR 期加载，无需 import.meta.server 守卫。
 *
 * 流程：
 *   1. useRequestHeaders('cookie') 拿到浏览器入站 cookie
 *      → 透传给 $fetch('/api/users/me')；nuxt routeRules 把这条请求代理到真实后端
 *      → 后端 JwtAuthenticationFilter 从 cookie 读 token → 返回完整 UserProfileResponse
 *      → 同一份响应同时填 useAuthSession().currentUser（轻量 user）和
 *        useCurrentUserProfile().profile（完整资料）
 *   2. Hydration 阶段：客户端继承 SSR payload，UserMenu / 用户中心首屏直接有数据。
 *
 * 为什么 user 和 profile 共用一次请求：
 *   后端 /api/users/me 返回的就是 UserProfileResponse（完整对象）；前端把它拆成
 *   "轻 user"（导航栏复用）和"重 profile"（用户中心专用）只是 composable 层的 facade。
 *
 * Nitro server $fetch 默认不带 incoming cookie，所以这里必须手动透传 headers.cookie。
 */
import { setResponseHeader } from 'h3'
import { useRequestEvent, useRequestHeaders, useState } from '#imports'
import { useAuthSession } from '../composables/auth/useAuthSession'
import { carriesAccessCookie } from '../services/auth/boot-refresh'
import { mapUserProfile, type UserProfileApiDTO, type UserProfileVO } from '../features/user/api/profile'

interface MeResponse {
  code: number
  message?: string
  data?: UserProfileApiDTO | null
}

export default defineNuxtPlugin({
  name: 'auth-session',
  enforce: 'pre',
  async setup() {
    const cookie = useRequestHeaders(['cookie']).cookie
    // 游客没有会话可问：只带着主题、语言之类 cookie 的请求不必为它多打一次后端
    if (!cookie || !carriesAccessCookie(cookie)) return

    // The SSR payload can contain account data even on a public route such as the home page.
    const event = useRequestEvent()
    if (event) setResponseHeader(event, 'cache-control', 'private, no-store')

    const session = useAuthSession()
    // 同一个 useState key（与 useCurrentUserProfile 内部对齐）
    const profileState = useState<UserProfileVO | null>('current-user-profile', () => null)

    try {
      const res = await $fetch<MeResponse>('/api/users/me', {
        headers: { cookie },
        credentials: 'include'
      })
      if (res && res.code === 200 && res.data && res.data.id != null) {
        const data = res.data
        const profile = mapUserProfile(data)
        const nickname = (data.nickname && data.nickname.trim())
          || (data.username && data.username.trim())
          || '用户'

        session.currentUser.value = {
          id: String(data.id),
          username: data.username ?? '',
          nickname,
          email: data.email ?? '',
          avatarGradient: 'from-blue-200 to-amber-100',
          avatarUrl: profile.avatar ?? '',
          role: data.role ?? ''
        }

        profileState.value = profile
      }
    } catch {
      // 网络异常 / 401（令牌无效或已撤销）都按未登录处理，避免 SSR 失败拖垮整页渲染
    }
  }
})
