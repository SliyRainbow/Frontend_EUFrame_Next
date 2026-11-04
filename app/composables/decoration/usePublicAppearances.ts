/**
 * 别人穿着的装扮（头像框、头衔）：评论区这类一页好几个人的地方，按页批量取，一次至多 100 人。
 *
 * - 只在客户端取：装扮是锦上添花，不值得拖慢首屏，也不该让一个慢接口拖住服务端渲染。
 * - 整个应用共用一份缓存（useState），同一个人在几处出现只取一次；条目过五分钟算旧，再出现时重取，
 *   别人换了装扮，开着的页面过一会儿也能看到。
 * - 取不到（网络、接口出错）就当没穿，不打扰用户：没有任何提示比一个报错更合适。
 */
import { computed, onMounted, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { useRuntimeConfig, useState } from '#imports'
import { fetchAppearances } from '../../features/decoration/api/decoration'
import type { Appearance } from '../../features/decoration/model/decoration'

/** 与后端一次查询的上限一致。 */
export const APPEARANCE_BATCH_SIZE = 100
/** 缓存条目多久算旧。 */
export const APPEARANCE_TTL_MS = 5 * 60 * 1000

interface CachedAppearance {
  /** null：问过了，这个人什么都没穿 */
  appearance: Appearance | null
  fetchedAt: number
}

/** 正在路上的请求：同一个人被几个组件同时要时只发一次。只在客户端用，不进状态。 */
const inflight = new Set<string>()

export function usePublicAppearances(userIds: MaybeRefOrGetter<readonly string[]>) {
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const cache = useState<Record<string, CachedAppearance>>('decoration-public-appearances', () => ({}))

  function isFresh(userId: string, now: number): boolean {
    const entry = cache.value[userId]
    return !!entry && now - entry.fetchedAt < APPEARANCE_TTL_MS
  }

  async function loadBatch(batch: string[]) {
    for (const userId of batch) inflight.add(userId)
    try {
      const found = await fetchAppearances(batch, { apiBase })
      const fetchedAt = Date.now()
      const next = { ...cache.value }
      for (const userId of batch) next[userId] = { appearance: found[userId] ?? null, fetchedAt }
      cache.value = next
    } catch {
      // 取不到就当没穿；下次这些人再出现时会重试
    } finally {
      for (const userId of batch) inflight.delete(userId)
    }
  }

  function load(ids: readonly string[]) {
    const now = Date.now()
    const missing = [...new Set(ids)].filter(id => id && !inflight.has(id) && !isFresh(id, now))
    for (let start = 0; start < missing.length; start += APPEARANCE_BATCH_SIZE) {
      void loadBatch(missing.slice(start, start + APPEARANCE_BATCH_SIZE))
    }
  }

  onMounted(() => {
    watch(() => [...toValue(userIds)], load, { immediate: true })
  })

  /** userId → 穿着的装扮；没穿、还没取到的不在里面。 */
  const appearances = computed<Record<string, Appearance>>(() => {
    const visible: Record<string, Appearance> = {}
    for (const userId of toValue(userIds)) {
      const appearance = cache.value[userId]?.appearance
      if (appearance) visible[userId] = appearance
    }
    return visible
  })

  return { appearances }
}
