/**
 * 在当前 Nuxt 应用内共享本人完整资料，并接受 SSR 预填。
 *
 * 身份变化时使缓存和旧请求失效；sessionStorage 只保存经过白名单筛选的展示字段。
 */
import { useI18n, useRuntimeConfig, useState } from '#imports'
import { toErrorMessage } from '../../utils/errorMessage'
import { onMounted, watch } from 'vue'
import { fetchCurrentUserProfile, updateUserProfile, type UserProfileVO, type UserUpdatePayload } from '../../features/user/api/profile'
import type { Appearance } from '../../features/decoration/model/decoration'
import type { ThemeSettings } from '../../features/theme/model/settings'
import { useAuthSession } from '../auth/useAuthSession'

/**
 * 本人资料的会话缓存键；缓存按账号匹配，敏感字段不进入浏览器持久存储。
 */
const PROFILE_CACHE_KEY = 'euframe_profile_cache'

/** 缓存里允许保留的字段；其余字段每次刷新页面/SPA 切换时由后端重新下发。
 *  as const 让 TS 把每个元素推断成字面量类型，从而 SafeCacheKey 是各字段名的联合而不是 keyof UserProfileVO，
 *  Pick&lt;UserProfileVO, SafeCacheKey&gt; 才能精准表达"白名单子集"的形状。 */
const SAFE_CACHE_FIELDS = [
  'id', 'username', 'nickname', 'avatar', 'banner', 'bio',
  'role', 'level', 'experience', 'createdAt', 'decorations', 'theme',
  'gender', 'race', 'privacy', 'location', 'ipLocation',
  'qqBound', 'wxBound', 'birthday',
  'followed', 'followerCount', 'followingCount',
  'contentCount', 'videoCount', 'musicCount', 'galleryCount', 'gameCount',
  'literatureCount', 'postCount', 'commentCount', 'favoriteCount', 'likeCount'
] as const satisfies ReadonlyArray<keyof UserProfileVO>

type SafeCacheKey = (typeof SAFE_CACHE_FIELDS)[number]
type CacheView = Partial<Pick<UserProfileVO, SafeCacheKey>>

/**
 * 把 profile 拆成"可缓存的非敏感视图"——只保留白名单字段，其余（balance / points / email /
 * phone / qqId 等敏感字段）一律不进 sessionStorage。
 *
 * 类型上的关键：用泛型 helper 把"k 与 value[k] 的对应关系"绑定在同一个类型变量 K 上。
 * 这样赋值 view[k] = value[k] 在 TS 看来是同字段同类型的赋值，整个函数零 as 强转。
 */
function copyIfDefined<K extends SafeCacheKey>(
  view: CacheView,
  source: UserProfileVO,
  key: K
): void {
  const v = source[key]
  if (v !== undefined) view[key] = v
}

function toCacheView(value: UserProfileVO): CacheView {
  const view: CacheView = {}
  for (const k of SAFE_CACHE_FIELDS) {
    copyIfDefined(view, value, k)
  }
  return view
}

function readCache(): UserProfileVO | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage.getItem(PROFILE_CACHE_KEY)
    if (!raw) return null
    return JSON.parse(raw) as UserProfileVO
  } catch {
    return null
  }
}

function writeCache(value: UserProfileVO | null) {
  if (typeof window === 'undefined') return
  try {
    if (value) {
      // 仅写入"展示性字段"。敏感字段（余额/积分/邮箱/手机号/QQ ID）不入 sessionStorage，
      // 这减少持久化范围，不能消除 XSS 对页面内存的访问。最新敏感字段仅在 useState 中，
      // 切换页面 / SPA 跳转时若需要展示，由 fetchCurrentUserProfile 主动 revalidate。
      window.sessionStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(toCacheView(value)))
    } else {
      window.sessionStorage.removeItem(PROFILE_CACHE_KEY)
    }
  } catch {
    // 隐私模式 / 配额满时静默失败，主流程不被影响
  }
}

