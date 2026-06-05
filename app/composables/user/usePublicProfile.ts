/**
 * 公开用户资料：函数级实例，每个调用方各持一份独立状态。
 *
 * 与 [useCurrentUserProfile](./useCurrentUserProfile.ts) 的分工：
 * - useCurrentUserProfile：模块级单例，"我自己"的完整资料，跨页面共享。
 * - usePublicProfile：函数级实例，"别人"的资料（/user/[id]）。每个 id 独立状态，
 *   避免路由切换 (123 -> 456) 时旧数据闪烁。
 *
 * SSR：用 useAsyncData 接管，让 SSR 阶段就完成 fetchUserProfile，HTML 首屏直接带数据。
 * 调用方传入响应式 userId（route.params 派生），切 id 时由 watch 自动 refetch；
 * 乐观更新 setFollowed 直接写到 useAsyncData 的 data ref 上。
 *
 * 鉴权：cookie。后端能从 cookie 读到当前用户填充 followed 字段；匿名访问也能拿基础资料。
 */
import type { Ref } from 'vue'
import { useAsyncData, useRuntimeConfig } from '#imports'
import { fetchUserProfile, type UserProfileVO } from '../../services/user/profile'

export function usePublicProfile(userId: Ref<number | string | undefined | null>) {
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  const { data: profile, pending, error, refresh } = useAsyncData<UserProfileVO | null>(
    'public-profile',
    async () => {
      const id = userId.value
      if (id === null || id === undefined || id === '') return null
      return await fetchUserProfile(id, { apiBase })
    },
    { watch: [userId] }
  )

  /** 乐观更新关注态，避免重新请求整个 profile */
  function setFollowed(followed: boolean | undefined | null) {
    if (!profile.value) return
    // 后端 toggleFollow 现已返回 { followed }；这里仍保留对 undefined/null 的护盾，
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
