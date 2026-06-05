import { useResourceFeed } from '../../app/composables/content/useResourceFeed'
import { nuxtAppPayload, resetNuxtImportMocks } from '#imports'
import type { CursorPageDTO, ResourceListDTO } from '../../app/services/content/resource-feed'

function resource(id: number): ResourceListDTO {
  return {
    id,
    authorId: 1,
    title: `resource-${id}`,
    coverUrl: null,
    summary: null,
    type: 'VIDEO',
    viewCount: id * 100,
    likeCount: id,
    price: null,
    createdAt: '2026-05-01T18:00:00',
    authorNickname: '作者',
    authorAvatar: null,
    extraAttrs: {},
    tags: []
  }
}

describe('useResourceFeed', () => {
  it('loads initial page and appends the next cursor page', async () => {
    const pages: CursorPageDTO<ResourceListDTO>[] = [
      { items: [resource(1)], nextCursor: 'cursor-1', hasMore: true, size: 1 },
      { items: [resource(2)], nextCursor: null, hasMore: false, size: 1 }
    ]
    const fetchFeed = vi.fn(async () => pages.shift()!)
    const feed = useResourceFeed({ type: 'video', sort: 'latest', size: 1, fetchFeed })

    await feed.loadInitial()
    await feed.loadMore()

    expect(feed.items.value.map(item => item.id)).toEqual([1, 2])
    expect(feed.hasMore.value).toBe(false)
    expect(fetchFeed).toHaveBeenNthCalledWith(1, { type: 'video', sort: 'latest', size: 1 })
    expect(fetchFeed).toHaveBeenNthCalledWith(2, { type: 'video', sort: 'latest', cursor: 'cursor-1', size: 1 })
  })

  it('passes apiBase to the fetch function', async () => {
    const fetchFeed = vi.fn(async () => ({ items: [], nextCursor: null, hasMore: false, size: 20 }))
    const feed = useResourceFeed({ type: 'video', apiBase: 'http://localhost:8080', fetchFeed })

    await feed.loadInitial()

    expect(fetchFeed).toHaveBeenCalledWith({
      type: 'video',
      sort: 'latest',
      apiBase: 'http://localhost:8080'
    })
  })

  it('does not request more when there is no next page', async () => {
    const fetchFeed = vi.fn(async () => ({ items: [], nextCursor: null, hasMore: false, size: 20 }))
    const feed = useResourceFeed({ type: 'video', fetchFeed })

    await feed.loadInitial()
    await feed.loadMore()

    expect(fetchFeed).toHaveBeenCalledTimes(1)
  })
})

describe('useResourceFeed (cacheKey path / SWR)', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
  })

  it('auto-loads the initial page on mount when no cache exists', async () => {
    const fetchFeed = vi.fn(async () => ({
      items: [resource(11)],
      nextCursor: 'cursor-A',
      hasMore: true,
      size: 1
    } as CursorPageDTO<ResourceListDTO>))

    const feed = useResourceFeed({ type: 'video', cacheKey: 'video-feed:test-auto', fetchFeed })
    // useAsyncData 在 setup 阶段同步触发一次 fetcher（mock 实现里走 void run()），await 一个微任务即 settle
    await Promise.resolve()
    await Promise.resolve()

    expect(fetchFeed).toHaveBeenCalledTimes(1)
    expect(feed.items.value.map(item => item.id)).toEqual([11])
    expect(feed.hasMore.value).toBe(true)

    // 再次以同 key 实例化——模拟列表页 ↔ 详情页返回。stub 的 asyncDataStore 命中既有 ref，
    // 但 run() 没有 getCachedData 命中所以会再发一次；这一行只断言 items 立即可读，
    // 不再断言调用次数（命中策略由 nuxtApp.payload 那条用例单独覆盖）。
    const second = useResourceFeed({ type: 'video', cacheKey: 'video-feed:test-auto', fetchFeed })
    expect(second.items.value.map(item => item.id)).toEqual([11])
  })

  it('skips the fetcher when nuxtApp.payload already has the snapshot (SWR hit)', async () => {
    nuxtAppPayload.data['video-feed:test-hit'] = {
      items: [resource(99)],
      nextCursor: null,
      hasMore: false
    }
    const fetchFeed = vi.fn(async () => ({ items: [], nextCursor: null, hasMore: false, size: 20 } as CursorPageDTO<ResourceListDTO>))

    const feed = useResourceFeed({ type: 'video', cacheKey: 'video-feed:test-hit', fetchFeed })
    await Promise.resolve()
    await Promise.resolve()

    // getCachedData 命中 → fetcher 一次都不调
    expect(fetchFeed).not.toHaveBeenCalled()
    expect(feed.items.value.map(item => item.id)).toEqual([99])
    expect(feed.hasMore.value).toBe(false)
  })

  it('appends loadMore results to the cached snapshot', async () => {
    const pages: CursorPageDTO<ResourceListDTO>[] = [
      { items: [resource(1)], nextCursor: 'cursor-1', hasMore: true, size: 1 },
      { items: [resource(2)], nextCursor: null, hasMore: false, size: 1 }
    ]
    const fetchFeed = vi.fn(async () => pages.shift()!)
    const feed = useResourceFeed({ type: 'video', size: 1, cacheKey: 'video-feed:test-append', fetchFeed })
    await Promise.resolve()
    await Promise.resolve()

    expect(feed.items.value.map(item => item.id)).toEqual([1])

    await feed.loadMore()

    expect(feed.items.value.map(item => item.id)).toEqual([1, 2])
    expect(feed.hasMore.value).toBe(false)
    expect(fetchFeed).toHaveBeenNthCalledWith(2, { type: 'video', sort: 'latest', cursor: 'cursor-1', size: 1 })
  })

  it('refetches the first page when loadInitial() is invoked manually', async () => {
    const pages: CursorPageDTO<ResourceListDTO>[] = [
      { items: [resource(1)], nextCursor: 'c1', hasMore: true, size: 1 },
      { items: [resource(7)], nextCursor: null, hasMore: false, size: 1 }
    ]
    const fetchFeed = vi.fn(async () => pages.shift()!)
    const feed = useResourceFeed({ type: 'video', size: 1, cacheKey: 'video-feed:test-refresh', fetchFeed })
    await Promise.resolve()
    await Promise.resolve()
    expect(feed.items.value.map(item => item.id)).toEqual([1])

    await feed.loadInitial()

    expect(fetchFeed).toHaveBeenCalledTimes(2)
    expect(feed.items.value.map(item => item.id)).toEqual([7])
    expect(feed.hasMore.value).toBe(false)
  })
})
