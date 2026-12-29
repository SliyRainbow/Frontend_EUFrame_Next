/**
 * 浏览历史的状态层。
 *
 * 最要紧的是两条：换了登录的人，上一个人的历史必须整份作废，在途的应答也不能写回来；
 * 删除仅在服务端确认后移除；页码与在途请求不能跨账号保留。
 * 清空不可恢复，所以只在服务端确认之后才清列表。
 */
import { effectScope, nextTick, type Ref } from 'vue'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import { useViewHistory } from '../../app/composables/recommendation/useViewHistory'
import { clearViewHistory, fetchViewHistory, removeViewHistoryEntry } from '../../app/features/recommendation/api/viewHistory'
import type { ViewHistoryEntry, ViewHistoryPage } from '../../app/features/recommendation/model/recommendation'

vi.mock('../../app/composables/auth/useAuthSession', async () => {
  const { ref } = await import('vue')
  const session = { isAuthenticated: ref(true), sessionKey: ref('1:7:USER') }
  return { useAuthSession: () => session }
})
vi.mock('../../app/features/recommendation/api/viewHistory', () => ({
  fetchViewHistory: vi.fn(),
  removeViewHistoryEntry: vi.fn(),
  clearViewHistory: vi.fn()
}))

const session = useAuthSession() as unknown as { isAuthenticated: Ref<boolean>, sessionKey: Ref<string> }
const fetchPage = vi.mocked(fetchViewHistory)
const removeEntry = vi.mocked(removeViewHistoryEntry)
const clearAll = vi.mocked(clearViewHistory)

function entry(id: string, viewedAt: string): ViewHistoryEntry {
  return {
    viewedAt,
    content: {
      id, authorId: '7', title: `作品 ${id}`, coverUrl: null, summary: null, type: 'VIDEO',
      viewCount: 0, likeCount: 0, commentCount: 0, favoriteCount: 0,
      createdAt: null, authorNickname: '小明', authorAvatar: null, tags: []
    }
  }
}

