import { nextTick } from 'vue'
import { useNuxtApp, useState, resetNuxtImportMocks } from '#imports'
import {
  __resetContentFeedStore,
  useContentFeed,
  type ContentFeedSnapshot
} from '../../app/composables/content/useContentFeed'
import type { CursorPageDTO, ContentFeedRequest, ContentFeedItem } from '../../app/features/content/model/content-feed'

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
  resetNuxtImportMocks()
  __resetContentFeedStore()
  delete (globalThis as { $fetch?: unknown }).$fetch
})

describe('useContentFeed', () => {
  it('uses the canonical content feed without a feature flag', async () => {
    const fetcher = vi.fn(async () => ({
      code: 200,
      message: 'ok',
      data: { items: [], nextCursor: null, hasMore: false, size: 20 }
    }))
    ;(globalThis as unknown as { $fetch?: typeof fetcher }).$fetch = fetcher

    const feed = useContentFeed({ type: 'video', immediate: false })
    await feed.ensureLoaded()

    expect(fetcher).toHaveBeenCalledWith('/api/content/feed', expect.objectContaining({
      query: { type: 'video', sort: 'latest' }
    }))
  })

  it('uses the canonical content feed for music', async () => {
    const fetcher = vi.fn(async () => ({ code: 200, message: 'ok', data: page([]) }))
    ;(globalThis as unknown as { $fetch?: typeof fetcher }).$fetch = fetcher

    const feed = useContentFeed({ type: 'music', immediate: false })
    await feed.ensureLoaded()

    expect(fetcher).toHaveBeenCalledWith('/api/content/feed', expect.objectContaining({
      query: { type: 'music', sort: 'latest' }
    }))
  })

  it('uses the canonical content feed for mixed and reserved categories', async () => {
    const fetcher = vi.fn(async () => ({ code: 200, message: 'ok', data: page([]) }))
    ;(globalThis as unknown as { $fetch?: typeof fetcher }).$fetch = fetcher

    const mixed = useContentFeed({ cacheKey: 'mixed', immediate: false })
    const literature = useContentFeed({ type: 'literature', cacheKey: 'literature', immediate: false })
    await Promise.all([mixed.ensureLoaded(), literature.ensureLoaded()])

    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(fetcher).toHaveBeenNthCalledWith(1, '/api/content/feed', expect.any(Object))
    expect(fetcher).toHaveBeenNthCalledWith(2, '/api/content/feed', expect.any(Object))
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
    const popular = vi.fn(async () => page([1]))
    const latest = vi.fn(async () => page([2]))
    const first = useContentFeed({ type: 'video', sort: 'popular', cacheKey: 'feed:fingerprint', immediate: false, fetchFeed: popular })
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
    await expect(feed.loadMore()).rejects.toBe(failure)
    expect(feed.error.value).toBe(failure)
  })

  it('prevents stale initial results from overwriting replaceItems', async () => {
    const firstPage = deferred<CursorPageDTO<ContentFeedItem>>()
    const fetchFeed = vi.fn(() => firstPage.promise)
    const feed = useContentFeed({ type: 'video', immediate: false, fetchFeed })

    const pending = feed.ensureLoaded()
    feed.replaceItems([content(9)])
    firstPage.resolve(page([1]))
    await pending
    expect(feed.items.value.map(item => item.id)).toEqual([9])
  })

  it('prevents stale loadMore results from overwriting replaceSnapshot', async () => {
    const nextPage = deferred<CursorPageDTO<ContentFeedItem>>()
    const fetchFeed = vi.fn()
      .mockResolvedValueOnce(page([1], 'cursor-1', true))
      .mockImplementationOnce(() => nextPage.promise)
    const feed = useContentFeed({ type: 'video', immediate: false, fetchFeed })
    await feed.ensureLoaded()

    const pending = feed.loadMore()
    feed.replaceSnapshot({ items: [content(8)], nextCursor: 'manual', hasMore: true, loaded: true })
    nextPage.resolve(page([2], null, false))
    await pending
    expect(feed.items.value.map(item => item.id)).toEqual([8])
    expect(feed.nextCursor.value).toBe('manual')
  })

  it('supports invalidate, isStale, clear and full snapshot replacement', async () => {
    const fetchFeed = vi.fn(async () => page([1]))
    const feed = useContentFeed({ type: 'video', immediate: false, fetchFeed })
    await feed.ensureLoaded()
    expect(feed.isStale.value).toBe(false)

    feed.invalidate()
    expect(feed.isStale.value).toBe(true)
    await feed.ensureLoaded()
    expect(fetchFeed).toHaveBeenCalledTimes(2)

    const snapshot: ContentFeedSnapshot = { items: [content(5)], nextCursor: 'manual', hasMore: true, loaded: true }
    feed.replaceSnapshot(snapshot)
    expect(feed.items.value.map(item => item.id)).toEqual([5])
    expect(feed.nextCursor.value).toBe('manual')

    feed.clear()
    expect(feed.loaded.value).toBe(false)
    expect(feed.items.value).toEqual([])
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

    const nuxtApp = useNuxtApp() as unknown as Record<PropertyKey, unknown>
    expect(Reflect.ownKeys(nuxtApp).some(key => typeof key === 'symbol')).toBe(true)
  })
})
