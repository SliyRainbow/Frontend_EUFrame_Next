import { describe, expect, it, vi } from 'vitest'
import { fetchContentFeed } from '../../app/features/content/api/content-feed'

describe('content feed API', () => {
  it('maps the formal typed feed contract', async () => {
    const fetcher = vi.fn(async () => ({
      code: 200,
      message: 'ok',
      data: {
        nextCursor: 'cursor-2',
        hasMore: true,
        size: 1,
        items: [{
          id: '9007199254740993',
          authorId: '7',
          type: 'MUSIC',
          title: 'Track',
          summary: 'Summary',
          cover: { id: '8', url: 'https://cdn.example/cover.jpg', width: 1000, height: 1000 },
          author: { id: '7', displayName: 'Artist account', avatarUrl: null },
          stats: { views: 20, likes: 8, comments: 2, favorites: 3 },
          publishedAt: '2026-07-19T00:00:00Z',
          tags: ['music'],
          preview: { kind: 'MUSIC', artist: 'Track artist', album: 'Album', durationMs: 185000 }
        }]
      }
    }))

    const page = await fetchContentFeed(
      { type: 'music', sort: 'latest', size: 1 },
      {},
      fetcher as never
    )

    expect(fetcher).toHaveBeenCalledWith('/api/content/feed', expect.objectContaining({
      query: { type: 'music', sort: 'latest', size: 1 }
    }))
    expect(page).toMatchObject({ nextCursor: 'cursor-2', hasMore: true, size: 1 })
    expect(page.items[0]).toMatchObject({
      id: '9007199254740993',
      coverWidth: 1000,
      coverHeight: 1000,
      commentCount: 2,
      favoriteCount: 3,
      preview: { kind: 'MUSIC', artist: 'Track artist', album: 'Album', durationMs: 185000 }
    })
  })
})
