/**
 * 使用当前 SSR 请求的访问 Cookie 预填会话及本人资料。
 *
 * 同一次资料响应供导航和账号页面共享；含账号数据或待静默续期提示的页面禁止共享缓存，
 * 当访问令牌缺席或已过期但携带 `euframe_session_hint` 时置位 `bootRefreshPending`，
 * 避免 SSR 先按游客拉取并下发即将被客户端静默续期推翻的推荐卡片与封面。
 */
import { setResponseHeader } from 'h3'
import { useRequestEvent, useRequestHeaders, useState } from '#imports'
import { useAuthSession } from '../composables/auth/useAuthSession'
import { carriesAccessCookie, carriesSessionHintCookie } from '../services/auth/bootRefresh'
import { mapUserProfile, type UserProfileApiDTO, type UserProfileVO } from '../features/user/api/profile'

interface MeResponse {
  message?: string
  data?: UserProfileApiDTO | null
}

export default defineNuxtPlugin({
  name: 'auth-session',
  enforce: 'pre',
  parallel: true,
  async setup() {
    const cookie = useRequestHeaders(['cookie']).cookie
    if (!cookie) return

    const hasAccess = carriesAccessCookie(cookie)
    const hasSessionHint = carriesSessionHintCookie(cookie)
    // 纯游客没有会话可问：只带着主题、语言之类 cookie 的请求不必多打一次后端，也无需延后公开列表渲染
    if (!hasAccess && !hasSessionHint) return

    // The SSR payload can contain account data or session-recovery state even on a public route.
    const event = useRequestEvent()
    if (event) setResponseHeader(event, 'cache-control', 'private, no-store')

    const session = useAuthSession()
    if (!hasAccess) {
      session.bootRefreshPending.value = true
      return
    }

    // 同一个 useState key（与 useCurrentUserProfile 内部对齐）
    const profileState = useState<UserProfileVO | null>('current-user-profile', () => null)

    try {
      const res = await $fetch<MeResponse>('/api/v1/me/profile', {
        headers: { cookie },
        credentials: 'include'
      })
      if (res && res.data && res.data.id != null) {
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
      // 网络异常 / 401（访问令牌已过期或已撤销）暂按未登录进入客户端启动静默刷新流程
    }

    if (!session.currentUser.value && hasSessionHint) {
      session.bootRefreshPending.value = true
    }
  }
})
