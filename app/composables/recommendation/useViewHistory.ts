import { computed, ref, shallowRef, watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import { clearViewHistory, fetchViewHistory, removeViewHistoryEntry } from '../../features/recommendation/api/view-history'
import type { ViewHistoryEntry } from '../../features/recommendation/model/recommendation'

const PAGE_SIZE = 20

/** Cursor pagination retains only the current page and previously visited page boundaries. */
export function useViewHistory() {
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const { isAuthenticated, sessionKey } = useAuthSession()
  const reads = useRequestScope(sessionKey)
  const writes = useRequestScope(sessionKey)
  const entries = shallowRef<ViewHistoryEntry[]>([])
  const page = ref(1)
  const hasMore = ref(false)
  const hasStoredEntries = ref(false)
  const loaded = ref(false)
  const pending = ref(false)
  const clearing = ref(false)
  const error = ref<unknown>(null)
  const removing = ref<string[]>([])
  let cursors: Array<string | null> = [null]
  let requestedPage = 1

  function reset() {
    reads.invalidate()
    writes.invalidate()
    entries.value = []
    page.value = requestedPage = 1
    cursors = [null]
    hasStoredEntries.value = false
    hasMore.value = loaded.value = pending.value = clearing.value = false
    error.value = null
    removing.value = []
  }

  async function fetchPage(target: number): Promise<void> {
    if (!isAuthenticated.value || target < 1 || target > cursors.length) return
    const request = reads.begin(true)
    requestedPage = target
    pending.value = true
    error.value = null
    try {
      const result = await fetchViewHistory({ cursor: cursors[target - 1], size: PAGE_SIZE }, { apiBase, signal: request.signal })
      if (!request.current()) return
      entries.value = result.entries
      hasStoredEntries.value = result.hasStoredEntries
      page.value = target
      hasMore.value = result.hasMore && Boolean(result.nextCursor)
      cursors = cursors.slice(0, target)
      if (hasMore.value) cursors.push(result.nextCursor)
      loaded.value = true
    } catch (caught) {
      if (request.current()) error.value = caught
    } finally {
      if (request.current()) pending.value = false
      request.finish()
    }
  }

  async function goToPage(target: number) {
    if (pending.value || clearing.value || removing.value.length || target === page.value) return
    if (target !== page.value - 1 && target !== page.value + 1) return
    await fetchPage(target)
  }

  async function load() {
    cursors = [null]
    await fetchPage(1)
  }

  async function remove(articleId: string): Promise<void> {
    if (!isAuthenticated.value || pending.value || clearing.value || removing.value.includes(articleId)) return
    if (!entries.value.some(entry => String(entry.content.id) === articleId)) return
    const request = writes.begin()
    removing.value = [...removing.value, articleId]
    try {
      await removeViewHistoryEntry(articleId, { apiBase, signal: request.signal })
      if (!request.current()) return
      entries.value = entries.value.filter(entry => String(entry.content.id) !== articleId)
      if (!entries.value.length) await fetchPage(page.value > 1 ? page.value - 1 : 1)
    } catch {
      // The global request handler reports the failure; keep the entry available for retry.
    } finally {
      if (request.current()) removing.value = removing.value.filter(id => id !== articleId)
      request.finish()
    }
  }

  async function clear(): Promise<number | null> {
    if (!isAuthenticated.value || clearing.value || removing.value.length) return null
    const request = writes.begin()
    clearing.value = true
    try {
      const removed = await clearViewHistory({ apiBase, signal: request.signal })
      if (!request.current()) return null
      reset()
      loaded.value = true
      return removed
    } catch {
      return null
    } finally {
      if (request.current()) clearing.value = false
      request.finish()
    }
  }

  watch(sessionKey, reset, { flush: 'sync' })
  watch(sessionKey, () => { void load() })
  return {
    entries: computed(() => entries.value), page: computed(() => page.value),
    canClear: computed(() => loaded.value && (hasStoredEntries.value || page.value > 1)),
    hasMore: computed(() => hasMore.value), loaded: computed(() => loaded.value),
    pending: computed(() => pending.value), clearing: computed(() => clearing.value),
    removing: computed(() => removing.value), error: computed(() => error.value),
    load, goToPage, retry: () => fetchPage(requestedPage), remove, clear
  }
}