function page(entries: ViewHistoryEntry[], nextCursor: string | null = null): ViewHistoryPage {
  return { entries, nextCursor, hasMore: nextCursor !== null, hasStoredEntries: entries.length > 0 }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

const ids = (history: ReturnType<typeof useViewHistory>) => history.entries.value.map(item => item.content.id)

const A = entry('1', '2026-09-24T12:00:00Z')
const B = entry('2', '2026-09-24T11:00:00Z')
const C = entry('3', '2026-09-24T10:00:00Z')
const D = entry('4', '2026-09-24T09:00:00Z')

describe('useViewHistory', () => {
  let scope: ReturnType<typeof effectScope>
  let account = 0

  function setup() {
    scope = effectScope()
    return scope.run(() => useViewHistory())!
  }

  beforeEach(() => {
    fetchPage.mockReset()
    removeEntry.mockReset()
    clearAll.mockReset()
    session.isAuthenticated.value = true
    session.sessionKey.value = `${++account}:7:USER`
  })

  afterEach(() => scope?.stop())

  it('replaces the current page using the next cursor', async () => {
    fetchPage
      .mockResolvedValueOnce(page([A, B], 'h1|2'))
      .mockResolvedValueOnce(page([B, C], null))
    const history = setup()

    await history.load()
    await history.goToPage(2)

    expect(fetchPage).toHaveBeenNthCalledWith(1, { cursor: null, size: 20 }, expect.anything())
    expect(fetchPage).toHaveBeenNthCalledWith(2, { cursor: 'h1|2', size: 20 }, expect.anything())
    expect(ids(history)).toEqual(['2', '3'])
    expect(history.page.value).toBe(2)
    expect(history.hasMore.value).toBe(false)
  })

  it('keeps a first-page failure on screen for a retry instead of showing an empty history', async () => {
    fetchPage.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(page([A]))
    const history = setup()

    await history.load()
    expect(history.loaded.value).toBe(false)
    expect(history.error.value).toBeInstanceOf(Error)

    await history.load()
    expect(history.error.value).toBeNull()
    expect(ids(history)).toEqual(['1'])
  })

  it('keeps failed removals visible without restoring successfully deleted entries', async () => {
    fetchPage.mockResolvedValueOnce(page([A, B, C, D]))
    const failing = deferred<void>()
    removeEntry.mockImplementation(async (articleId) => {
      if (articleId === '3') return failing.promise
    })
    const history = setup()
    await history.load()

    const removal = history.remove('3')
    expect(ids(history)).toEqual(['1', '2', '3', '4'])
    expect(history.removing.value).toEqual(['3'])
    // 另一个删除已经完成，失败的请求不能把它恢复。
    await history.remove('1')
    failing.reject(new Error('boom'))
    await removal

    expect(ids(history)).toEqual(['2', '3', '4'])
    expect(history.removing.value).toEqual([])
  })

  it('clears the list only after the server confirms', async () => {
    fetchPage.mockResolvedValueOnce(page([A, B], 'h1|2'))
    clearAll.mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce(2)
    const history = setup()
    await history.load()

    await expect(history.clear()).resolves.toBeNull()
    expect(ids(history)).toEqual(['1', '2'])

    await expect(history.clear()).resolves.toBe(2)
    expect(ids(history)).toEqual([])
    expect(history.loaded.value).toBe(true)
    expect(history.hasMore.value).toBe(false)
  })

  it('drops the previous account, including answers still on their way', async () => {
    const stale = deferred<ViewHistoryPage>()
    fetchPage.mockReturnValueOnce(stale.promise).mockResolvedValueOnce(page([C]))
    const history = setup()
    const first = history.load()

    session.sessionKey.value = `${++account}:8:USER`
    await nextTick()
    stale.resolve(page([A, B]))
    await first
    await vi.waitFor(() => expect(history.loaded.value).toBe(true))

    expect(ids(history)).toEqual(['3'])
  })

  it('does not ask for anything while signed out', async () => {
    session.isAuthenticated.value = false
    const history = setup()

    await history.load()

    expect(fetchPage).not.toHaveBeenCalled()
  })

  it('returns to a previous page and retries a failed next page without changing the current page', async () => {
    fetchPage.mockResolvedValueOnce(page([A], 'next'))
      .mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(page([B]))
      .mockResolvedValueOnce(page([A], 'next'))
    const history = setup()
    await history.load()
    await history.goToPage(2)
    expect(history.page.value).toBe(1)
    expect(ids(history)).toEqual(['1'])
    await history.retry()
    expect(history.page.value).toBe(2)
    expect(ids(history)).toEqual(['2'])
    await history.goToPage(1)
    expect(ids(history)).toEqual(['1'])
    expect(fetchPage.mock.calls.at(-1)?.[0]?.cursor).toBeNull()
  })

  it('does not clear a new account when an old clear request completes', async () => {
    fetchPage.mockResolvedValueOnce(page([A])).mockResolvedValueOnce(page([B]))
    const stale = deferred<number>()
    clearAll.mockReturnValueOnce(stale.promise)
    const history = setup()
    await history.load()
    const clearing = history.clear()
    session.sessionKey.value = `${++account}:8:USER`
    expect(ids(history)).toEqual([])
    await nextTick()
    stale.resolve(1)
    await clearing
    await vi.waitFor(() => expect(ids(history)).toEqual(['2']))
  })

  it('returns to the previous page after deleting the last entry', async () => {
    fetchPage.mockResolvedValueOnce(page([A], 'next')).mockResolvedValueOnce(page([B]))
      .mockResolvedValueOnce(page([A]))
    removeEntry.mockResolvedValueOnce()
    const history = setup()
    await history.load()
    await history.goToPage(2)
    await history.remove('2')
    expect(history.page.value).toBe(1)
    expect(ids(history)).toEqual(['1'])
    expect(history.hasMore.value).toBe(false)
  })

  it('resets cursor pagination when type or keyword filters change and restores full history on resetFilters', async () => {
    fetchPage
      .mockResolvedValueOnce(page([A], 'cursor-2'))
      .mockResolvedValueOnce(page([B], null))
      .mockResolvedValueOnce(page([C], 'video-2'))
      .mockResolvedValueOnce(page([D], null))
      .mockResolvedValueOnce(page([A, B], null))
    const history = setup()

    await history.load()
    await history.goToPage(2)
    expect(history.page.value).toBe(2)

    await history.setType('VIDEO')
    expect(history.page.value).toBe(1)
    expect(history.type.value).toBe('VIDEO')
    expect(history.hasActiveFilters.value).toBe(true)
    expect(fetchPage).toHaveBeenNthCalledWith(3, { cursor: null, size: 20, type: 'VIDEO' }, expect.anything())

    await history.setKeyword(`  ${'x'.repeat(110)}  `)
    expect(history.page.value).toBe(1)
    expect(history.keyword.value).toBe('x'.repeat(100))
    expect(fetchPage).toHaveBeenNthCalledWith(4, { cursor: null, size: 20, type: 'VIDEO', keyword: 'x'.repeat(100) }, expect.anything())

    // Unchanged trimmed keyword is a no-op
    await history.setKeyword(`   ${'x'.repeat(100)}   `)
    expect(fetchPage).toHaveBeenCalledTimes(4)

    await history.resetFilters()
    expect(history.type.value).toBeNull()
    expect(history.keyword.value).toBe('')
    expect(history.hasActiveFilters.value).toBe(false)
    expect(fetchPage).toHaveBeenNthCalledWith(5, { cursor: null, size: 20 }, expect.anything())
  })

  it('ignores stale out-of-order responses when filters change rapidly', async () => {
    const slowVideo = deferred<ViewHistoryPage>()
    const fastMusic = deferred<ViewHistoryPage>()
    fetchPage
      .mockResolvedValueOnce(page([A]))
      .mockReturnValueOnce(slowVideo.promise)
      .mockReturnValueOnce(fastMusic.promise)
    const history = setup()
    await history.load()

    const firstFilter = history.setType('VIDEO')
    const secondFilter = history.setType('MUSIC')

    fastMusic.resolve(page([C]))
    await secondFilter
    expect(ids(history)).toEqual(['3'])

    slowVideo.resolve(page([B]))
    await firstFilter
    expect(ids(history)).toEqual(['3'])
    expect(history.type.value).toBe('MUSIC')
  })

  it('preserves active filters when removing the last item on a page and resets filters on clear', async () => {
    fetchPage
      .mockResolvedValueOnce(page([A, B]))
      .mockResolvedValueOnce(page([B]))
      .mockResolvedValueOnce({ entries: [], nextCursor: null, hasMore: false, hasStoredEntries: true })
    removeEntry.mockResolvedValueOnce()
    clearAll.mockResolvedValueOnce(1)
    const history = setup()

    await history.load()
    await history.setType('VIDEO')
    await history.remove('2')

    expect(fetchPage).toHaveBeenNthCalledWith(3, { cursor: null, size: 20, type: 'VIDEO' }, expect.anything())
    expect(ids(history)).toEqual([])
    expect(history.canClear.value).toBe(true)
    expect(history.hasActiveFilters.value).toBe(true)

    await expect(history.clear()).resolves.toBe(1)
    expect(history.type.value).toBeNull()
    expect(history.keyword.value).toBe('')
    expect(history.hasActiveFilters.value).toBe(false)
    expect(history.canClear.value).toBe(false)
  })
})
