export const VIDEO_RESUME_STORAGE_KEY = 'euframe_video_resume_v1'
export const VIDEO_RESUME_MAX_ENTRIES = 100
export const VIDEO_RESUME_MIN_SECONDS = 5
export const VIDEO_RESUME_MAX_RATIO = 0.95
export const VIDEO_RESUME_END_MARGIN_SECONDS = 10
export const VIDEO_RESUME_SAVE_INTERVAL_MS = 5_000

export interface VideoResumeEntry {
  seconds: number
  duration: number
  updatedAt: number
}

export interface VideoResumeStoreOptions {
  maxEntries?: number
}

function isClientStorageAvailable(): boolean {
  if (typeof import.meta !== 'undefined' && import.meta.server) return false
  if (typeof window === 'undefined') return false
  try {
    return typeof window.localStorage !== 'undefined'
  } catch {
    return false
  }
}

export function buildVideoResumeKey(resourceId?: string | null, episodeId?: string | null): string | null {
  const res = typeof resourceId === 'string' ? resourceId.trim() : ''
  const ep = typeof episodeId === 'string' ? episodeId.trim() : ''
  if (!res && !ep) return null
  return `${res || 'default'}::${ep || 'default'}`
}

export function isResumablePosition(seconds: number, duration: number): boolean {
  if (!Number.isFinite(seconds) || !Number.isFinite(duration)) return false
  if (duration <= 0 || seconds < VIDEO_RESUME_MIN_SECONDS) return false
  if (seconds >= duration * VIDEO_RESUME_MAX_RATIO) return false
  if (duration - seconds < VIDEO_RESUME_END_MARGIN_SECONDS) return false
  return true
}

export function isNearVideoEnd(seconds: number, duration: number): boolean {
  if (!Number.isFinite(seconds) || !Number.isFinite(duration) || duration <= 0) return false
  return seconds >= duration * VIDEO_RESUME_MAX_RATIO || duration - seconds < VIDEO_RESUME_END_MARGIN_SECONDS
}

export function formatResumeTimestamp(seconds: number): string {
  const total = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

function parseSingleTimestampValue(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  if (/^\d+(?:\.\d+)?s?$/i.test(trimmed)) {
    const num = Number(trimmed.replace(/s$/i, ''))
    return Number.isFinite(num) && num >= 0 ? num : null
  }

  const hmsMatch = trimmed.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?$/i)
  if (hmsMatch && (hmsMatch[1] || hmsMatch[2] || hmsMatch[3])) {
    const hours = hmsMatch[1] ? Number(hmsMatch[1]) : 0
    const minutes = hmsMatch[2] ? Number(hmsMatch[2]) : 0
    const secs = hmsMatch[3] ? Number(hmsMatch[3]) : 0
    const total = hours * 3600 + minutes * 60 + secs
    return Number.isFinite(total) && total >= 0 ? total : null
  }

  const colonMatch = trimmed.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/)
  if (colonMatch) {
    const first = Number(colonMatch[1])
    const second = Number(colonMatch[2])
    const third = colonMatch[3] !== undefined ? Number(colonMatch[3]) : null
    const total = third !== null
      ? first * 3600 + second * 60 + third
      : first * 60 + second
    return Number.isFinite(total) && total >= 0 ? total : null
  }

  return null
}

/**
 * Parses explicit URL timestamp query parameters (`t`, `time`, `start`) in seconds.
 * Returns `null` when no valid explicit timestamp parameter is present.
 */
export function parseUrlTimestampQuery(query: Record<string, unknown> | null | undefined): number | null {
  if (!query) return null
  for (const paramName of ['t', 'time', 'start']) {
    const rawValue = query[paramName]
    const first = Array.isArray(rawValue) ? rawValue[0] : rawValue
    if (typeof first === 'number' && Number.isFinite(first) && first >= 0) {
      return first
    }
    if (typeof first === 'string') {
      const parsed = parseSingleTimestampValue(first)
      if (parsed !== null) return parsed
    }
  }
  return null
}

