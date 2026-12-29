import { computed, ref, shallowRef, watch } from 'vue'
import { useRuntimeConfig } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import { useRequestScope } from '../ui/useRequestScope'
import { clearViewHistory, fetchViewHistory, removeViewHistoryEntry } from '../../features/recommendation/api/viewHistory'
import {
  VIEW_HISTORY_MAX_KEYWORD_LENGTH,
  type ViewHistoryEntry,
  type ViewHistoryMediaType,
  type ViewHistoryQuery
} from '../../features/recommendation/model/recommendation'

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
  const type = ref<ViewHistoryMediaType | null>(null)
  const keyword = ref('')
  const hasActiveFilters = computed(() => type.value !== null || keyword.value.length > 0)
  let cursors: Array<string | null> = [null]
  let requestedPage = 1

  function resetPagination() {
    page.value = requestedPage = 1
    cursors = [null]
    hasMore.value = false
  }

  function reset() {
    reads.invalidate()
    writes.invalidate()
    entries.value = []
    resetPagination()
    type.value = null
    keyword.value = ''
    hasStoredEntries.value = false
    loaded.value = pending.value = clearing.value = false
    error.value = null
    removing.value = []
  }

  function buildQuery(cursor: string | null): ViewHistoryQuery {
    const query: ViewHistoryQuery = { cursor, size: PAGE_SIZE }
    if (type.value) query.type = type.value
    if (keyword.value) query.keyword = keyword.value
    return query
  }

  async function fetchPage(target: number): Promise<void> {
    if (!isAuthenticated.value || target < 1 || target > cursors.length) return
    const request = reads.begin(true)
    requestedPage = target
    pending.value = true
    error.value = null
    try {
      const result = await fetchViewHistory(buildQuery(cursors[target - 1] ?? null), { apiBase, signal: request.signal })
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

  async function setType(nextType: ViewHistoryMediaType | null) {
    if (clearing.value || type.value === nextType) return
    type.value = nextType
    resetPagination()
    await fetchPage(1)
  }

  async function setKeyword(nextKeyword: string) {
    const normalized = nextKeyword.trim().slice(0, VIEW_HISTORY_MAX_KEYWORD_LENGTH)
    if (clearing.value || keyword.value === normalized) return
    keyword.value = normalized
    resetPagination()
    await fetchPage(1)
  }

  async function resetFilters() {
    if (clearing.value || !hasActiveFilters.value) return
    type.value = null
    keyword.value = ''
    resetPagination()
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
    type: computed(() => type.value), keyword: computed(() => keyword.value),
    hasActiveFilters,
    load, goToPage, retry: () => fetchPage(requestedPage),
    setType, setKeyword, resetFilters, remove, clear
  }
}
