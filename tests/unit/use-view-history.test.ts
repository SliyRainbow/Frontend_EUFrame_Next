/**
 * 浏览历史的状态层。
 *
 * 最要紧的是两条：换了登录的人，上一个人的历史必须整份作废，在途的应答也不能写回来；
 * 删一条失败要放回它按时间该在的位置，而不是记下的下标（期间可能又删了别的、翻进来了更多）。
 * 清空不可恢复，所以只在服务端确认之后才清列表。
 */
import { effectScope, nextTick, type Ref } from 'vue'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import { useViewHistory } from '../../app/composables/recommendation/useViewHistory'
import { clearViewHistory, fetchViewHistory, removeViewHistoryEntry } from '../../app/features/recommendation/api/view-history'
import type { ViewHistoryEntry, ViewHistoryPage } from '../../app/features/recommendation/model/recommendation'

vi.mock('../../app/composables/auth/useAuthSession', async () => {
  const { ref } = await import('vue')
  const session = { isAuthenticated: ref(true), sessionKey: ref('1:7:USER') }
  return { useAuthSession: () => session }
})
vi.mock('../../app/features/recommendation/api/view-history', () => ({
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
  return { entries, nextCursor, hasMore: nextCursor !== null }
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

  it('loads the newest page and pages on by cursor without repeating entries', async () => {
    fetchPage
      .mockResolvedValueOnce(page([A, B], 'h1|2'))
      .mockResolvedValueOnce(page([B, C], null))
    const history = setup()

    await history.load()
    await history.loadMore()

    expect(fetchPage).toHaveBeenNthCalledWith(1, { size: 20 }, expect.anything())
    expect(fetchPage).toHaveBeenNthCalledWith(2, { cursor: 'h1|2', size: 20 }, expect.anything())
    expect(ids(history)).toEqual(['1', '2', '3'])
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

  it('puts a failed removal back where it belongs by time', async () => {
    fetchPage.mockResolvedValueOnce(page([A, B, C, D]))
    const failing = deferred<void>()
    removeEntry.mockImplementation(async (articleId) => {
      if (articleId === '3') return failing.promise
    })
    const history = setup()
    await history.load()

    const removal = history.remove('3')
    expect(ids(history)).toEqual(['1', '2', '4'])
    expect(history.removing.value).toEqual(['3'])
    // 等它失败的时候，前面又删掉了一条：记下的下标已经不对了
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
})
