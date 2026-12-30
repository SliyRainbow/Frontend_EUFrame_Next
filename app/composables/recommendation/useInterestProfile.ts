import { computed, ref, watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useContentFeedInvalidation } from '../content/useContentFeed'
import { fetchInterestProfile } from '../../features/recommendation/api/explanation'
import { markNotInterested } from '../../features/recommendation/api/notInterested'
import type { ContentTagRef } from '../../features/content/model/tag'
import type { InterestProfile, InterestProfileTag } from '../../features/recommendation/model/recommendation'
import { compareDecimalIds, reinsert } from '../../utils/listOrder'

/** 与服务端画像同一个顺序：权重从高到低，同分 id 小的在前。 */
function strongestFirst(left: InterestProfileTag, right: InterestProfileTag): number {
  return right.weight - left.weight || compareDecimalIds(left.id, right.id)
}

/**
 * 推荐依据的兴趣画像（兴趣标签页）：与排推荐时同一份，他看到的就是真正起作用的那些。
 *
 * 去掉一个 = 屏蔽这个标签：画像不再用它，带它的作品往后排；在「不想看的内容」里能恢复
 * （《互联网信息服务算法推荐管理规定》第十七条：提供删除用户标签的功能）。
 * 去掉是乐观的：先从画像里拿掉，失败按权重放回它该在的位置。只在浏览器里取，换人整份作废。
 */
export function useInterestProfile() {
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const { isAuthenticated, sessionKey } = useAuthSession()
  const invalidateContentFeeds = useContentFeedInvalidation()

  const profile = ref<InterestProfile | null>(null)
  const pending = ref(false)
  const error = ref<unknown>(null)
  /** 正在去掉的标签 id：同一个连点只发一次 */
  const removing = ref<string[]>([])
  let generation = 0

  async function load(): Promise<void> {
    if (!isAuthenticated.value || pending.value) return
    const current = ++generation
    pending.value = true
    try {
      const loaded = await fetchInterestProfile({ apiBase })
      if (current === generation) {
        profile.value = loaded
        error.value = null
      }
    } catch (caught) {
      if (current === generation) error.value = caught
    } finally {
      if (current === generation) pending.value = false
    }
  }

  /** @returns 是否已屏蔽（调用方据此提示去哪里恢复） */
  async function removeTag(tag: ContentTagRef): Promise<boolean> {
    const previous = profile.value
    if (!previous || removing.value.includes(tag.id)) return false
    const removed = previous.tags.find(item => item.id === tag.id)
    if (!removed) return false
    const current = generation
    removing.value = [...removing.value, tag.id]
    profile.value = { ...previous, tags: previous.tags.filter(item => item.id !== tag.id) }
    try {
      await markNotInterested({ kind: 'tag', id: tag.id, name: tag.name }, { apiBase })
      if (current !== generation) return false
      invalidateContentFeeds()
      return true
    } catch {
      if (current === generation && profile.value) {
        // 期间可能又去掉了别的：按顺序放回，而不是记下的下标
        profile.value = { ...profile.value, tags: reinsert(profile.value.tags, removed, (left, right) => left.id === right.id, strongestFirst) }
      }
      return false
    } finally {
      if (current === generation) removing.value = removing.value.filter(id => id !== tag.id)
    }
  }

  watch(sessionKey, () => {
    generation++
    profile.value = null
    pending.value = false
    error.value = null
    removing.value = []
    void load()
  })

  return {
    profile: computed(() => profile.value),
    pending: computed(() => pending.value),
    error: computed(() => error.value),
    removing: computed(() => removing.value),
    load,
    removeTag
  }
}
