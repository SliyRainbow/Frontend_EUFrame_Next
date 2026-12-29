import { effectScope, nextTick, type EffectScope, type Ref } from 'vue'
import { resetNuxtAppMock } from '#imports'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import {
  READING_PROGRESS_STORAGE_KEY,
  READING_PROGRESS_SYNC_THROTTLE_MS,
  useLiteratureReadingProgress
} from '../../app/composables/content/useLiteratureReaderPreferences'
import {
  fetchLiteratureReadingProgress,
  saveLiteratureReadingProgress
} from '../../app/features/content/api/literatureReadingProgress'
import { ApiError } from '../../app/services/http'

vi.mock('../../app/composables/auth/useAuthSession', async () => {
  const { ref } = await import('vue')
  const session = { currentUser: ref<{ id: string } | null>(null) }
  return { useAuthSession: () => session }
})
vi.mock('../../app/features/content/api/literatureReadingProgress', () => ({
  fetchLiteratureReadingProgress: vi.fn(),
  saveLiteratureReadingProgress: vi.fn()
}))

const session = useAuthSession() as unknown as { currentUser: Ref<{ id: string } | null> }
const fetchProgress = vi.mocked(fetchLiteratureReadingProgress)
const pushProgress = vi.mocked(saveLiteratureReadingProgress)

let scope: EffectScope | undefined
function createComposable() {
  scope = effectScope()
  return scope.run(() => useLiteratureReadingProgress())!
}

