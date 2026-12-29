import { computed, getCurrentInstance, onMounted, toValue, type MaybeRefOrGetter } from 'vue'
import { useState } from '#imports'

export type SearchHistoryMode = 'content' | 'mall'

export const SEARCH_HISTORY_MAX_ITEMS = 10
export const SEARCH_HISTORY_MAX_LENGTH = 100
export const SEARCH_HISTORY_STORAGE_PREFIX = 'euframe_search_history_v1'

interface SearchHistoryStore {
  content: string[]
  mall: string[]
}

export function searchHistoryStorageKey(mode: SearchHistoryMode): string {
  return `${SEARCH_HISTORY_STORAGE_PREFIX}:${mode}`
}

/**
 * Trim and collapse internal whitespace; reject empty or overly long queries.
 */
export function normalizeSearchHistoryTerm(raw: string): string | null {
  if (typeof raw !== 'string') return null
  const normalized = raw.trim().replace(/\s+/g, ' ')
  if (!normalized || normalized.length > SEARCH_HISTORY_MAX_LENGTH) return null
  return normalized
}

/**
 * Normalize and deduplicate a persisted list of search history terms (case-insensitive, max 10).
 */
export function normalizeSearchHistoryList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const result: string[] = []
  const seen = new Set<string>()
  for (const entry of raw) {
    if (typeof entry !== 'string') continue
    const normalized = normalizeSearchHistoryTerm(entry)
    if (!normalized) continue
    const key = normalized.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    result.push(normalized)
    if (result.length >= SEARCH_HISTORY_MAX_ITEMS) break
  }
  return result
}

function readModeHistory(mode: SearchHistoryMode): string[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(searchHistoryStorageKey(mode))
    return raw ? normalizeSearchHistoryList(JSON.parse(raw)) : []
  } catch {
    return []
  }
}

function writeModeHistory(mode: SearchHistoryMode, items: string[]): void {
  if (typeof window === 'undefined') return
  try {
    if (items.length === 0) {
      window.localStorage.removeItem(searchHistoryStorageKey(mode))
    } else {
      window.localStorage.setItem(searchHistoryStorageKey(mode), JSON.stringify(items))
    }
  } catch {
    // Fallback to in-memory session state when localStorage is unavailable or full.
  }
}

/**
 * Locally persisted recent search queries separated by search mode (`content` vs `mall`).
 * Hydrates from localStorage on client mount to prevent SSR hydration mismatches.
 */
export function useSearchHistory(mode: MaybeRefOrGetter<SearchHistoryMode> = 'content') {
  const store = useState<SearchHistoryStore>('search-history-store', () => ({
    content: [],
    mall: []
  }))

  const activeMode = computed<SearchHistoryMode>(() => toValue(mode))
  const items = computed<string[]>(() => store.value[activeMode.value])

  function hydrate(targetMode?: SearchHistoryMode) {
    if (typeof window === 'undefined') return
    if (targetMode) {
      store.value = {
        ...store.value,
        [targetMode]: readModeHistory(targetMode)
      }
      return
    }
    store.value = {
      content: readModeHistory('content'),
      mall: readModeHistory('mall')
    }
  }

  if (getCurrentInstance()) {
    onMounted(() => {
      hydrate()
    })
  }

  function updateMode(targetMode: SearchHistoryMode, next: string[]) {
    const normalized = normalizeSearchHistoryList(next)
    store.value = {
      ...store.value,
      [targetMode]: normalized
    }
    writeModeHistory(targetMode, normalized)
  }

  function add(raw: string, targetMode: SearchHistoryMode = activeMode.value): boolean {
    const normalized = normalizeSearchHistoryTerm(raw)
    if (!normalized) return false
    const key = normalized.toLowerCase()
    const current = store.value[targetMode]
    const next = [
      normalized,
      ...current.filter(item => item.toLowerCase() !== key)
    ].slice(0, SEARCH_HISTORY_MAX_ITEMS)
    updateMode(targetMode, next)
    return true
  }

  function remove(target: string, targetMode: SearchHistoryMode = activeMode.value): void {
    const normalized = normalizeSearchHistoryTerm(target)
    if (!normalized) return
    const key = normalized.toLowerCase()
    const next = store.value[targetMode].filter(item => item.toLowerCase() !== key)
    updateMode(targetMode, next)
  }

  function clear(targetMode: SearchHistoryMode = activeMode.value): void {
    updateMode(targetMode, [])
  }

  return {
    items,
    activeMode,
    add,
    remove,
    clear,
    hydrate
  }
}
