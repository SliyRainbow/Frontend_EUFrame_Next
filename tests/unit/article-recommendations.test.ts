import { describe, expect, it, vi } from 'vitest'
import type { ApiFeedItem } from '../../app/features/content/api/content-feed'
import { fetchArticleRecommendations } from '../../app/features/content/api/article-recommendations'

function content(id: number, type: 'VIDEO' | 'MUSIC', artist = ''): ApiFeedItem {
  return {
    id,
    authorId: id,
    type,
    title: `${type} ${id}`,
    summary: '',
    cover: { id, url: `/cover/${id}.jpg`, width: 320, height: 180 },
    author: { id, displayName: `Publisher ${id}`, avatarUrl: null },
    stats: { views: id * 10, likes: 0, comments: 0, favorites: 0 },
    publishedAt: '2026-07-19T00:00:00Z',
    tags: [],
    preview: type === 'MUSIC'
      ? { kind: 'MUSIC', artist, album: '', durationMs: null }
      : { kind: 'VIDEO', durationMs: null }
  }
}

function page(items: ApiFeedItem[]) {
  return { code: 200, message: 'success', data: { items, nextCursor: null, hasMore: false, size: items.length } }
}

describe('fetchArticleRecommendations', () => {
  it('uses site-wide popular results, enforces the current type quota, excludes current and deduplicates', async () => {
    const fetcher = vi.fn(async (_url: string, options: { query: { type?: string } }) => {
      if (options.query.type === 'video') return page([content(1, 'VIDEO'), content(3, 'VIDEO'), content(4, 'VIDEO')])
      if (options.query.type === 'music') return page([content(2, 'MUSIC', 'Artist 2'), content(5, 'MUSIC', 'Artist 5')])
      return page([content(1, 'VIDEO'), content(2, 'MUSIC', 'Artist 2'), content(2, 'MUSIC', 'Artist 2'), content(3, 'VIDEO')])
    })

    const items = await fetchArticleRecommendations({ currentId: 1, currentType: 'VIDEO', size: 4, fetcher })

    expect(items).toHaveLength(4)
    expect(items.filter(item => item.type === 'VIDEO')).toHaveLength(2)
    expect(items.map(item => `${item.type}:${item.id}`)).toEqual(['VIDEO:3', 'VIDEO:4', 'MUSIC:2', 'MUSIC:5'])
    expect(new Set(items.map(item => `${item.type}:${item.id}`)).size).toBe(items.length)
    expect(items.find(item => item.id === '2')?.subtitle).toBe('Artist 2')
  })

  it('fills a short mixed feed from the other type without swallowing failures', async () => {
    const fetcher = vi.fn(async (_url: string, options: { query: { type?: string } }) => {
      if (options.query.type === 'music') return page([content(7, 'MUSIC', 'Artist')])
      if (options.query.type === 'video') return page([content(8, 'VIDEO'), content(9, 'VIDEO')])
      return page([])
    })
    await expect(fetchArticleRecommendations({ currentId: 6, currentType: 'MUSIC', size: 3, fetcher })).resolves.toHaveLength(3)

    const failing = vi.fn(async () => { throw new Error('recommendations unavailable') })
    await expect(fetchArticleRecommendations({ currentId: 1, currentType: 'VIDEO', fetcher: failing })).rejects.toThrow('recommendations unavailable')
  })
})
