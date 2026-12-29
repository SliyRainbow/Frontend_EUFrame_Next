import { computed, ref, watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useContentFeedInvalidation } from '../content/useContentFeed'
import { fetchPrivacySetting, updatePrivacySetting } from '../../features/recommendation/api/privacySetting'
import type { RecommendationPrivacySetting } from '../../features/recommendation/model/recommendation'

export type RecommendationPrivacyKey = keyof RecommendationPrivacySetting

/**
 * 推荐的隐私开关：记不记浏览历史、要不要个性化推荐。
 *
 * 拨开关是乐观的：先拨过去，失败拨回来（提示由全局 http 钩子负责）。同一时刻只提交一个——
 * 接口是整份替换，两次提交的应答要是乱序，后到的旧值会盖掉新值。
 *
 * 个性化开关拨动以后，作废首页已经缓存的列表：回到首页看到的立刻是另一种推荐，不必等缓存过期。
 * 关掉个性化要「立即停止」，服务端每次请求都会重新读这个开关，前端也不能再拿旧的个性化列表出来。
 */
export function useRecommendationPrivacy() {
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const { isAuthenticated, sessionKey } = useAuthSession()
  const invalidateContentFeeds = useContentFeedInvalidation()

  /** 还没读到时为 null：开关不可用，而不是先摆出一个可能不对的状态 */
  const setting = ref<RecommendationPrivacySetting | null>(null)
  const pending = ref(false)
  const error = ref<unknown>(null)
  const saving = ref<RecommendationPrivacyKey | null>(null)
  let generation = 0

  async function load(): Promise<void> {
    if (!isAuthenticated.value || pending.value) return
    const current = ++generation
    pending.value = true
    try {
      const loaded = await fetchPrivacySetting({ apiBase })
      if (current === generation) {
        setting.value = loaded
        error.value = null
      }
    } catch (caught) {
      if (current === generation) error.value = caught
    } finally {
      if (current === generation) pending.value = false
    }
  }

  async function update(key: RecommendationPrivacyKey, enabled: boolean): Promise<void> {
    const previous = setting.value
    if (!previous || saving.value !== null || previous[key] === enabled) return
    const current = generation
    saving.value = key
    setting.value = { ...previous, [key]: enabled }
    try {
      const saved = await updatePrivacySetting(setting.value, { apiBase })
      if (current !== generation) return
      setting.value = saved
      if (key === 'personalizedEnabled') invalidateContentFeeds()
    } catch {
      if (current === generation) setting.value = previous
    } finally {
      if (current === generation) saving.value = null
    }
  }

  watch(sessionKey, () => {
    generation++
    setting.value = null
    pending.value = false
    error.value = null
    saving.value = null
    void load()
  })

  return {
    setting: computed(() => setting.value),
    pending: computed(() => pending.value),
    error: computed(() => error.value),
    saving: computed(() => saving.value),
    load,
    update
  }
}