export function useCurrentUserProfile(options: { autoLoad?: boolean } = {}) {
  const { t } = useI18n()
  const { currentUser, sessionKey, isAuthenticated } = useAuthSession()
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const profile = useState<UserProfileVO | null>('current-user-profile', () => null)
  const pending = useState<boolean>('current-user-profile-pending', () => false)
  const error = useState<string | null>('current-user-profile-error', () => null)
  const owner = useState<string>('current-user-profile-session', () => sessionKey.value)
  const version = useState<number>('current-user-profile-version', () => 0)

  function reset() {
    version.value += 1
    owner.value = sessionKey.value
    profile.value = null
    pending.value = false
    error.value = null
    writeCache(null)
  }

  if (owner.value !== sessionKey.value || (profile.value && profile.value.id !== currentUser?.value?.id)) reset()
  if (typeof window !== 'undefined' && profile.value === null) {
    const cached = readCache()
    if (isAuthenticated.value && cached?.id === currentUser?.value?.id) profile.value = cached
    else writeCache(null)
  }
  // Covers account/role replacement and logout even when autoLoad is disabled.
  watch(sessionKey, reset, { flush: 'sync' })

  async function load(force = false): Promise<UserProfileVO | null> {
    if (!isAuthenticated.value) {
      reset()
      return null
    }
    if (profile.value && !force) return profile.value
    const expected = sessionKey.value
    const requestVersion = ++version.value
    pending.value = true
    error.value = null
    try {
      const fresh = await fetchCurrentUserProfile({ apiBase })
      if (expected !== sessionKey.value || requestVersion !== version.value) return null
      if (fresh.id !== currentUser.value?.id) throw new Error('User profile identity mismatch')
      profile.value = fresh
      writeCache(fresh)
      return fresh
    } catch (reason) {
      if (expected !== sessionKey.value || requestVersion !== version.value) return null
      error.value = toErrorMessage(reason, t('common.errors.profileLoadFailed'))
      throw reason
    } finally {
      if (requestVersion === version.value) pending.value = false
    }
  }

  function loadStaleWhileRevalidate(): UserProfileVO | null {
    void load(true).catch(() => undefined)
    return profile.value
  }

  async function update(payload: UserUpdatePayload) {
    if (!isAuthenticated.value) throw new Error(t('common.errors.notLoggedIn'))
    const expected = sessionKey.value
    const requestVersion = ++version.value
    pending.value = true
    error.value = null
    try {
      const updated = await updateUserProfile(payload, { apiBase })
      if (expected !== sessionKey.value || requestVersion !== version.value) throw new Error('User profile session changed')
      if (updated.id !== currentUser.value?.id) throw new Error('User profile identity mismatch')
      profile.value = updated
      writeCache(updated)
      return updated
    } catch (reason) {
      if (expected === sessionKey.value && requestVersion === version.value) {
        error.value = toErrorMessage(reason, t('common.errors.profileUpdateFailed'))
      }
      throw reason
    } finally {
      if (requestVersion === version.value) pending.value = false
    }
  }

  /** 穿戴、卸下之后就地换上新的样子，不必整份重拉资料。 */
  function setDecorations(appearance: Appearance) {
    if (!profile.value) return
    profile.value = { ...profile.value, decorations: appearance }
    writeCache(profile.value)
  }

  /** 主题保存、停用、删除之后就地换上（null 为站点默认），整站立刻跟着变。 */
  function setTheme(theme: ThemeSettings | null) {
    if (!profile.value) return
    profile.value = { ...profile.value, theme }
    writeCache(profile.value)
  }

  if (options.autoLoad) {
    onMounted(() => { if (isAuthenticated.value) void load().catch(() => undefined) })
    watch(sessionKey, () => { if (isAuthenticated.value) void load().catch(() => undefined) })
  }

  return {
    profile, pending, error, load, refresh: () => load(true), revalidate: loadStaleWhileRevalidate,
    update, setDecorations, setTheme, clear: reset
  }
}
