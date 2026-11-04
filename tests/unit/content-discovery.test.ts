import { fetchDiscoveryContent } from '../../app/features/content/api/content-discovery'

function feedItem(id: number) {
  return {
    id,
    authorId: 1,
    type: 'MUSIC' as const,
    title: `Track ${id}`,
    summary: '',
    cover: null,
    author: null,
    stats: { views: 0, likes: 0, comments: 0, favorites: 0 },
    publishedAt: '2026-07-19T00:00:00Z',
    tags: [],
    preview: { kind: 'MUSIC' as const, artist: 'Artist', album: 'Album', durationMs: 1000 }
  }
}

/**
 * 「换一换」的货架：由服务端在热度前列里按种子加权抽样，而不是取第一页在浏览器里洗牌——
 * 那样换来换去还是同一批。每次一个新种子。
 */
describe('content discovery', () => {
  afterEach(() => { vi.restoreAllMocks() })

  it('asks the trending feed for a fresh seeded sample each time', async () => {
    const fetcher = vi.fn(async (_path: string, _options: { query: Record<string, unknown> }) => ({
      code: 200,
      message: 'ok',
      data: { items: [feedItem(1)], nextCursor: null, hasMore: false, size: 1 }
    }))
    vi.spyOn(Math, 'random').mockReturnValueOnce(0.25).mockReturnValueOnce(0.75)

    const items = await fetchDiscoveryContent({ type: 'music', size: 12, apiBase: 'https://api.example' }, fetcher)
    await fetchDiscoveryContent({ type: 'music', size: 12, apiBase: 'https://api.example' }, fetcher)

    expect(items[0]?.title).toBe('Track 1')
    expect(fetcher).toHaveBeenNthCalledWith(1, '/api/content/feed', {
      baseURL: 'https://api.example',
      query: { type: 'music', sort: 'trending', size: 12, seed: expect.any(Number) }
    })
    const seeds = fetcher.mock.calls.map(call => call[1].query.seed as number)
    expect(seeds[0]).not.toBe(seeds[1])
    expect(seeds.every(seed => Number.isSafeInteger(seed) && seed > 0)).toBe(true)
  })

  it('propagates canonical feed failures', async () => {
    const fetcher = vi.fn(async () => ({ code: 500, message: 'offline', data: null as never }))
    await expect(fetchDiscoveryContent({ type: 'music' }, fetcher)).rejects.toThrow('offline')
  })
})
