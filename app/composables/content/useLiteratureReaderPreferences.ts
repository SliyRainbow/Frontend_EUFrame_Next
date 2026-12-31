import { computed, getCurrentInstance, getCurrentScope, onMounted, onScopeDispose, watch } from 'vue'
import { useRuntimeConfig, useState } from '#imports'
import { useAuthSession } from '../auth/useAuthSession'
import {
  fetchLiteratureReadingProgress,
  saveLiteratureReadingProgress
} from '../../features/content/api/literatureReadingProgress'
import {
  clampScrollRatio,
  DEFAULT_READER_PREFERENCES,
  isDefaultReaderPreferences,
  mergeReadingProgress,
  normalizeReaderPreferences,
  normalizeReadingProgressMap,
  parseProgressTimestamp,
  recordWorkChapterProgress,
  resolveReaderTypographyVars,
  type LiteratureReaderPreferences,
  type LiteratureReadingProgressEntry,
  type LiteratureReadingProgressMap
} from '../../features/content/model/literatureReaderPreferences'
import { isValidId } from '../../utils/id'

export const READER_PREFERENCES_STORAGE_KEY = 'euframe_literature_reader_prefs_v1'
export const READING_PROGRESS_STORAGE_KEY = 'euframe_literature_reading_progress_v1'
export const READING_PROGRESS_LOCAL_DEBOUNCE_MS = 500
export const READING_PROGRESS_SYNC_THROTTLE_MS = 3_000

