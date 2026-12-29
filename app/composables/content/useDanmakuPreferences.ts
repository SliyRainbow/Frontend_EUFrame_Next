import { computed, onMounted } from 'vue'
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

export type AddDanmakuKeywordError = 'empty' | 'duplicate' | 'limit'
export type AddDanmakuRegexError = DanmakuRegexErrorCode | 'duplicate' | 'limit'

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

  onMounted(() => {
    const stored = readLocalJson(DANMAKU_PREFERENCES_STORAGE_KEY)
    preferences.value = stored ? normalizeDanmakuPreferences(stored) : createDefaultDanmakuPreferences()
  })

  function persist(next: DanmakuPreferences) {
    const normalized = normalizeDanmakuPreferences(next)
    preferences.value = normalized
    writeLocalJson(DANMAKU_PREFERENCES_STORAGE_KEY, normalized)
  }

  const compiledRegexes = computed(() => compileDanmakuRegexes(preferences.value.shield.regexes))

  function setModeAllowed(mode: DanmakuMode, allowed: boolean) {
    const shield = { ...preferences.value.shield }
    if (mode === 0) shield.allowScroll = allowed
    else if (mode === 1) shield.allowTop = allowed
    else shield.allowBottom = allowed
    persist({ ...preferences.value, shield })
  }

  function addKeyword(raw: string): { ok: true } | { ok: false; error: AddDanmakuKeywordError } {
    const trimmed = raw.trim().slice(0, DANMAKU_MAX_KEYWORD_LENGTH)
    if (!trimmed) return { ok: false, error: 'empty' }
    if (preferences.value.shield.keywords.length >= DANMAKU_MAX_KEYWORDS) {
      return { ok: false, error: 'limit' }
    }
    const lower = trimmed.toLowerCase()
    if (preferences.value.shield.keywords.some(k => k.toLowerCase() === lower)) {
      return { ok: false, error: 'duplicate' }
    }
    persist({
      ...preferences.value,
      shield: {
        ...preferences.value.shield,
        keywords: [...preferences.value.shield.keywords, trimmed]
      }
    })
    return { ok: true }
  }

  function removeKeyword(keyword: string) {
    persist({
      ...preferences.value,
      shield: {
        ...preferences.value.shield,
        keywords: preferences.value.shield.keywords.filter(item => item !== keyword)
      }
    })
  }

  function addRegex(raw: string): { ok: true } | { ok: false; error: AddDanmakuRegexError } {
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
    persist({
      ...preferences.value,
      shield: {
        ...preferences.value.shield,
        regexes: [...preferences.value.shield.regexes, validated.pattern]
      }
    })
    return { ok: true }
  }

  function removeRegex(pattern: string) {
    persist({
      ...preferences.value,
      shield: {
        ...preferences.value.shield,
        regexes: preferences.value.shield.regexes.filter(item => item !== pattern)
      }
    })
  }

  function updateDisplay(patch: Partial<DanmakuDisplaySettings>) {
    persist({
      ...preferences.value,
      display: {
        ...preferences.value.display,
        ...patch
      }
    })
  }

  function resetPreferences() {
    persist(createDefaultDanmakuPreferences())
  }

  function isDanmakuAllowed(item: { text?: string; mode?: number }): boolean {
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
    resetPreferences,
    isDanmakuAllowed
  }
}
