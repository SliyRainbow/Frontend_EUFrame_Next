import { computed, onMounted } from 'vue'
import { useState } from '#imports'
import {
  DEFAULT_READER_PREFERENCES,
  isDefaultReaderPreferences,
  normalizeReaderPreferences,
  normalizeReadingProgressMap,
  recordWorkChapterProgress,
  resolveReaderTypographyVars,
  type LiteratureReaderPreferences,
  type LiteratureReadingProgressMap
} from '../../features/content/model/literature-reader-preferences'

export const READER_PREFERENCES_STORAGE_KEY = 'euframe_literature_reader_prefs_v1'
export const READING_PROGRESS_STORAGE_KEY = 'euframe_literature_reading_progress_v1'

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
    // 隐私模式或存储配额耗尽时静默降级为当次会话内存态
  }
}

/**
 * 小说阅读器排版设置（字体、字号、段落格式、纸张底色）。
 * SSR 阶段固定返回默认偏好，客户端挂载后同步本机存储，杜绝水合闪烁与不匹配。
 */
export function useLiteratureReaderPreferences() {
  const preferences = useState<LiteratureReaderPreferences>(
    'literature-reader-preferences',
    () => ({ ...DEFAULT_READER_PREFERENCES })
  )

  onMounted(() => {
    const stored = readLocalJson(READER_PREFERENCES_STORAGE_KEY)
    preferences.value = stored ? normalizeReaderPreferences(stored) : { ...DEFAULT_READER_PREFERENCES }
  })

  function updatePreferences(patch: Partial<LiteratureReaderPreferences>) {
    const next = normalizeReaderPreferences({ ...preferences.value, ...patch })
    preferences.value = next
    writeLocalJson(READER_PREFERENCES_STORAGE_KEY, next)
  }

  function resetPreferences() {
    const next = { ...DEFAULT_READER_PREFERENCES }
    preferences.value = next
    writeLocalJson(READER_PREFERENCES_STORAGE_KEY, next)
  }

  const isDefault = computed(() => isDefaultReaderPreferences(preferences.value))
  const typographyVars = computed(() => resolveReaderTypographyVars(preferences.value))

  return {
    preferences,
    isDefault,
    typographyVars,
    updatePreferences,
    resetPreferences
  }
}

/**
 * 本机小说章节阅读记忆：作品导读页据此展示「继续阅读 · 第 X 章」。
 */
export function useLiteratureReadingProgress() {
  const progressMap = useState<LiteratureReadingProgressMap>(
    'literature-reading-progress',
    () => ({})
  )

  function syncFromStorage() {
    if (typeof window === 'undefined') return
    const stored = readLocalJson(READING_PROGRESS_STORAGE_KEY)
    progressMap.value = stored ? normalizeReadingProgressMap(stored) : {}
  }

  onMounted(syncFromStorage)

  function saveProgress(articleId: string, chapterId: string) {
    if (typeof window === 'undefined') return
    const base = normalizeReadingProgressMap(readLocalJson(READING_PROGRESS_STORAGE_KEY) ?? progressMap.value)
    const next = recordWorkChapterProgress(base, articleId, chapterId)
    progressMap.value = next
    writeLocalJson(READING_PROGRESS_STORAGE_KEY, next)
  }

  function savedChapterId(articleId: string): string | null {
    return progressMap.value[articleId]?.chapterId ?? null
  }

  return {
    progressMap,
    saveProgress,
    savedChapterId
  }
}
