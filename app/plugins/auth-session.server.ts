/**
 * 使用当前 SSR 请求的访问 Cookie 预填会话及本人资料。
 *
 * 同一次资料响应供导航和账号页面共享；含账号数据的页面禁止共享缓存，认证失败交由客户端恢复流程处理。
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
