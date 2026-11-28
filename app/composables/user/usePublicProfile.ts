/**
 * 按被查看用户、当前会话和隐私修订加载公开资料。
 *
 * SSR 请求转发当前凭据，响应式查询键变化时重新加载；关注操作更新当前查询结果。
 */
import { computed, type Ref } from 'vue'
import { useAsyncData, useRequestFetch, useRuntimeConfig, useState } from '#imports'
import type { Fetcher } from '../../services/http'
import { fetchUserProfile, type UserProfileVO } from '../../features/user/api/profile'
import { useAuthSession } from '../auth/useAuthSession'

export function usePublicProfile(userId: Ref<number | string | undefined | null>) {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined
  // SSR 期使用 request-scoped fetch，把浏览器入站 cookie 自动转发给 /api/v1/users/{id}，
  // 这样 followed 等与当前登录用户有关的公开字段不会在首屏丢失。
  const requestFetch = useRequestFetch() as Fetcher
  const { sessionKey } = useAuthSession()
  const privacyRevision = useState('user-privacy-revision', () => 0)
  const asyncKey = computed(() => `public-profile:${String(userId.value ?? '')}:${sessionKey.value}:${privacyRevision.value}`)

  const { data: profile, pending, error, refresh } = useAsyncData<UserProfileVO | null>(
    asyncKey,
    async () => {
      const id = userId.value
      if (id === null || id === undefined || id === '') return null
      const result = await fetchUserProfile(id, { apiBase, fetcher: requestFetch })
      return {
        ...result,
        followerCount: Math.max(0, Number(result.followerCount) || 0),
        followingCount: Math.max(0, Number(result.followingCount) || 0)
      }
    },
    { watch: [userId] }
  )

  /** 乐观更新关注态，避免重新请求整个 profile */
  function setFollowed(followed: boolean | undefined | null) {
    if (!profile.value) return
    // 关注接口总会返回 { followed }；这里仍保留对 undefined/null 的护盾，
    // 防止历史代码或测试桩件传入空值时把状态写飞。
    if (followed === undefined || followed === null) return
    const before = profile.value.followerCount ?? 0
    const wasFollowed = profile.value.followed ?? false
    profile.value = {
      ...profile.value,
      followed,
      followerCount: wasFollowed === followed
        ? before
        : Math.max(0, before + (followed ? 1 : -1))
    }
  }

  return { profile, pending, error, refresh, setFollowed }
}
