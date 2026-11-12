import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchContentFeed, type ContentFeedFetcher } from '../../app/features/content/api/content-feed'
import { registerRequestReplayer } from '../../app/services/http'
import { createRefreshCoordinator } from '../../app/services/auth/refresh-coordinator'

const cleanup: Array<() => void> = []
afterEach(() => { cleanup.splice(0).reverse().forEach(dispose => dispose()) })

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

  it('refreshes an expired feed request once and retains its request context', async () => {
    const refresh = vi.fn(async () => 'refreshed' as const)
    const invalid = vi.fn()
    const coordinator = createRefreshCoordinator({}, { refresh, onSessionInvalid: invalid })
    cleanup.push(() => coordinator.close(), registerRequestReplayer(coordinator.withRefresh))
    const fetcher = vi.fn<ContentFeedFetcher>()
      .mockRejectedValueOnce({ data: { code: 40101, data: null } })
      .mockResolvedValueOnce({ code: 200, data: { items: [], nextCursor: null, hasMore: false, size: 20 } })
    const controller = new AbortController()

    await expect(fetchContentFeed({ type: 'video', apiBase: '/internal' }, { signal: controller.signal }, fetcher))
      .resolves.toMatchObject({ items: [], hasMore: false })
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(fetcher).toHaveBeenCalledTimes(2)
    for (const [, options] of fetcher.mock.calls) {
      expect(options).toMatchObject({ baseURL: '/internal', query: { type: 'video' }, credentials: 'include', retry: false })
      expect(options.signal).toBe(controller.signal)
    }
    expect(invalid).not.toHaveBeenCalled()
  })

  it('preserves the backend business code and localized error key', async () => {
    const fetcher = vi.fn<ContentFeedFetcher>().mockRejectedValue({
      statusCode: 503,
      data: { code: 503, messageKey: 'api.unavailable', data: null }
    })
    await expect(fetchContentFeed({}, {}, fetcher)).rejects.toMatchObject({
      name: 'ApiError', code: 503, messageKey: 'api.unavailable'
    })
  })

  it('provides a localized fallback when the response has no message key', async () => {
    const fetcher = vi.fn<ContentFeedFetcher>().mockRejectedValue({ statusCode: 502 })
    await expect(fetchContentFeed({}, {}, fetcher)).rejects.toMatchObject({
      name: 'ApiError', code: 502, messageKey: 'api.content.fetchContentFeed'
    })
  })
})