export interface SaveReadingProgressOptions {
  scrollRatio?: number
  immediate?: boolean
  updatedAt?: number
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
 * 小说阅读进度记忆：
 * - 访客/离线：仅读写本机 localStorage（最多保留 80 部作品），零未登录 API 请求；
 * - 登录用户：加载时拉取服务端进度并按 updatedAt 合并（last-write-wins），
 *   阅读中节流上报（至多每 3 秒一次），切章/离开页面立即刷新，且不再受 80 部本机上限约束；
 *   所有后台同步静默失败，不打断阅读体验。
 */
export function useLiteratureReadingProgress() {
  const apiBase = useRuntimeConfig().public.apiBase as string | undefined
  const { currentUser } = useAuthSession()

  const progressMap = useState<LiteratureReadingProgressMap>(
    'literature-reading-progress',
    () => ({})
  )
  const syncedProgressMap = useState<LiteratureReadingProgressMap>(
    'literature-reading-progress-server',
    () => ({})
  )
  const syncedUserId = useState<string | null>(
    'literature-reading-progress-user',
    () => null
  )
  const lastSyncedKeys = useState<Record<string, string>>(
    'literature-reading-progress-synced-keys',
    () => ({})
  )

  let lastSentAt = 0
  let localWriteTimer: ReturnType<typeof setTimeout> | undefined
  const pendingLocalWrites = new Map<string, LiteratureReadingProgressEntry>()
  let syncTimer: ReturnType<typeof setTimeout> | undefined
  let pendingSync: { articleId: string; entry: LiteratureReadingProgressEntry; userId: string } | null = null

  function payloadKey(chapterId: string, scrollRatio: number): string {
    return `${chapterId}:${scrollRatio}`
  }

  function clearPendingSync() {
    if (syncTimer !== undefined) {
      clearTimeout(syncTimer)
      syncTimer = undefined
    }
    pendingSync = null
  }

  function ensureAccountScope() {
    const activeUserId = currentUser.value?.id ?? null
    if (syncedUserId.value !== activeUserId) {
      syncedUserId.value = activeUserId
      syncedProgressMap.value = {}
      lastSyncedKeys.value = {}
      clearPendingSync()
    }
  }

  function syncFromStorage() {
    if (typeof window === 'undefined') return
    const stored = readLocalJson(READING_PROGRESS_STORAGE_KEY)
    progressMap.value = stored ? normalizeReadingProgressMap(stored) : {}
  }

  function writeLocalEntry(articleId: string, entry: LiteratureReadingProgressEntry) {
    pendingLocalWrites.delete(articleId)
    const base = normalizeReadingProgressMap(readLocalJson(READING_PROGRESS_STORAGE_KEY) ?? progressMap.value)
    const next = recordWorkChapterProgress(base, articleId, entry.chapterId, entry.updatedAt, entry.scrollRatio)
    progressMap.value = next
    writeLocalJson(READING_PROGRESS_STORAGE_KEY, next)
  }

  function flushLocalWrites() {
    if (localWriteTimer !== undefined) {
      clearTimeout(localWriteTimer)
      localWriteTimer = undefined
    }
    if (pendingLocalWrites.size === 0) return
    const queued = Array.from(pendingLocalWrites.entries())
    pendingLocalWrites.clear()
    let next = normalizeReadingProgressMap(readLocalJson(READING_PROGRESS_STORAGE_KEY) ?? progressMap.value)
    for (const [articleId, entry] of queued) {
      next = recordWorkChapterProgress(next, articleId, entry.chapterId, entry.updatedAt, entry.scrollRatio)
    }
    progressMap.value = next
    writeLocalJson(READING_PROGRESS_STORAGE_KEY, next)
  }

  function scheduleLocalWrite(articleId: string, entry: LiteratureReadingProgressEntry, immediate?: boolean) {
    progressMap.value = {
      ...progressMap.value,
      [articleId]: entry
    }
    pendingLocalWrites.set(articleId, entry)
    if (immediate) {
      flushLocalWrites()
      return
    }
    if (localWriteTimer !== undefined) {
      clearTimeout(localWriteTimer)
    }
    localWriteTimer = setTimeout(() => {
      localWriteTimer = undefined
      flushLocalWrites()
    }, READING_PROGRESS_LOCAL_DEBOUNCE_MS)
  }

  async function pushToServer(
    articleId: string,
    entry: LiteratureReadingProgressEntry,
    userId: string
  ): Promise<void> {
    if ((currentUser.value?.id ?? null) !== userId) return
    const key = payloadKey(entry.chapterId, entry.scrollRatio)
    try {
      const saved = await saveLiteratureReadingProgress(articleId, {
        chapterId: entry.chapterId,
        scrollRatio: entry.scrollRatio,
        updatedAt: entry.updatedAt > 0 ? entry.updatedAt : undefined
      }, { apiBase })
      if ((currentUser.value?.id ?? null) !== userId) return
      lastSyncedKeys.value = {
        ...lastSyncedKeys.value,
        [articleId]: payloadKey(saved.chapterId, saved.scrollRatio)
      }
      // 保留服务端规范化后的记录（若服务端时间更新则同步回内存）
      const canonical: LiteratureReadingProgressEntry = {
        chapterId: saved.chapterId,
        scrollRatio: clampScrollRatio(saved.scrollRatio),
        updatedAt: parseProgressTimestamp(saved.updatedAt) || entry.updatedAt
      }
      const current = syncedProgressMap.value[articleId] ?? null
      if (!current || canonical.updatedAt >= current.updatedAt) {
        syncedProgressMap.value = { ...syncedProgressMap.value, [articleId]: canonical }
      }
    } catch {
      // 静默失败已在请求上声明（silent: true），这里避免未处理拒绝，并保留重试可能
      if (lastSyncedKeys.value[articleId] === key) {
        const nextKeys = { ...lastSyncedKeys.value }
        delete nextKeys[articleId]
        lastSyncedKeys.value = nextKeys
      }
    }
  }

  function flushServerSync() {
    if (syncTimer !== undefined) {
      clearTimeout(syncTimer)
      syncTimer = undefined
    }
    if (!pendingSync) return
    const pending = pendingSync
    pendingSync = null
    if ((currentUser.value?.id ?? null) !== pending.userId) return
    const key = payloadKey(pending.entry.chapterId, pending.entry.scrollRatio)
    if (lastSyncedKeys.value[pending.articleId] === key) return
    lastSentAt = Date.now()
    void pushToServer(pending.articleId, pending.entry, pending.userId)
  }

  function flushProgress() {
    flushLocalWrites()
    flushServerSync()
  }

  if (getCurrentInstance()) {
    onMounted(() => {
      ensureAccountScope()
      syncFromStorage()
    })
  }

  watch(() => currentUser.value?.id ?? null, () => {
    ensureAccountScope()
  })

  if (getCurrentScope()) {
    onScopeDispose(() => {
      flushProgress()
    })
  }

  async function loadProgress(articleId: string): Promise<LiteratureReadingProgressEntry | null> {
    if (typeof window === 'undefined' || !isValidId(articleId)) return null
    ensureAccountScope()
    flushLocalWrites()
    syncFromStorage()
    const local = progressMap.value[articleId] ?? null
    const userId = currentUser.value?.id ?? null
    if (!userId) return local

    let remote: LiteratureReadingProgressEntry | null = null
    try {
      const dto = await fetchLiteratureReadingProgress(articleId, { apiBase })
      if ((currentUser.value?.id ?? null) !== userId) {
        return progressMap.value[articleId] ?? null
      }
      if (dto) {
        remote = {
          chapterId: dto.chapterId,
          scrollRatio: clampScrollRatio(dto.scrollRatio),
          updatedAt: parseProgressTimestamp(dto.updatedAt)
        }
        lastSyncedKeys.value = {
          ...lastSyncedKeys.value,
          [articleId]: payloadKey(remote.chapterId, remote.scrollRatio)
        }
      }
    } catch {
      return syncedProgressMap.value[articleId] ?? local
    }

    const { entry, shouldPushLocal } = mergeReadingProgress(local, remote)
    if (entry) {
      syncedProgressMap.value = { ...syncedProgressMap.value, [articleId]: entry }
      if (!local || entry.updatedAt > local.updatedAt || entry.chapterId !== local.chapterId || entry.scrollRatio !== local.scrollRatio) {
        writeLocalEntry(articleId, entry)
      }
      if (shouldPushLocal) {
        lastSentAt = Date.now()
        void pushToServer(articleId, entry, userId)
      }
    } else if (articleId in syncedProgressMap.value) {
      const nextSynced = { ...syncedProgressMap.value }
      delete nextSynced[articleId]
      syncedProgressMap.value = nextSynced
    }
    return entry
  }

  function saveProgress(
    articleId: string,
    chapterId: string,
    options: SaveReadingProgressOptions = {}
  ) {
    if (typeof window === 'undefined' || !isValidId(articleId) || !isValidId(chapterId)) return
    ensureAccountScope()
    const scrollRatio = clampScrollRatio(options.scrollRatio ?? 0)
    const now = options.updatedAt !== undefined ? parseProgressTimestamp(options.updatedAt) : Date.now()
    const entry: LiteratureReadingProgressEntry = { chapterId, scrollRatio, updatedAt: now }

    scheduleLocalWrite(articleId, entry, options.immediate)

    const userId = currentUser.value?.id ?? null
    if (!userId) return

    syncedProgressMap.value = { ...syncedProgressMap.value, [articleId]: entry }

    const key = payloadKey(chapterId, scrollRatio)
    if (options.immediate) {
      if (pendingSync && pendingSync.articleId !== articleId) {
        flushServerSync()
      } else {
        clearPendingSync()
      }
      if (lastSyncedKeys.value[articleId] === key) return
      lastSentAt = Date.now()
      void pushToServer(articleId, entry, userId)
      return
    }

    if (pendingSync && pendingSync.articleId !== articleId) {
      flushServerSync()
    }
    if (lastSyncedKeys.value[articleId] === key && !pendingSync) return

    const elapsed = Date.now() - lastSentAt
    if (elapsed >= READING_PROGRESS_SYNC_THROTTLE_MS) {
      clearPendingSync()
      lastSentAt = Date.now()
      void pushToServer(articleId, entry, userId)
    } else {
      pendingSync = { articleId, entry, userId }
      if (syncTimer === undefined) {
        syncTimer = setTimeout(() => {
          syncTimer = undefined
          flushServerSync()
        }, Math.max(0, READING_PROGRESS_SYNC_THROTTLE_MS - elapsed))
      }
    }
  }

  function savedProgress(articleId: string): LiteratureReadingProgressEntry | null {
    const local = progressMap.value[articleId] ?? null
    const userId = currentUser.value?.id ?? null
    if (!userId || syncedUserId.value !== userId) return local
    const remote = syncedProgressMap.value[articleId] ?? null
    return mergeReadingProgress(local, remote).entry
  }

  function savedChapterId(articleId: string): string | null {
    return savedProgress(articleId)?.chapterId ?? null
  }

  return {
    progressMap,
    loadProgress,
    saveProgress,
    flushProgress,
    savedProgress,
    savedChapterId
  }
}
