import { computed, getCurrentInstance, getCurrentScope, onMounted, onScopeDispose } from 'vue'
import { useState } from '#imports'
import {
  compileDanmakuRegexes,
  createDefaultDanmakuPreferences,
  DANMAKU_MAX_KEYWORD_LENGTH,
  DANMAKU_MAX_KEYWORDS,
  DANMAKU_MAX_REGEXES,
  normalizeDanmakuPreferences,
  shouldAllowDanmaku,
  validateDanmakuRegex,
  type DanmakuDisplaySettings,
  type DanmakuMode,
  type DanmakuPreferences,
  type DanmakuRegexErrorCode
} from '../../features/content/model/danmakuPreferences'

export const DANMAKU_PREFERENCES_STORAGE_KEY = 'euframe_danmaku_preferences_v1'
export const DANMAKU_DISPLAY_SAVE_DEBOUNCE_MS = 250

export type AddDanmakuKeywordError = 'empty' | 'duplicate' | 'limit'
export type AddDanmakuRegexError = DanmakuRegexErrorCode | 'duplicate' | 'limit'

export interface UpdateDanmakuDisplayOptions {
  immediate?: boolean
}

function readLocalJson(key: string): unknown {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function writeLocalJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Fallback to in-memory session state if storage is unavailable.
  }
}

/**
 * Locally persisted danmaku shield filters and display settings.
 * Hydrates from localStorage on client mount to prevent SSR mismatches.
 */
export function useDanmakuPreferences() {
  const preferences = useState<DanmakuPreferences>(
    'video-danmaku-preferences',
    createDefaultDanmakuPreferences
  )

  let persistTimer: ReturnType<typeof setTimeout> | null = null
  let pendingPersistValue: DanmakuPreferences | null = null

  function cancelPendingPersist() {
    if (persistTimer !== null) {
      clearTimeout(persistTimer)
      persistTimer = null
    }
    pendingPersistValue = null
  }

  function flushPreferences() {
    if (persistTimer !== null) {
      clearTimeout(persistTimer)
      persistTimer = null
    }
    if (pendingPersistValue !== null) {
      const toWrite = pendingPersistValue
      pendingPersistValue = null
      writeLocalJson(DANMAKU_PREFERENCES_STORAGE_KEY, toWrite)
    }
  }

  if (getCurrentInstance()) {
    onMounted(() => {
      const stored = readLocalJson(DANMAKU_PREFERENCES_STORAGE_KEY)
      preferences.value = stored ? normalizeDanmakuPreferences(stored) : createDefaultDanmakuPreferences()
    })
  }

  if (getCurrentScope()) {
    onScopeDispose(() => {
      flushPreferences()
    })
  }

  function persistImmediate(next: DanmakuPreferences, preserve?: 'display' | 'shield') {
    cancelPendingPersist()
    const normalized = normalizeDanmakuPreferences(next)
    const updated: DanmakuPreferences = preserve === 'display'
      ? { shield: normalized.shield, display: preferences.value.display }
      : preserve === 'shield'
        ? { shield: preferences.value.shield, display: normalized.display }
        : normalized
    preferences.value = updated
    writeLocalJson(DANMAKU_PREFERENCES_STORAGE_KEY, updated)
  }

  function persistDisplayDebounced(next: DanmakuPreferences) {
    const normalized = normalizeDanmakuPreferences(next)
    const updated: DanmakuPreferences = {
      shield: preferences.value.shield,
      display: normalized.display
    }
    preferences.value = updated
    pendingPersistValue = updated
    if (persistTimer !== null) {
      clearTimeout(persistTimer)
    }
    persistTimer = setTimeout(() => {
      flushPreferences()
    }, DANMAKU_DISPLAY_SAVE_DEBOUNCE_MS)
  }

  const compiledRegexes = computed(() => compileDanmakuRegexes(preferences.value.shield.regexes))

  function setModeAllowed(mode: DanmakuMode, allowed: boolean) {
    const shield = { ...preferences.value.shield }
    if (mode === 0) shield.allowScroll = allowed
    else if (mode === 1) shield.allowTop = allowed
    else shield.allowBottom = allowed
    persistImmediate({ ...preferences.value, shield }, 'display')
  }

  function addKeyword(raw: string): { ok: true } | { ok: false, error: AddDanmakuKeywordError } {
    const trimmed = raw.trim().slice(0, DANMAKU_MAX_KEYWORD_LENGTH)
    if (!trimmed) return { ok: false, error: 'empty' }
    if (preferences.value.shield.keywords.length >= DANMAKU_MAX_KEYWORDS) {
      return { ok: false, error: 'limit' }
    }
    const lower = trimmed.toLowerCase()
    if (preferences.value.shield.keywords.some(k => k.toLowerCase() === lower)) {
      return { ok: false, error: 'duplicate' }
    }
    persistImmediate({
      ...preferences.value,
      shield: {
        ...preferences.value.shield,
        keywords: [...preferences.value.shield.keywords, trimmed]
      }
    }, 'display')
    return { ok: true }
  }

  function removeKeyword(keyword: string) {
    persistImmediate({
      ...preferences.value,
      shield: {
        ...preferences.value.shield,
        keywords: preferences.value.shield.keywords.filter(item => item !== keyword)
      }
    }, 'display')
  }

  function addRegex(raw: string): { ok: true } | { ok: false, error: AddDanmakuRegexError } {
    if (preferences.value.shield.regexes.length >= DANMAKU_MAX_REGEXES) {
      return { ok: false, error: 'limit' }
    }
    const validated = validateDanmakuRegex(raw)
    if (!validated.ok) {
      return { ok: false, error: 'error' in validated ? validated.error : 'invalid' }
    }
    if (preferences.value.shield.regexes.includes(validated.pattern)) {
      return { ok: false, error: 'duplicate' }
    }
    persistImmediate({
      ...preferences.value,
      shield: {
        ...preferences.value.shield,
        regexes: [...preferences.value.shield.regexes, validated.pattern]
      }
    }, 'display')
    return { ok: true }
  }

  function removeRegex(pattern: string) {
    persistImmediate({
      ...preferences.value,
      shield: {
        ...preferences.value.shield,
        regexes: preferences.value.shield.regexes.filter(item => item !== pattern)
      }
    }, 'display')
  }

  function updateDisplay(
    patch: Partial<DanmakuDisplaySettings>,
    options: UpdateDanmakuDisplayOptions = {}
  ) {
    const next: DanmakuPreferences = {
      ...preferences.value,
      display: {
        ...preferences.value.display,
        ...patch
      }
    }
    if (options.immediate) {
      persistImmediate(next, 'shield')
    } else {
      persistDisplayDebounced(next)
    }
  }

  function resetPreferences() {
    persistImmediate(createDefaultDanmakuPreferences())
  }

  function isDanmakuAllowed(item: { text?: string, mode?: number }): boolean {
    return shouldAllowDanmaku(item, preferences.value, compiledRegexes.value)
  }

  return {
    preferences,
    compiledRegexes,
    setModeAllowed,
    addKeyword,
    removeKeyword,
    addRegex,
    removeRegex,
    updateDisplay,
    flushPreferences,
    resetPreferences,
    isDanmakuAllowed
  }
}
