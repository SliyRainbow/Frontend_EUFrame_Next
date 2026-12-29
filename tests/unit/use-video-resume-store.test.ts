import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  buildVideoResumeKey,
  formatResumeTimestamp,
  isNearVideoEnd,
  isResumablePosition,
  parseUrlTimestampQuery,
  useVideoResumeStore,
  VIDEO_RESUME_STORAGE_KEY
} from '../../app/composables/content/useVideoResumeStore'

describe('useVideoResumeStore', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    window.localStorage.clear()
  })

  it('keys saved positions by resource ID and episode/part ID independently', () => {
    const store = useVideoResumeStore()
    expect(buildVideoResumeKey('vid-1', 'ep-1')).toBe('vid-1::ep-1')
    expect(buildVideoResumeKey('vid-1', '')).toBe('vid-1::default')
    expect(buildVideoResumeKey('', '')).toBeNull()

    expect(store.save('vid-1', 'ep-1', 42.5, 300, 1000)).toBe(true)
    expect(store.save('vid-1', 'ep-2', 120, 600, 2000)).toBe(true)

    expect(store.get('vid-1', 'ep-1')).toEqual({ seconds: 42.5, duration: 300, updatedAt: 1000 })
    expect(store.get('vid-1', 'ep-2')).toEqual({ seconds: 120, duration: 600, updatedAt: 2000 })

    store.clear('vid-1', 'ep-1')
    expect(store.get('vid-1', 'ep-1')).toBeNull()
    expect(store.get('vid-1', 'ep-2')).toEqual({ seconds: 120, duration: 600, updatedAt: 2000 })
  })

  it('evaluates restore threshold bounds (skipping near-start and near-end)', () => {
    // Near-start (< 5s)
    expect(isResumablePosition(0, 300)).toBe(false)
    expect(isResumablePosition(4.9, 300)).toBe(false)
    expect(isResumablePosition(5, 300)).toBe(true)

    // Near-end (>= 95% of duration) on long video
    expect(isResumablePosition(569, 600)).toBe(true)
    expect(isResumablePosition(570, 600)).toBe(false)
    expect(isNearVideoEnd(570, 600)).toBe(true)

    // Near-end (< 10s before end) on shorter video
    expect(isResumablePosition(50, 60)).toBe(true)
    expect(isResumablePosition(50.5, 60)).toBe(false)
    expect(isNearVideoEnd(50.5, 60)).toBe(true)

    // Very short clip (< 15s) is never resumable
    expect(isResumablePosition(5, 12)).toBe(false)

    // Invalid / non-finite numbers
    expect(isResumablePosition(Number.NaN, 300)).toBe(false)
    expect(isResumablePosition(30, 0)).toBe(false)
  })

  it('evicts least-recently-updated entries when exceeding the LRU cap', () => {
    const store = useVideoResumeStore({ maxEntries: 3 })

    store.save('vid-1', 'ep-1', 15, 300, 100)
    store.save('vid-1', 'ep-2', 25, 300, 200)
    store.save('vid-1', 'ep-3', 35, 300, 300)
    // Touch ep-1 so it becomes the most recently updated entry
    store.save('vid-1', 'ep-1', 45, 300, 400)
    // Adding ep-4 should evict ep-2 (oldest updatedAt = 200)
    store.save('vid-1', 'ep-4', 55, 300, 500)

    const all = store.readAll()
    expect(Object.keys(all)).toHaveLength(3)
    expect(store.get('vid-1', 'ep-2')).toBeNull()
    expect(store.get('vid-1', 'ep-1')?.seconds).toBe(45)
    expect(store.get('vid-1', 'ep-3')?.seconds).toBe(35)
    expect(store.get('vid-1', 'ep-4')?.seconds).toBe(55)
  })

  it('recovers gracefully from corrupted JSON and malformed entries in localStorage', () => {
    const store = useVideoResumeStore()

    window.localStorage.setItem(VIDEO_RESUME_STORAGE_KEY, '{not-valid-json')
    expect(store.get('vid-1', 'ep-1')).toBeNull()
    expect(store.readAll()).toEqual({})

    window.localStorage.setItem(VIDEO_RESUME_STORAGE_KEY, JSON.stringify({
      'vid-1::ep-bad': { seconds: 'oops', duration: 100, updatedAt: 1 },
      'vid-1::ep-neg': { seconds: -5, duration: 100, updatedAt: 1 },
      'vid-1::ep-good': { seconds: 60, duration: 300, updatedAt: 500 }
    }))
    expect(store.get('vid-1', 'ep-bad')).toBeNull()
    expect(store.get('vid-1', 'ep-neg')).toBeNull()
    expect(store.get('vid-1', 'ep-good')).toEqual({ seconds: 60, duration: 300, updatedAt: 500 })

    // Saving overwrites corrupted payload cleanly
    window.localStorage.setItem(VIDEO_RESUME_STORAGE_KEY, '[]')
    expect(store.save('vid-1', 'ep-1', 30, 200, 999)).toBe(true)
    expect(store.get('vid-1', 'ep-1')).toEqual({ seconds: 30, duration: 200, updatedAt: 999 })
  })

  it('handles localStorage quota errors gracefully without throwing', () => {
    const store = useVideoResumeStore()
    store.save('vid-1', 'ep-1', 20, 300, 100)

    const originalSetItem = window.localStorage.setItem.bind(window.localStorage)
    let calls = 0
    vi.spyOn(window.localStorage, 'setItem').mockImplementation((key: string, value: string) => {
      calls += 1
      if (calls === 1) {
        throw new DOMException('QuotaExceededError', 'QuotaExceededError')
      }
      originalSetItem(key, value)
    })

    // First write fails with quota error -> falls back to storing only the latest entry
    expect(store.save('vid-1', 'ep-2', 45, 300, 200)).toBe(true)
    expect(store.get('vid-1', 'ep-2')?.seconds).toBe(45)
    expect(store.get('vid-1', 'ep-1')).toBeNull()

    // Even if every setItem throws, save returns false without throwing
    vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('QuotaExceededError', 'QuotaExceededError')
    })
    expect(() => store.save('vid-1', 'ep-3', 80, 300, 300)).not.toThrow()
    expect(store.save('vid-1', 'ep-3', 80, 300, 300)).toBe(false)
  })

  it('is SSR-safe when window is unavailable', () => {
    vi.stubGlobal('window', undefined)
    const store = useVideoResumeStore()
    expect(store.get('vid-1', 'ep-1')).toBeNull()
    expect(store.readAll()).toEqual({})
    expect(store.save('vid-1', 'ep-1', 40, 300, 1000)).toBe(false)
    expect(() => store.clear('vid-1', 'ep-1')).not.toThrow()
  })

  it('parses URL timestamp query parameters and formats resume timestamps', () => {
    expect(parseUrlTimestampQuery({})).toBeNull()
    expect(parseUrlTimestampQuery({ t: '90' })).toBe(90)
    expect(parseUrlTimestampQuery({ t: '0' })).toBe(0)
    expect(parseUrlTimestampQuery({ t: '1m30s' })).toBe(90)
    expect(parseUrlTimestampQuery({ t: '1h2m3s' })).toBe(3723)
    expect(parseUrlTimestampQuery({ time: '02:15' })).toBe(135)
    expect(parseUrlTimestampQuery({ start: '1:02:03' })).toBe(3723)
    expect(parseUrlTimestampQuery({ t: 'invalid' })).toBeNull()

    expect(formatResumeTimestamp(0)).toBe('00:00')
    expect(formatResumeTimestamp(95)).toBe('01:35')
    expect(formatResumeTimestamp(3665)).toBe('01:01:05')
  })
})