describe('useLiteratureReadingProgress', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-29T10:00:00.000Z'))
    window.localStorage.clear()
    resetNuxtAppMock()
    fetchProgress.mockReset()
    pushProgress.mockReset()
    pushProgress.mockImplementation(async (articleId, req) => ({
      articleId: String(articleId),
      chapterId: String(req.chapterId),
      scrollRatio: req.scrollRatio,
      updatedAt: typeof req.updatedAt === 'string'
        ? req.updatedAt
        : new Date(typeof req.updatedAt === 'number' ? req.updatedAt : Date.now()).toISOString()
    }))
    session.currentUser.value = null
  })

  afterEach(() => {
    scope?.stop()
    vi.useRealTimers()
  })

  it('keeps guest users local-only with zero API calls', async () => {
    const progress = createComposable()
    progress.saveProgress('9', '12', { scrollRatio: 0.45 })
    const loaded = await progress.loadProgress('9')

    expect(loaded).toMatchObject({ chapterId: '12', scrollRatio: 0.45 })
    expect(fetchProgress).not.toHaveBeenCalled()
    expect(pushProgress).not.toHaveBeenCalled()
    const stored = JSON.parse(window.localStorage.getItem(READING_PROGRESS_STORAGE_KEY) ?? '{}')
    expect(stored['9']).toMatchObject({ chapterId: '12', scrollRatio: 0.45 })
  })

  it('fetches server progress on load and merges newer local progress to server', async () => {
    session.currentUser.value = { id: '7' }
    window.localStorage.setItem(READING_PROGRESS_STORAGE_KEY, JSON.stringify({
      9: { chapterId: '12', scrollRatio: 0.6, updatedAt: Date.parse('2026-12-29T10:05:00.000Z') }
    }))
    fetchProgress.mockResolvedValue({
      articleId: '9',
      chapterId: '11',
      scrollRatio: 0.2,
      updatedAt: '2026-12-29T10:00:00.000Z'
    })

    const progress = createComposable()
    const merged = await progress.loadProgress('9')

    expect(merged).toEqual({
      chapterId: '12',
      scrollRatio: 0.6,
      updatedAt: Date.parse('2026-12-29T10:05:00.000Z')
    })
    expect(pushProgress).toHaveBeenCalledOnce()
    expect(pushProgress).toHaveBeenCalledWith('9', {
      chapterId: '12',
      scrollRatio: 0.6,
      updatedAt: Date.parse('2026-12-29T10:05:00.000Z')
    }, { apiBase: 'http://localhost:8080' })
  })

  it('adopts newer server progress without pushing back', async () => {
    session.currentUser.value = { id: '7' }
    window.localStorage.setItem(READING_PROGRESS_STORAGE_KEY, JSON.stringify({
      9: { chapterId: '11', scrollRatio: 0.1, updatedAt: Date.parse('2026-12-29T09:00:00.000Z') }
    }))
    fetchProgress.mockResolvedValue({
      articleId: '9',
      chapterId: '15',
      scrollRatio: 0.72,
      updatedAt: '2026-12-29T10:00:00.000Z'
    })

    const progress = createComposable()
    const merged = await progress.loadProgress('9')

    expect(merged).toEqual({
      chapterId: '15',
      scrollRatio: 0.72,
      updatedAt: Date.parse('2026-12-29T10:00:00.000Z')
    })
    expect(pushProgress).not.toHaveBeenCalled()
    expect(progress.savedProgress('9')).toEqual(merged)
  })

  it('throttles rapid scroll updates and flushes pending progress on demand', async () => {
    session.currentUser.value = { id: '7' }
    const progress = createComposable()

    progress.saveProgress('9', '12', { scrollRatio: 0.1 })
    expect(pushProgress).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(500)
    progress.saveProgress('9', '12', { scrollRatio: 0.25 })
    vi.advanceTimersByTime(500)
    progress.saveProgress('9', '12', { scrollRatio: 0.4 })
    expect(pushProgress).toHaveBeenCalledTimes(1)

    // Advancing past throttle window sends only the latest coalesced ratio
    vi.advanceTimersByTime(READING_PROGRESS_SYNC_THROTTLE_MS)
    expect(pushProgress).toHaveBeenCalledTimes(2)
    expect(pushProgress.mock.calls[1]![1]).toMatchObject({ chapterId: '12', scrollRatio: 0.4 })

    // Queue another scroll update and flush immediately (e.g. on pagehide)
    vi.advanceTimersByTime(200)
    progress.saveProgress('9', '12', { scrollRatio: 0.8 })
    expect(pushProgress).toHaveBeenCalledTimes(2)
    progress.flushProgress()
    expect(pushProgress).toHaveBeenCalledTimes(3)
    expect(pushProgress.mock.calls[2]![1]).toMatchObject({ chapterId: '12', scrollRatio: 0.8 })
  })

  it('retains synced progress beyond the 80-work localStorage cap for signed-in users', async () => {
    session.currentUser.value = { id: '7' }
    const progress = createComposable()

    for (let i = 1; i <= 85; i++) {
      progress.saveProgress(String(i), String(i * 10), { scrollRatio: 0.3, immediate: true, updatedAt: i * 1000 })
    }

    const stored = JSON.parse(window.localStorage.getItem(READING_PROGRESS_STORAGE_KEY) ?? '{}')
    expect(Object.keys(stored)).toHaveLength(80)
    expect(stored['1']).toBeUndefined()

    // Work #1 is still retained in signed-in synced memory without eviction
    expect(progress.savedProgress('1')).toEqual({
      chapterId: '10',
      scrollRatio: 0.3,
      updatedAt: 1000
    })
  })

  it('fails silently in the background and clears synced cache on account switch', async () => {
    session.currentUser.value = { id: '7' }
    fetchProgress.mockRejectedValue(new ApiError(503, 'offline'))
    pushProgress.mockRejectedValue(new ApiError(503, 'offline'))

    window.localStorage.setItem(READING_PROGRESS_STORAGE_KEY, JSON.stringify({
      9: { chapterId: '12', scrollRatio: 0.5, updatedAt: 5000 }
    }))

    const progress = createComposable()
    await expect(progress.loadProgress('9')).resolves.toEqual({ chapterId: '12', scrollRatio: 0.5, updatedAt: 5000 })
    expect(() => progress.saveProgress('9', '12', { scrollRatio: 0.7, immediate: true })).not.toThrow()
    await nextTick()

    // Switching account clears user 7's server-only cache
    session.currentUser.value = { id: '8' }
    await nextTick()
    fetchProgress.mockResolvedValue(null)
    window.localStorage.clear()
    await expect(progress.loadProgress('9')).resolves.toBeNull()
  })
})
