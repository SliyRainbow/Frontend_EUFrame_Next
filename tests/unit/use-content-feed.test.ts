import { nextTick } from 'vue'
import { useNuxtApp, useState, resetNuxtAppMock } from '#imports'
import { useContentFeed, useContentFeedInvalidation } from '../../app/composables/content/useContentFeed'
import { AUTO_LOAD_MAX_ITEMS, getRuntimeRegistry } from '../../app/composables/content/feedRuntime'
import type { CursorPageDTO, ContentFeedRequest, ContentFeedItem } from '../../app/features/content/model/feed'
import { ApiError } from '../../app/services/http'

function content(id: number): ContentFeedItem {
  return {
    id,
    authorId: 1,
    title: `content-${id}`,
    coverUrl: null,
    summary: null,
    type: 'VIDEO',
    viewCount: id * 100,
    likeCount: id,
    commentCount: 0,
    favoriteCount: 0,
    createdAt: '2026-05-01T18:00:00',
    authorNickname: '作者',
    authorAvatar: null,
    tags: [],
    preview: { kind: 'VIDEO', durationMs: null }
  }
}

function page(items: number[], nextCursor: string | null = null, hasMore = false): CursorPageDTO<ContentFeedItem> {
  return { items: items.map(content), nextCursor, hasMore, size: items.length }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

async function settle() {
  await Promise.resolve()
  await Promise.resolve()
  await nextTick()
}

beforeEach(() => {
  resetNuxtAppMock()
  delete (globalThis as { $fetch?: unknown }).$fetch
})

describe('useContentFeed', () => {
  it('uses the canonical content feed without a feature flag', async () => {
    const fetcher = vi.fn(async () => ({ data: { items: [], nextCursor: null, hasMore: false, size: 20 } }))
    ;(globalThis as unknown as { $fetch?: typeof fetcher }).$fetch = fetcher

    const feed = useContentFeed({ type: 'video', immediate: false })
    await feed.ensureLoaded()

    expect(fetcher).toHaveBeenCalledWith('/api/v1/content/feed', expect.objectContaining({
      query: { type: 'video', sort: 'latest' }
    }))
  })

  it('uses the canonical content feed for music', async () => {
    const fetcher = vi.fn(async () => ({ data: page([]) }))
    ;(globalThis as unknown as { $fetch?: typeof fetcher }).$fetch = fetcher

    const feed = useContentFeed({ type: 'music', immediate: false })
    await feed.ensureLoaded()

    expect(fetcher).toHaveBeenCalledWith('/api/v1/content/feed', expect.objectContaining({
      query: { type: 'music', sort: 'latest' }
    }))
  })

  it('uses the canonical content feed for mixed and reserved categories', async () => {
    const fetcher = vi.fn(async () => ({ data: page([]) }))
    ;(globalThis as unknown as { $fetch?: typeof fetcher }).$fetch = fetcher

    const mixed = useContentFeed({ cacheKey: 'mixed', immediate: false })
    const literature = useContentFeed({ type: 'literature', cacheKey: 'literature', immediate: false })
    await Promise.all([mixed.ensureLoaded(), literature.ensureLoaded()])

    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(fetcher).toHaveBeenNthCalledWith(1, '/api/v1/content/feed', expect.any(Object))
    expect(fetcher).toHaveBeenNthCalledWith(2, '/api/v1/content/feed', expect.any(Object))
  })

  it('does not request when immediate is false until ensureLoaded', async () => {
    const fetchFeed = vi.fn(async () => page([1]))
    const feed = useContentFeed({ type: 'video', immediate: false, fetchFeed })

    await settle()
    expect(fetchFeed).not.toHaveBeenCalled()
    expect(feed.pending.value).toBe(false)
    expect(feed.loaded.value).toBe(false)

    await feed.ensureLoaded()
    expect(fetchFeed).toHaveBeenCalledTimes(1)
    expect(feed.items.value.map(item => item.id)).toEqual([1])
  })

  it('deduplicates concurrent ensureLoaded calls', async () => {
    const firstPage = deferred<CursorPageDTO<ContentFeedItem>>()
    const fetchFeed = vi.fn(() => firstPage.promise)
    const feed = useContentFeed({ type: 'video', immediate: false, fetchFeed })

    const first = feed.ensureLoaded()
    const second = feed.ensureLoaded()
    expect(fetchFeed).toHaveBeenCalledTimes(1)
    expect(feed.pending.value).toBe(true)

    firstPage.resolve(page([1]))
    await Promise.all([first, second])
    expect(feed.items.value.map(item => item.id)).toEqual([1])
  })

  it('keeps different cache keys isolated', async () => {
    const fetchA = vi.fn(async () => page([1]))
    const fetchB = vi.fn(async () => page([2]))
    const a = useContentFeed({ type: 'video', cacheKey: 'feed:a', immediate: false, fetchFeed: fetchA })
    const b = useContentFeed({ type: 'video', cacheKey: 'feed:b', immediate: false, fetchFeed: fetchB })

    await Promise.all([a.ensureLoaded(), b.ensureLoaded()])
    expect(a.items.value.map(item => item.id)).toEqual([1])
    expect(b.items.value.map(item => item.id)).toEqual([2])
  })

  it('shares snapshot and in-flight work for the same key', async () => {
    const firstPage = deferred<CursorPageDTO<ContentFeedItem>>()
    const fetchFeed = vi.fn(() => firstPage.promise)
    const first = useContentFeed({ type: 'video', cacheKey: 'feed:shared', immediate: false, fetchFeed })
    const second = useContentFeed({ type: 'video', cacheKey: 'feed:shared', immediate: false, fetchFeed })

    const p1 = first.ensureLoaded()
    const p2 = second.ensureLoaded()
    expect(fetchFeed).toHaveBeenCalledTimes(1)
    expect(second.pending.value).toBe(true)

    firstPage.resolve(page([3], 'next', true))
    await Promise.all([p1, p2])
    expect(first.items.value.map(item => item.id)).toEqual([3])
    expect(second.items.value.map(item => item.id)).toEqual([3])
  })

  it('invalidates a reused key when its request fingerprint changes', async () => {
    const trending = vi.fn(async () => page([1]))
    const latest = vi.fn(async () => page([2]))
    const first = useContentFeed({ type: 'video', sort: 'trending', cacheKey: 'feed:fingerprint', immediate: false, fetchFeed: trending })
    await first.ensureLoaded()

    const second = useContentFeed({ type: 'video', sort: 'latest', cacheKey: 'feed:fingerprint', immediate: false, fetchFeed: latest })
    expect(second.loaded.value).toBe(false)
    expect(second.items.value).toEqual([])
    await second.ensureLoaded()
    expect(second.items.value.map(item => item.id)).toEqual([2])
  })

  it('passes an AbortSignal to two-argument custom fetch functions', async () => {
    let receivedSignal: AbortSignal | undefined
    const fetchFeed = vi.fn(async (_params: ContentFeedRequest, context?: { signal: AbortSignal }) => {
      receivedSignal = context?.signal
      return page([])
    })
    const feed = useContentFeed({ type: 'video', immediate: false, fetchFeed })

    await feed.ensureLoaded()
    expect(receivedSignal).toBeInstanceOf(AbortSignal)
  })

  it('preserves one-argument custom fetch compatibility', async () => {
    const fetchFeed = vi.fn(async (_params: ContentFeedRequest) => page([1]))
    const feed = useContentFeed({ type: 'video', immediate: false, fetchFeed })

    await feed.ensureLoaded()
    expect(fetchFeed).toHaveBeenCalledWith({ type: 'video', sort: 'latest' })
  })

  it('settles loaded=true for an empty result and reuses it', async () => {
    const fetchFeed = vi.fn(async () => page([]))
    const first = useContentFeed({ type: 'video', cacheKey: 'feed:empty', immediate: false, fetchFeed })
    await first.ensureLoaded()

    const second = useContentFeed({ type: 'video', cacheKey: 'feed:empty', immediate: false, fetchFeed })
    await second.ensureLoaded()
    expect(fetchFeed).toHaveBeenCalledTimes(1)
    expect(second.loaded.value).toBe(true)
    expect(second.items.value).toEqual([])
    expect(second.hasMore.value).toBe(false)
  })

  it('deduplicates items across cursor pages', async () => {
    const pages = [page([1, 2], 'cursor-1', true), page([2, 3], null, false)]
    const fetchFeed = vi.fn(async () => pages.shift()!)
    const feed = useContentFeed({ type: 'video', size: 2, immediate: false, fetchFeed })

    await feed.ensureLoaded()
    await feed.loadMore()
    expect(feed.items.value.map(item => item.id)).toEqual([1, 2, 3])
    expect(feed.hasMore.value).toBe(false)
  })

  it('soft refreshes the first page without shrinking deep pagination and deduplicates overlap', async () => {
    const fetchFeed = vi.fn()
      .mockResolvedValueOnce(page([1, 2], 'cursor-1', true))
      .mockResolvedValueOnce(page([2, 3], 'cursor-2', true))
      .mockResolvedValueOnce(page([4, 1], 'fresh-cursor', true))
    const feed = useContentFeed({ type: 'video', size: 2, immediate: false, fetchFeed })

    await feed.ensureLoaded()
    await feed.loadMore()
    await feed.softRefresh({ preservePagination: true })

    expect(feed.items.value.map(item => item.id)).toEqual([4, 1, 2, 3])
    expect(feed.nextCursor.value).toBe('cursor-2')
    expect(feed.hasMore.value).toBe(true)
  })

  it('records and rethrows non-abort loadMore errors', async () => {
    const failure = new Error('load more failed')
    const fetchFeed = vi.fn()
      .mockResolvedValueOnce(page([1], 'cursor-1', true))
      .mockRejectedValueOnce(failure)
    const feed = useContentFeed({ type: 'video', immediate: false, fetchFeed })

    await feed.ensureLoaded()
    // 调用方拿到原始错误；error 状态按 Nuxt 约定是 NuxtError，通过 cause 保留原始异常。
    await expect(feed.loadMore()).rejects.toBe(failure)
    const surfaced = feed.error.value as Error
    expect(surfaced.message).toBe('load more failed')
    expect(surfaced.cause).toBe(failure)
  })

  it('reopens pagination when a previously exhausted feed receives a new first page', async () => {
    const fetchFeed = vi.fn().mockResolvedValueOnce(page([1, 2, 3]))
      .mockResolvedValueOnce(page([4, 1], 'next-new', true)).mockResolvedValueOnce(page([2, 3, 5]))
    const feed = useContentFeed({ type: 'game', size: 2, immediate: false, fetchFeed })
    await feed.ensureLoaded()
    await feed.softRefresh({ preservePagination: true })
    expect(feed.hasMore.value).toBe(true)
    expect(feed.nextCursor.value).toBe('next-new')
    await feed.loadMore()
    expect(feed.items.value.map(item => item.id)).toEqual([4, 1, 2, 3, 5])
  })

  it('preserves rendered items, deduplicates overlap, and advances past seen slices when the server rebuilds a batch during loadMore', async () => {
    const fetchFeed = vi.fn()
      .mockResolvedValueOnce({ ...page([1, 2], 'old-next', true), batchId: 'old' })
      .mockResolvedValueOnce({ ...page([2, 3, 4], 'new-next', true), batchId: 'new' })
    const feed = useContentFeed({ type: 'game', size: 2, immediate: false, fetchFeed })
    await feed.ensureLoaded()
    await feed.loadMore()
    expect(feed.items.value.map(item => item.id)).toEqual([1, 2, 3, 4])
    expect(feed.nextCursor.value).toBe('new-next')

    // 若重建后的新批次首片与当前已展示条目完全重合，自动推进一跳获取未见内容，绝不抹除已渲染列表
    const overlapFetch = vi.fn()
      .mockResolvedValueOnce({ ...page([10, 11], 'old-c1', true), batchId: 'b1' })
      .mockResolvedValueOnce({ ...page([10, 11], 'new-c1', true), batchId: 'b2' })
      .mockResolvedValueOnce({ ...page([12, 13], 'new-c2', false), batchId: 'b2' })
    const overlapFeed = useContentFeed({ type: 'video', size: 2, immediate: false, fetchFeed: overlapFetch })
    await overlapFeed.ensureLoaded()
    await overlapFeed.loadMore()
    expect(overlapFetch).toHaveBeenCalledTimes(3)
    expect(overlapFeed.items.value.map(item => item.id)).toEqual([10, 11, 12, 13])
    expect(overlapFeed.hasMore.value).toBe(false)
  })

  it('recovers a rejected pagination cursor once from the first page', async () => {
    const fetchFeed = vi.fn().mockResolvedValueOnce(page([1], 'old-version', true))
      .mockRejectedValueOnce(new ApiError(400, 'Cursor is no longer valid')).mockResolvedValueOnce(page([7, 8], 'new-version', true))
    const feed = useContentFeed({ type: 'game', immediate: false, fetchFeed })
    await feed.ensureLoaded()
    await feed.loadMore()
    expect(fetchFeed.mock.calls[2]?.[0]).not.toHaveProperty('cursor')
    expect(feed.items.value.map(item => item.id)).toEqual([7, 8])
    expect(feed.nextCursor.value).toBe('new-version')
    expect(feed.error.value).toBeUndefined()
  })

  it('keeps the current cards on refresh failure and clears the error after retry', async () => {
    const fetchFeed = vi.fn()
      .mockResolvedValueOnce(page([1], 'cursor-1', true))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(page([2], 'cursor-2', true))
    const feed = useContentFeed({ type: 'video', immediate: false, fetchFeed })
    await feed.ensureLoaded()
    await feed.softRefresh()
    expect(feed.items.value.map(item => item.id)).toEqual([1])
    expect(feed.error.value).toBeTruthy()
    await feed.softRefresh()
    expect(feed.items.value.map(item => item.id)).toEqual([2])
    expect(feed.error.value).toBeUndefined()
  })

  it('marks inline API failures as handled while preserving the original cause', async () => {
    const failure = new ApiError(503, 'unavailable', 'api.content.fetchContentFeed')
    const fetchFeed = vi.fn().mockResolvedValueOnce(page([1])).mockRejectedValueOnce(failure)
    const feed = useContentFeed({ type: 'video', immediate: false, fetchFeed })
    await feed.ensureLoaded()
    await feed.softRefresh()
    expect(failure.silent).toBe(true)
    expect(feed.error.value).toMatchObject({ cause: failure })
  })

  it('retries the failed cursor and removes its error after success', async () => {
    const fetchFeed = vi.fn()
      .mockResolvedValueOnce(page([1], 'cursor-1', true))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(page([2], null, false))
    const feed = useContentFeed({ type: 'video', immediate: false, fetchFeed })
    await feed.ensureLoaded()
    await expect(feed.loadMore()).rejects.toThrow('offline')
    expect(feed.nextCursor.value).toBe('cursor-1')
    await feed.loadMore()
    expect(feed.items.value.map(item => item.id)).toEqual([1, 2])
    expect(feed.error.value).toBeUndefined()
  })

  it('does not let a superseded refresh clear the current request loading state', async () => {
    const oldRefresh = deferred<CursorPageDTO<ContentFeedItem>>()
    const currentRefresh = deferred<CursorPageDTO<ContentFeedItem>>()
    const fetchFeed = vi.fn()
      .mockResolvedValueOnce(page([1], 'cursor-1', true))
      .mockImplementationOnce(() => oldRefresh.promise)
      .mockImplementationOnce(() => currentRefresh.promise)
    const feed = useContentFeed({ type: 'video', immediate: false, fetchFeed })
    await feed.ensureLoaded()
    const oldRequest = feed.softRefresh()
    const currentRequest = feed.reshuffle()
    oldRefresh.reject(new Error('obsolete failure'))
    await oldRequest
    expect(feed.refreshing.value).toBe(true)
    expect(feed.error.value).toBeUndefined()
    currentRefresh.resolve(page([2]))
    await currentRequest
    expect(feed.refreshing.value).toBe(false)
    expect(feed.items.value.map(item => item.id)).toEqual([2])
  })

  it('supports invalidate, isStale and clear', async () => {
    const fetchFeed = vi.fn(async () => page([1]))
    const feed = useContentFeed({ type: 'video', immediate: false, fetchFeed })
    await feed.ensureLoaded()
    expect(feed.isStale.value).toBe(false)

    feed.invalidate()
    expect(feed.isStale.value).toBe(true)
    await feed.ensureLoaded()
    expect(fetchFeed).toHaveBeenCalledTimes(2)

    feed.clear()
    expect(feed.loaded.value).toBe(false)
    expect(feed.items.value).toEqual([])
  })

  describe('取回时刻（updatedAt）', () => {
    afterEach(() => { vi.useRealTimers() })

    it('records when the snapshot was last fetched', async () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-09-25T08:00:00Z'))
      const fetchFeed = vi.fn()
        .mockResolvedValueOnce(page([1], 'cursor-1', true))
        .mockResolvedValueOnce(page([2]))
      const feed = useContentFeed({ type: 'video', immediate: false, fetchFeed })
      expect(feed.updatedAt.value).toBe(0)

      await feed.ensureLoaded()
      expect(feed.updatedAt.value).toBe(Date.parse('2026-09-25T08:00:00Z'))

      vi.setSystemTime(new Date('2026-09-25T08:00:30Z'))
      await feed.loadMore()
      expect(feed.updatedAt.value).toBe(Date.parse('2026-09-25T08:00:30Z'))
    })

    it('never takes a server-rendered timestamp from the future', () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-09-25T08:00:00Z'))
      const fetchFeed = async () => page([1])
      // 服务器时钟比浏览器快十分钟时，SSR 写下的取回时刻落在「未来」
      useState('content-feed-registry').value = {
        entries: {
          'feed:clock-skew': {
            items: [content(1)],
            nextCursor: null,
            hasMore: false,
            loaded: true,
            seed: null,
            fingerprint: { type: 'video', sort: 'latest', size: null, category: null, apiBase: '', source: 'custom' },
            invalidated: false,
            updatedAt: Date.parse('2026-09-25T08:10:00Z'),
            accessedAt: Date.parse('2026-09-25T08:10:00Z')
          }
        }
      }

      const feed = useContentFeed({ type: 'video', cacheKey: 'feed:clock-skew', immediate: false, fetchFeed })

      expect(feed.items.value.map(item => item.id)).toEqual([1])
      expect(feed.updatedAt.value).toBe(Date.parse('2026-09-25T08:00:00Z'))
    })
  })

  describe('换一换（reshuffle）', () => {
    afterEach(() => { vi.restoreAllMocks() })

    it('fetches the first page under a new seed and pages on through the cursor without resending it', async () => {
      vi.spyOn(Math, 'random').mockReturnValue(0.5)
      const fetchFeed = vi.fn()
        .mockResolvedValueOnce(page([1, 2], 'ranked-cursor', true))
        .mockResolvedValueOnce(page([7, 3], 'shuffled-cursor', true))
        .mockResolvedValueOnce(page([5], null, false))
      const feed = useContentFeed({ sort: 'trending', size: 2, immediate: false, fetchFeed })
      await feed.ensureLoaded()

      await feed.reshuffle()
      expect(fetchFeed.mock.calls[1]![0]).toMatchObject({ sort: 'trending', seed: expect.any(Number) })
      expect(fetchFeed.mock.calls[1]![0]).not.toHaveProperty('cursor')
      expect(feed.items.value.map(item => item.id)).toEqual([7, 3])

      await feed.loadMore()
      // 后续页的种子由服务端写在游标里：只带游标
      expect(fetchFeed.mock.calls[2]![0]).toMatchObject({ cursor: 'shuffled-cursor' })
      expect(fetchFeed.mock.calls[2]![0]).not.toHaveProperty('seed')
      expect(feed.items.value.map(item => item.id)).toEqual([7, 3, 5])
    })

    it('keeps the shuffled order when the page is revalidated later', async () => {
      const fetchFeed = vi.fn()
        .mockResolvedValueOnce(page([1, 2], 'ranked', true))
        .mockResolvedValueOnce(page([7, 3], 'shuffled', true))
        .mockResolvedValueOnce(page([7, 3], 'shuffled', true))
      const feed = useContentFeed({ sort: 'trending', size: 2, immediate: false, fetchFeed })
      await feed.ensureLoaded()
      await feed.reshuffle()
      const seed = (fetchFeed.mock.calls[1]![0] as ContentFeedRequest).seed

      await feed.softRefresh({ preservePagination: true })

      // 失焦回来的软刷新沿用同一个种子，不会把刚换出来的一批又换回默认顺序
      expect((fetchFeed.mock.calls[2]![0] as ContentFeedRequest).seed).toBe(seed)
      expect(feed.items.value.map(item => item.id)).toEqual([7, 3])
    })

    it('goes back to the default order on a full reload', async () => {
      const fetchFeed = vi.fn()
        .mockResolvedValueOnce(page([1], 'ranked', true))
        .mockResolvedValueOnce(page([7], 'shuffled', true))
        .mockResolvedValueOnce(page([1], 'ranked', true))
      const feed = useContentFeed({ sort: 'trending', immediate: false, fetchFeed })
      await feed.ensureLoaded()
      await feed.reshuffle()

      await feed.loadInitial()

      expect(fetchFeed.mock.calls[2]![0]).not.toHaveProperty('seed')
      expect(feed.items.value.map(item => item.id)).toEqual([1])
    })

    it('lets the newer shuffle win and does not treat the superseded one as a failure', async () => {
      const older = deferred<CursorPageDTO<ContentFeedItem>>()
      const newer = deferred<CursorPageDTO<ContentFeedItem>>()
      const fetchFeed = vi.fn()
        .mockResolvedValueOnce(page([1], 'ranked', true))
        .mockImplementationOnce((_params: ContentFeedRequest, context?: { signal: AbortSignal }) => {
          context?.signal.addEventListener('abort', () => older.reject(new DOMException('aborted', 'AbortError')))
          return older.promise
        })
        .mockImplementationOnce(() => newer.promise)
      const feed = useContentFeed({ sort: 'trending', immediate: false, fetchFeed })
      await feed.ensureLoaded()

      const first = feed.reshuffle()
      const second = feed.reshuffle()
      newer.resolve(page([9], 'newer', true))

      await expect(first).resolves.toBeUndefined()
      await second
      expect(feed.items.value.map(item => item.id)).toEqual([9])
    })

    it('discards a first page that was still in flight when the shuffle started', async () => {
      const ranked = deferred<CursorPageDTO<ContentFeedItem>>()
      const fetchFeed = vi.fn((params: ContentFeedRequest) => (
        params.seed === undefined ? ranked.promise : Promise.resolve(page([9], 'shuffled', true))
      ))
      const feed = useContentFeed({ sort: 'trending', immediate: false, fetchFeed })

      const initial = feed.ensureLoaded()
      await feed.reshuffle()
      ranked.resolve(page([1], 'ranked', true))
      await initial

      expect(feed.items.value.map(item => item.id)).toEqual([9])
      expect(feed.nextCursor.value).toBe('shuffled')
    })

    it('drops a next page of the old order that lands after the shuffle', async () => {
      const oldNextPage = deferred<CursorPageDTO<ContentFeedItem>>()
      const fetchFeed = vi.fn()
        .mockResolvedValueOnce(page([1], 'ranked', true))
        .mockImplementationOnce(() => oldNextPage.promise)
        .mockResolvedValueOnce(page([8], 'shuffled', true))
      const feed = useContentFeed({ sort: 'trending', immediate: false, fetchFeed })
      await feed.ensureLoaded()

      const pending = feed.loadMore()
      await feed.reshuffle()
      oldNextPage.resolve(page([2], null, false))
      await pending

      expect(feed.items.value.map(item => item.id)).toEqual([8])
      expect(feed.nextCursor.value).toBe('shuffled')
    })

    it('keeps the current batch and reports the failure', async () => {
      const failure = new Error('offline')
      const fetchFeed = vi.fn()
        .mockResolvedValueOnce(page([1, 2], 'ranked', true))
        .mockRejectedValueOnce(failure)
      const feed = useContentFeed({ sort: 'trending', immediate: false, fetchFeed })
      await feed.ensureLoaded()

      await expect(feed.reshuffle()).rejects.toBe(failure)
      expect(feed.items.value.map(item => item.id)).toEqual([1, 2])
      expect(feed.refreshing.value).toBe(false)
    })
  })

  describe('服务端指定的种子（推荐会话）', () => {
    it('adopts the seed the server assigned, so revalidating asks for the same session', async () => {
      const fetchFeed = vi.fn()
        .mockResolvedValueOnce({ ...page([1, 2], 'r1|5|2', true), seed: 5 })
        .mockResolvedValueOnce({ ...page([1, 2], 'r1|5|2', true), seed: 5 })
      const feed = useContentFeed({ sort: 'trending', immediate: false, fetchFeed })
      await feed.ensureLoaded()
      expect(fetchFeed.mock.calls[0]![0]).not.toHaveProperty('seed')

      await feed.softRefresh({ preservePagination: true })

      expect((fetchFeed.mock.calls[1]![0] as ContentFeedRequest).seed).toBe(5)
    })

    it('starts a fresh session on a full reload', async () => {
      const fetchFeed = vi.fn()
        .mockResolvedValueOnce({ ...page([1], 'r1|5|1', true), seed: 5 })
        .mockResolvedValueOnce({ ...page([9], 'r1|6|1', true), seed: 6 })
      const feed = useContentFeed({ sort: 'trending', immediate: false, fetchFeed })
      await feed.ensureLoaded()

      await feed.loadInitial()

      expect(fetchFeed.mock.calls[1]![0]).not.toHaveProperty('seed')
      expect(feed.items.value.map(item => item.id)).toEqual([9])
    })
  })

  describe('静默续期门控（bootRefreshPending）', () => {
    it('defers immediate anonymous fetch while boot refresh is pending and loads once when it settles', async () => {
      const bootPending = useState<boolean>('auth-session-boot-refresh-pending', () => false)
      bootPending.value = true
      const fetchFeed = vi.fn().mockResolvedValue(page([42, 43], null, false))

      const feed = useContentFeed({ sort: 'trending', cacheKey: 'boot:fallback', immediate: true, fetchFeed })
      await settle()
      expect(fetchFeed).not.toHaveBeenCalled()
      expect(feed.loaded.value).toBe(false)
      expect(feed.items.value).toEqual([])

      // 续期未恢复身份（例如刷新令牌已失效）：bootRefreshPending 落定后自动兜底发起单次匿名加载
      bootPending.value = false
      await settle()
      expect(fetchFeed).toHaveBeenCalledTimes(1)
      expect(feed.items.value.map(item => item.id)).toEqual([42, 43])
    })

    it('does not issue a duplicate fallback request when session recovery triggers loadInitial concurrently', async () => {
      const bootPending = useState<boolean>('auth-session-boot-refresh-pending', () => false)
      bootPending.value = true
      const personalized = deferred<CursorPageDTO<ContentFeedItem>>()
      const fetchFeed = vi.fn(() => personalized.promise)

      const feed = useContentFeed({ sort: 'trending', cacheKey: 'boot:restored', immediate: true, fetchFeed })
      await settle()
      expect(fetchFeed).not.toHaveBeenCalled()

      // 模拟静默续期成功：bootRefreshPending 置 false 同时 sessionKey 监听触发 loadInitial
      bootPending.value = false
      const loading = feed.loadInitial()
      await settle()
      expect(fetchFeed).toHaveBeenCalledTimes(1)

      personalized.resolve(page([88, 89], null, false))
      await loading
      expect(feed.items.value.map(item => item.id)).toEqual([88, 89])
    })
  })

  describe('换了查看者（useContentFeedInvalidation）', () => {
    it('invalidates every feed and drops answers that were still on their way', async () => {
      const inFlight = deferred<CursorPageDTO<ContentFeedItem>>()
      const loaded = useContentFeed({ sort: 'latest', cacheKey: 'viewer:loaded', immediate: false, fetchFeed: vi.fn()
        .mockResolvedValueOnce(page([1]))
        .mockResolvedValueOnce(page([2])) })
      const loading = useContentFeed({ sort: 'trending', cacheKey: 'viewer:loading', immediate: false, fetchFeed: vi.fn(() => inFlight.promise) })
      await loaded.ensureLoaded()
      const pendingLoad = loading.ensureLoaded()

      useContentFeedInvalidation()()
      inFlight.resolve(page([7]))
      await pendingLoad

      // 上一个人的那份不能再拿出来；在途的应答也不能写进来
      expect(loaded.isStale.value).toBe(true)
      expect(loading.items.value).toEqual([])
      await loaded.ensureLoaded()
      expect(loaded.items.value.map(item => item.id)).toEqual([2])
    })

    it('supersedes an invalidated in-flight initial load when loadInitial runs for the new viewer', async () => {
      const staleGuestRequest = deferred<CursorPageDTO<ContentFeedItem>>()
      const freshMemberRequest = deferred<CursorPageDTO<ContentFeedItem>>()
      const fetchFeed = vi.fn()
        .mockImplementationOnce(() => staleGuestRequest.promise)
        .mockImplementationOnce(() => freshMemberRequest.promise)

      const feed = useContentFeed({ sort: 'trending', cacheKey: 'viewer:supersede', immediate: false, fetchFeed })
      const guestPromise = feed.ensureLoaded()

      useContentFeedInvalidation()()
      const memberPromise = feed.loadInitial()
      expect(fetchFeed).toHaveBeenCalledTimes(2)

      staleGuestRequest.resolve(page([1]))
      freshMemberRequest.resolve(page([99]))
      await Promise.allSettled([guestPromise, memberPromise])

      expect(feed.items.value.map(item => item.id)).toEqual([99])
      expect(feed.loaded.value).toBe(true)
    })
  })

  it('stores only serializable business state in the useState payload registry', async () => {
    const feed = useContentFeed({ type: 'video', cacheKey: 'feed:payload', immediate: false, fetchFeed: async () => page([7]) })
    await feed.ensureLoaded()

    const registry = useState<{ entries: Record<string, unknown> }>('content-feed-registry').value
    expect(JSON.parse(JSON.stringify(registry))).toEqual(registry)
    expect(registry.entries['feed:payload']).toMatchObject({
      items: [content(7)],
      loaded: true,
      fingerprint: { type: 'video', sort: 'latest', size: null, apiBase: '' }
    })

    // 运行时状态（AbortController/Promise/ref）按 Nuxt 实例存放在 WeakMap 里：
    // 既不进 payload，也不挂到 nuxtApp 上。
    const nuxtApp = useNuxtApp() as unknown as Record<PropertyKey, unknown>
    expect(Reflect.ownKeys(nuxtApp).some(key => String(key).includes('content-feed'))).toBe(false)
    expect(getRuntimeRegistry().entries['feed:payload']?.controllers).toBeInstanceOf(Set)
  })

  describe('有界自动加载', () => {
    /** 每页返回 AUTO_LOAD_MAX_ITEMS/4 条，四页正好抵达窗口上限。 */
    function pagedFeed() {
      let issued = 0
      return vi.fn(async () => {
        const size = AUTO_LOAD_MAX_ITEMS / 4
        const ids = Array.from({ length: size }, (_, index) => issued + index + 1)
        issued += size
        return page(ids, `cursor-${issued}`, true)
      })
    }

    it('累计到窗口上限后停止自动加载，但仍标记有下一页', async () => {
      const fetchFeed = pagedFeed()
      const feed = useContentFeed({ type: 'video', immediate: false, fetchFeed })

      await feed.ensureLoaded()
      expect(feed.autoLoadExhausted.value).toBe(false)

      for (let round = 0; round < 3; round++) await feed.loadMore()

      expect(feed.items.value).toHaveLength(AUTO_LOAD_MAX_ITEMS)
      expect(feed.hasMore.value).toBe(true)
      expect(feed.autoLoadExhausted.value).toBe(true)
    })

    it('显式继续会放宽一个窗口并取下一页', async () => {
      const fetchFeed = pagedFeed()
      const feed = useContentFeed({ type: 'video', immediate: false, fetchFeed })
      await feed.ensureLoaded()
      for (let round = 0; round < 3; round++) await feed.loadMore()
      expect(feed.autoLoadExhausted.value).toBe(true)

      await feed.continueAutoLoad()

      expect(feed.items.value.length).toBeGreaterThan(AUTO_LOAD_MAX_ITEMS)
      expect(feed.autoLoadExhausted.value).toBe(false)
    })

    it('clear 之后窗口上限回到初始值', async () => {
      const fetchFeed = pagedFeed()
      const feed = useContentFeed({ type: 'video', immediate: false, fetchFeed })
      await feed.ensureLoaded()
      for (let round = 0; round < 3; round++) await feed.loadMore()
      await feed.continueAutoLoad()

      feed.clear()
      await feed.ensureLoaded()

      expect(feed.items.value.length).toBeLessThan(AUTO_LOAD_MAX_ITEMS)
      expect(feed.autoLoadExhausted.value).toBe(false)
    })
  })
})