function isValidEntry(value: unknown): value is VideoResumeEntry {
  if (!value || typeof value !== 'object') return false
  const record = value as Record<string, unknown>
  return typeof record.seconds === 'number'
    && Number.isFinite(record.seconds)
    && record.seconds >= 0
    && typeof record.duration === 'number'
    && Number.isFinite(record.duration)
    && record.duration >= 0
    && typeof record.updatedAt === 'number'
    && Number.isFinite(record.updatedAt)
    && record.updatedAt >= 0
}

function pruneEntries(entries: Record<string, VideoResumeEntry>, maxEntries: number): Record<string, VideoResumeEntry> {
  const keys = Object.keys(entries)
  if (keys.length <= maxEntries) return entries
  const sorted = keys
    .map((key) => [key, entries[key]!] as const)
    .sort((a, b) => b[1].updatedAt - a[1].updatedAt)
    .slice(0, Math.max(1, maxEntries))
  return Object.fromEntries(sorted)
}

function readEntriesFromStorage(): Record<string, VideoResumeEntry> {
  if (!isClientStorageAvailable()) return {}
  try {
    const raw = window.localStorage.getItem(VIDEO_RESUME_STORAGE_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const sanitized: Record<string, VideoResumeEntry> = {}
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (key && isValidEntry(value)) {
        sanitized[key] = {
          seconds: value.seconds,
          duration: value.duration,
          updatedAt: value.updatedAt
        }
      }
    }
    return sanitized
  } catch {
    return {}
  }
}

function writeEntriesToStorage(entries: Record<string, VideoResumeEntry>, fallbackKey?: string): boolean {
  if (!isClientStorageAvailable()) return false
  try {
    if (Object.keys(entries).length === 0) {
      window.localStorage.removeItem(VIDEO_RESUME_STORAGE_KEY)
      return true
    }
    window.localStorage.setItem(VIDEO_RESUME_STORAGE_KEY, JSON.stringify(entries))
    return true
  } catch {
    // Handle QuotaExceededError gracefully by attempting to persist only the latest entry.
    if (fallbackKey && entries[fallbackKey]) {
      try {
        window.localStorage.setItem(VIDEO_RESUME_STORAGE_KEY, JSON.stringify({ [fallbackKey]: entries[fallbackKey] }))
        return true
      } catch {
        return false
      }
    }
    return false
  }
}

/**
 * Bounded localStorage store for per-episode video playback resume positions.
 * Uses an LRU cap by `updatedAt`, SSR-safe guards, and resilient JSON/quota handling.
 */
export function useVideoResumeStore(options: VideoResumeStoreOptions = {}) {
  const maxEntries = Math.max(1, Math.floor(options.maxEntries ?? VIDEO_RESUME_MAX_ENTRIES))

  function readAll(): Record<string, VideoResumeEntry> {
    return readEntriesFromStorage()
  }

  function get(resourceId?: string | null, episodeId?: string | null): VideoResumeEntry | null {
    const key = buildVideoResumeKey(resourceId, episodeId)
    if (!key) return null
    const entries = readEntriesFromStorage()
    return entries[key] ?? null
  }

  function save(
    resourceId: string | null | undefined,
    episodeId: string | null | undefined,
    seconds: number,
    duration: number,
    now = Date.now()
  ): boolean {
    const key = buildVideoResumeKey(resourceId, episodeId)
    if (!key || !Number.isFinite(seconds) || seconds < 0 || !Number.isFinite(duration) || duration < 0) {
      return false
    }
    const entries = readEntriesFromStorage()
    entries[key] = {
      seconds,
      duration,
      updatedAt: Number.isFinite(now) ? now : Date.now()
    }
    const bounded = pruneEntries(entries, maxEntries)
    return writeEntriesToStorage(bounded, key)
  }

  function clear(resourceId?: string | null, episodeId?: string | null): void {
    const key = buildVideoResumeKey(resourceId, episodeId)
    if (!key) return
    const entries = readEntriesFromStorage()
    if (!(key in entries)) return
    const { [key]: _removed, ...rest } = entries
    writeEntriesToStorage(rest)
  }

  return {
    get,
    save,
    clear,
    readAll
  }
}
