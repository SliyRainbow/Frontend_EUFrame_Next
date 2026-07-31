/**
 * 当前用户完整资料：模块级共享单例。
 *
 * 与 useAuthSession 的分工：
 * - useAuthSession 持有轻量 user（id/nickname/email/avatar），全局多处使用。
 * - useCurrentUserProfile 是按需加载的"完整 VO"——含 bio / banner / 等级 / 余额 /
 *   各项统计；用户中心、用户主页等大页面才需要。
 *
 * SSR 直渲：
 * - 状态用 Nuxt useState（per-request 隔离），SSR 阶段写入会序列化进 payload。
 * - [plugins/auth-session.ts](../plugins/auth-session.ts) 在 SSR 期拉到 user 后
 *   会顺便拉 profile，让首屏 HTML 直接有完整数据，不闪。
 *
 * SWR（stale-while-revalidate）缓存：
 * - 把上次成功拉到的 profile 写到 sessionStorage（session 级，关闭浏览器即清）。
 * - 不进 localStorage 因为内含余额/积分等敏感信息。
 * - 客户端 nav 时优先用缓存渲染，同时后台 refresh，避免"刷新一下我的余额变 0 又变回来"。
 *
 * 鉴权方式：HttpOnly cookie。`load()` 不再要 token——service 层自动走 cookie。
 */
import { useRuntimeConfig, useState } from '#imports'
import { toErrorMessage } from '../../utils/error-message'
import { onMounted, watch } from 'vue'
import { fetchCurrentUserProfile, updateUserProfile, type UserProfileVO, type UserUpdatePayload } from '../../services/user/profile'
import { registerLogoutHook, useAuthSession } from '../auth/useAuthSession'

/**
 * sessionStorage key。session 级而不是 local 级是有意：localStorage 跨标签共享、永久存在，
 * 用户中心资料涉及钱包余额/积分/邮箱等敏感字段，不该长期落盘。
 *
 * 安全收紧（P1-F3）：即便 session 级，敏感字段也不进缓存——XSS 时 sessionStorage 同样可读。
 * 缓存只存"展示性"字段（昵称、头像、bio、等级、属地等），余额/积分/邮箱/手机号/QQ
 * 走每次请求 revalidate 路径，从内存里临时持有即可。
 */
const PROFILE_CACHE_KEY = 'euframe_profile_cache'

/** 缓存里允许保留的字段；其余字段每次刷新页面/SPA 切换时由后端重新下发。
 *  as const 让 TS 把每个元素推断成字面量类型，从而 SafeCacheKey 是各字段名的联合而不是 keyof UserProfileVO，
 *  Pick&lt;UserProfileVO, SafeCacheKey&gt; 才能精准表达"白名单子集"的形状。 */
const SAFE_CACHE_FIELDS = [
  'id', 'username', 'nickname', 'avatar', 'banner', 'bio',
  'role', 'level', 'experience', 'createdAt',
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
      // 杜绝 XSS 下被 attacker.js 读走。这些字段的最新值仍存在内存里 useState 中，
      // 切换页面 / SPA 跳转时若需要展示，由 fetchCurrentUserProfile 主动 revalidate。
      window.sessionStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(toCacheView(value)))
    } else {
      window.sessionStorage.removeItem(PROFILE_CACHE_KEY)
    }
  } catch {
    // 隐私模式 / 配额满时静默失败，主流程不被影响
  }
}

/**
 * 注册一次模块级 logout hook：清空 useState + 缓存。
 * 注意：因为 useState 是 per-request 的，这里取不到 ref；用 sessionStorage + window 上的占位标记。
 * 真正的清空在 useCurrentUserProfile() 调用方的 `logout()` 之后由 watch(isAuthenticated) 处理。
 */
registerLogoutHook(() => {
  writeCache(null)
})

export function useCurrentUserProfile(options: { autoLoad?: boolean } = {}) {
  const { isAuthenticated } = useAuthSession()
  const config = useRuntimeConfig()
  const apiBase = config.public.apiBase as string | undefined

  // useState：per-request 隔离 + SSR payload 自动 hydrate 到客户端。
  const profile = useState<UserProfileVO | null>('current-user-profile', () => null)
  const pending = useState<boolean>('current-user-profile-pending', () => false)
  const error = useState<string | null>('current-user-profile-error', () => null)

  // 客户端首次拿不到 profile（SSR 没注水或 SPA 切换）时，从 sessionStorage 兜底，
  // 至少不让 UI 闪空。然后后台再 revalidate。
  if (typeof window !== 'undefined' && profile.value === null) {
    const cached = readCache()
    if (cached) profile.value = cached
  }

  function reset() {
    profile.value = null
    pending.value = false
    error.value = null
    writeCache(null)
  }

  async function load(force = false) {
    if (!isAuthenticated.value) {
      reset()
      return null
    }
    // 已经有数据且不强制 → 直接返回缓存值，不打扰服务端（典型 SWR：stale 数据先用着）
    if (profile.value && !force) return profile.value
    pending.value = true
    error.value = null
    try {
      const fresh = await fetchCurrentUserProfile({ apiBase })
      profile.value = fresh
      writeCache(fresh)
      return fresh
    } catch (err) {
      error.value = toErrorMessage(err, '用户资料加载失败')
      throw err
    } finally {
      pending.value = false
    }
  }

  /**
   * SWR 加载：立即返回缓存（stale），同时后台 revalidate。
   * UI 调用方典型用法：onMounted 调一次，永远不必等 await——profile.value 先有值，
   * fetch 完成后自动更新视图。
   */
  function loadStaleWhileRevalidate(): UserProfileVO | null {
    void load(true).catch(() => undefined)
    return profile.value
  }

  async function update(payload: UserUpdatePayload) {
    if (!isAuthenticated.value) throw new Error('未登录')
    pending.value = true
    error.value = null
    try {
      const updated = await updateUserProfile(payload, { apiBase })
      profile.value = updated
      writeCache(updated)
      return updated
    } catch (err) {
      error.value = toErrorMessage(err, '用户资料更新失败')
      throw err
    } finally {
      pending.value = false
    }
  }

  if (options.autoLoad) {
    onMounted(() => {
      if (isAuthenticated.value) void load()
    })
    watch(isAuthenticated, (authed) => {
      if (authed) void load()
      else reset()
    })
  }

  return {
    profile,
    pending,
    error,
    load,
    refresh: () => load(true),
    revalidate: loadStaleWhileRevalidate,
    update,
    /** 通常在登出 watcher 里调用；此处也会清掉 sessionStorage */
    clear: reset
  }
}
