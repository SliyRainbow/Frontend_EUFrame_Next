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

describe('content discovery', () => {
  it('uses the canonical feed endpoint', async () => {
    const fetcher = vi.fn(async () => ({
      code: 200,
      message: 'ok',
      data: { items: [feedItem(1)], nextCursor: null, hasMore: false, size: 1 }
    }))
    const items = await fetchDiscoveryContent({ type: 'music', size: 12, apiBase: 'https://api.example' }, fetcher)
    expect(items[0]?.title).toBe('Track 1')
    expect(fetcher).toHaveBeenCalledWith('/api/content/feed', {
      baseURL: 'https://api.example',
      query: { type: 'music', sort: 'popular', size: 12 }
    })
  })

  it('propagates canonical feed failures', async () => {
    const fetcher = vi.fn(async () => ({ code: 500, message: 'offline', data: null as never }))
    await expect(fetchDiscoveryContent({ type: 'music' }, fetcher)).rejects.toThrow('offline')
  })
})
