import { computed, ref, watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useContentFeedInvalidation } from '../content/useContentFeed'
import { ApiError } from '../../services/http'
import {
  fetchInterests,
  removeInterest,
  saveInterests,
  skipInterestOnboarding
} from '../../features/recommendation/api/interests'
import type { InterestOverview } from '../../features/recommendation/model/recommendation'

/**
 * 他自己选的兴趣：首页的兴趣引导与兴趣标签页共用。
 *
 * 只在浏览器里取：这是私人数据，不进 SSR payload。换了登录的人整份作废重取。
 * 保存是整份替换，同一时刻只提交一次——两次提交的应答要是乱序，后到的旧值会盖掉新值。
 * 兴趣一变，服务端当场作废他已排好的推荐；这里再作废首页缓存的列表，回到首页看到的就是按新兴趣排的。
 * 失败提示由全局 http 钩子负责。
 */
export function useInterests() {
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const { isAuthenticated, sessionKey } = useAuthSession()
  const invalidateContentFeeds = useContentFeedInvalidation()

  /** 还没读到时为 null */
  const overview = ref<InterestOverview | null>(null)
  const pending = ref(false)
  const saving = ref(false)
  const error = ref<unknown>(null)
  /** 换人之后，在途请求的结果一律作废 */
  let generation = 0

  async function load(): Promise<void> {
    if (!isAuthenticated.value || pending.value) return
    const current = ++generation
    pending.value = true
    try {
      const loaded = await fetchInterests({ apiBase })
      if (current === generation) {
        overview.value = loaded
        error.value = null
      }
    } catch (caught) {
      if (current === generation) error.value = caught
    } finally {
      if (current === generation) pending.value = false
    }
  }

  /**
   * 把选的兴趣整份改成这些（引导里点「完成」也是它，服务端顺带记下引导答过）。
   * @returns 是否保存成功
   */
  async function save(tagIds: readonly string[]): Promise<boolean> {
    if (saving.value || !isAuthenticated.value) return false
    const current = generation
    saving.value = true
    try {
      const saved = await saveInterests(tagIds, { apiBase })
      if (current !== generation) return false
      overview.value = saved
      invalidateContentFeeds()
      return true
    } catch {
      return false
    } finally {
      if (current === generation) saving.value = false
    }
  }

  /**
   * 删掉一个选过的兴趣（包括已经不在选项里的）。乐观地先拿掉，失败放回。
   * @returns 是否删掉了（调用方据此重取画像：行为上也喜欢的，会以「推断的」回来）
   */
  async function remove(tagId: string): Promise<boolean> {
    const previous = overview.value
    if (!previous || saving.value || !previous.declared.some(tag => tag.id === tagId)) return false
    const current = generation
    saving.value = true
    overview.value = {
      ...previous,
      declared: previous.declared.filter(tag => tag.id !== tagId),
      options: previous.options.map(option => option.id === tagId ? { ...option, selected: false } : option)
    }
    try {
      await removeInterest(tagId, { apiBase })
      if (current !== generation) return false
      invalidateContentFeeds()
      return true
    } catch {
      if (current === generation) overview.value = previous
      return false
    } finally {
      if (current === generation) saving.value = false
    }
  }

  /**
   * 跳过引导：先收起来再告诉服务端。没记上也不提示、不再弹回来——
   * 大不了下次进首页再问一次，比为一个「跳过」弹错误打扰人强。
   */
  async function skipOnboarding(): Promise<void> {
    if (!overview.value?.onboardingPending) return
    overview.value = { ...overview.value, onboardingPending: false }
    try {
      await skipInterestOnboarding({ apiBase })
    } catch (caught) {
      if (caught instanceof ApiError) caught.silent = true
    }
  }

  watch(sessionKey, () => {
    generation++
    overview.value = null
    pending.value = false
    saving.value = false
    error.value = null
    void load()
  })

  return {
    overview: computed(() => overview.value),
    pending: computed(() => pending.value),
    saving: computed(() => saving.value),
    error: computed(() => error.value),
    load,
    save,
    remove,
    skipOnboarding
  }
}
