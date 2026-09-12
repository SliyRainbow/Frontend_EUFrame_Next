import { describe, expect, it, vi } from 'vitest'
import { fetchVideoEpisodeDanmaku, type VideoEpisodeDanmakuFetchOptions } from '../../app/features/content/api/video-episode-danmaku'
import { fetchVideoEpisodeWatching, type VideoEpisodeStatsFetchOptions } from '../../app/features/content/api/video-episode-stats'
import { mapContentArticleToVideoDetail } from '../../app/features/content/presentation/content-video-detail'
import type { ContentArticleDetail } from '../../app/features/content/model/content-article'

describe('正式内容 episode danmaku', () => {
  it('loads history by episode id rather than article id', async () => {
    const fetcher = vi.fn(async () => ({
      code: 200,
      data: {
        items: [{ messageId: 'm', episodeId: '11', userId: '9', text: 'hi', time: 1.25, color: '#ff0000', mode: 0 }],
        nextCursor: null,
        hasMore: false
      }
    }))

    const result = await fetchVideoEpisodeDanmaku('11', { fetcher: fetcher as unknown as VideoEpisodeDanmakuFetchOptions['fetcher'] })

    expect(fetcher).toHaveBeenCalledWith('/api/content/video-episodes/11/danmaku', expect.objectContaining({
      query: { limit: 500 }
    }))
    expect(result[0]).toEqual({ text: 'hi', time: 1.25, color: '#FF0000', mode: 0 })
  })

  it('follows the bounded cursor contract when history spans multiple pages', async () => {
    const fetcher = vi.fn(async (_url, options) => {
      const cursor = options?.query?.cursor
      if (!cursor) {
        return {
          code: 200,
          data: {
            items: [{ messageId: 'm1', episodeId: '11', userId: null, text: 'one', time: 1, color: '#ffffff', mode: 0 }],
            nextCursor: 'cursor-1',
            hasMore: true
          }
        }
      }
      return {
        code: 200,
        data: {
          items: [{ messageId: 'm2', episodeId: '11', userId: null, text: 'two', time: 2, color: '#ffffff', mode: 0 }],
          nextCursor: null,
          hasMore: false
        }
      }
    })

    const result = await fetchVideoEpisodeDanmaku('11', {
      fetcher: fetcher as unknown as VideoEpisodeDanmakuFetchOptions['fetcher']
    })

    expect(result.map(item => item.text)).toEqual(['one', 'two'])
    expect(fetcher).toHaveBeenCalledTimes(2)
    expect(fetcher.mock.calls[1]?.[1]?.query).toMatchObject({ cursor: 'cursor-1', limit: 500 })
  })

  it('maps multiple episodes and selects the first episode as player source', () => {
    const article: ContentArticleDetail = {
      id: '1', authorId: '9', type: 'VIDEO', status: 'PUBLISHED', visibility: 'PUBLIC', slug: 'video', title: 'Video',
      summary: 'Summary', bodyHtml: '<p>Body</p>', rating: 'GENERAL', publishedAt: '2026-07-19T00:00:00Z',
      updatedAt: '2026-07-19T00:00:00Z', version: 3, tags: ['tag'], taxonomy: [], cover: null, author: null,
      stats: { views: 1, likes: 2, comments: 3, favorites: 4 },
      content: { kind: 'VIDEO', episodes: [
        { id: '11', title: 'One', position: 0, preview: false, source: { id: '101', url: 'https://cdn.example/1.mp4', mimeType: 'video/mp4', byteSize: 1, durationMs: 1000, width: null, height: null }, poster: null, subtitles: [] },
        { id: '12', title: 'Two', position: 1, preview: false, source: { id: '102', url: 'https://cdn.example/2.mp4', mimeType: 'video/mp4', byteSize: 1, durationMs: 2000, width: null, height: null }, poster: null, subtitles: [] }
      ] }
    }

    const detail = mapContentArticleToVideoDetail(article)

    expect(detail.player.sourceUrl).toBe('https://cdn.example/1.mp4')
    expect(detail.episodes.map(item => item.id)).toEqual(['11', '12'])
  })

  it('loads and normalizes the current viewer snapshot by episode id', async () => {
    const fetcher = vi.fn(async () => ({ code: 200, data: { watching: 3.9 } }))

    const result = await fetchVideoEpisodeWatching('11', { fetcher: fetcher as unknown as VideoEpisodeStatsFetchOptions['fetcher'] })

    expect(fetcher).toHaveBeenCalledWith('/api/content/video-episodes/11/watching', expect.any(Object))
    expect(result).toEqual({ watching: 3 })
  })
})
