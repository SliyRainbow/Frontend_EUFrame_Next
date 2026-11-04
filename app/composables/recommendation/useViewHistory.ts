import { computed, ref, shallowRef, watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { clearViewHistory, fetchViewHistory, removeViewHistoryEntry } from '../../features/recommendation/api/view-history'
import type { ViewHistoryEntry } from '../../features/recommendation/model/recommendation'

const PAGE_SIZE = 20

function entryId(entry: ViewHistoryEntry): string {
  return String(entry.content.id)
}

function viewedAtMs(entry: ViewHistoryEntry): number {
  return Date.parse(entry.viewedAt) || 0
}

/**
 * 我的浏览历史（账号中心「浏览历史」页），按最近一次看的时间倒序、游标翻页。
 *
 * 只在浏览器里取：这是私人数据，不进 SSR payload，也没有直出的必要。
 * 换了登录的人整份作废重取——同一个页面上不能留着上一个人的历史。
 *
 * 删一条是乐观的：先从列表拿掉，失败按时间放回原处。清空要等服务端确认才清列表：清空不可恢复，界面不能先斩后奏。
 * 失败提示都由全局 http 钩子负责；首屏失败另外记在 error 上，页面就地给重试。
 */
export function useViewHistory() {
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const { isAuthenticated, sessionKey } = useAuthSession()

  const entries = shallowRef<ViewHistoryEntry[]>([])
  const hasMore = ref(false)
  const loaded = ref(false)
  const pending = ref(false)
  const loadingMore = ref(false)
  const clearing = ref(false)
  const error = ref<unknown>(null)
  /** 正在删除的作品 id：同一条连点只发一次请求 */
  const removing = ref<string[]>([])
  let nextCursor: string | null = null
  /** 重新加载、清空、换人之后，在途请求的结果一律作废 */
  let generation = 0

  function reset() {
    generation++
    entries.value = []
    hasMore.value = false
    loaded.value = false
    pending.value = false
    loadingMore.value = false
    error.value = null
    removing.value = []
    nextCursor = null
  }

  async function load(): Promise<void> {
    if (!isAuthenticated.value) return
    const current = ++generation
    pending.value = true
    error.value = null
    try {
      const page = await fetchViewHistory({ size: PAGE_SIZE }, { apiBase })
      if (current !== generation) return
      entries.value = page.entries
      nextCursor = page.nextCursor
      hasMore.value = page.hasMore
      loaded.value = true
    } catch (caught) {
      if (current === generation) error.value = caught
    } finally {
      if (current === generation) pending.value = false
    }
  }

  async function loadMore(): Promise<void> {
    if (loadingMore.value || pending.value || !hasMore.value || !nextCursor) return
    const current = generation
    loadingMore.value = true
    try {
      const page = await fetchViewHistory({ cursor: nextCursor, size: PAGE_SIZE }, { apiBase })
      if (current !== generation) return
      const shown = new Set(entries.value.map(entryId))
      entries.value = [...entries.value, ...page.entries.filter(entry => !shown.has(entryId(entry)))]
      nextCursor = page.nextCursor
      hasMore.value = page.hasMore
    } catch {
      // 游标没动：滚回底部会再试
    } finally {
      if (current === generation) loadingMore.value = false
    }
  }

  async function remove(articleId: string): Promise<void> {
    const removed = entries.value.find(entry => entryId(entry) === articleId)
    if (!removed || removing.value.includes(articleId)) return
    const current = generation
    removing.value = [...removing.value, articleId]
    entries.value = entries.value.filter(entry => entry !== removed)
    try {
      await removeViewHistoryEntry(articleId, { apiBase })
    } catch {
      if (current !== generation) return
      // 期间可能又删了别的、翻进来了更多：按时间找位置，而不是记下的下标
      const next = [...entries.value]
      const at = next.findIndex(entry => viewedAtMs(entry) < viewedAtMs(removed))
      next.splice(at < 0 ? next.length : at, 0, removed)
      entries.value = next
    } finally {
      if (current === generation) removing.value = removing.value.filter(id => id !== articleId)
    }
  }

  /** @returns 删掉了几条；失败为 null */
  async function clear(): Promise<number | null> {
    if (clearing.value) return null
    clearing.value = true
    try {
      const removed = await clearViewHistory({ apiBase })
      reset()
      loaded.value = true
      return removed
    } catch {
      return null
    } finally {
      clearing.value = false
    }
  }

  watch(sessionKey, () => {
    reset()
    void load()
  })

  return {
    entries: computed(() => entries.value),
    hasMore: computed(() => hasMore.value),
    loaded: computed(() => loaded.value),
    pending: computed(() => pending.value),
    loadingMore: computed(() => loadingMore.value),
    clearing: computed(() => clearing.value),
    removing: computed(() => removing.value),
    error: computed(() => error.value),
    load,
    loadMore,
    remove,
    clear
  }
}
