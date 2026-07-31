import { describe, expect, it, vi } from 'vitest'
import {
  fetchArticleActionStatus,
  fetchArticleComments,
  postArticleComment,
  setArticleCollected,
  setArticleLike,
  setCommentLike
} from '../../app/features/content/api/article-actions'

describe('article actions API', () => {
  it('combines interaction and collection status', async () => {
    const fetcher = vi.fn(async (url: string) => ({
      code: 200,
      message: 'ok',
      data: url.includes('/collections/') ? { collected: true } : { liked: true }
    }))

    await expect(fetchArticleActionStatus('7', { fetcher: fetcher as never }))
      .resolves.toEqual({ liked: true, collected: true })
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('uses explicit idempotent methods instead of toggle endpoints', async () => {
    const fetcher = vi.fn(async (_url: string, options?: { method?: string }) => ({
      code: 200, message: 'ok', data: options?.method !== 'DELETE'
    }))

    await expect(setArticleLike('7', { fetcher: fetcher as never }, true)).resolves.toBe(true)
    await expect(setArticleCollected('7', { fetcher: fetcher as never }, false)).resolves.toBe(false)
    await expect(setCommentLike('7', '9', false, { fetcher: fetcher as never })).resolves.toBe(false)
    expect(fetcher.mock.calls.map(call => call[1]?.method)).toEqual(['PUT', 'DELETE', 'DELETE'])
  })

  it('maps cursor pages and nested comments to the existing presentation DTO', async () => {
    const fetcher = vi.fn(async () => ({
      code: 200,
      message: 'ok',
      data: {
        nextCursor: '10',
        hasMore: true,
        items: [{
          id: 11, userId: 2, author: 'Alice', avatarUrl: null, content: '<safe text>',
          createdAt: '2026-07-19T01:02:03Z', likes: 3, liked: true,
          replyToUserId: null, replyToUser: null,
          children: [{
            id: 12, userId: 3, author: 'Bob', avatarUrl: '', content: 'Reply',
            createdAt: '2026-07-19T01:03:03Z', likes: 0, liked: false,
            replyToUserId: 2, replyToUser: 'Alice', children: []
          }]
        }]
      }
    }))

    const page = await fetchArticleComments('7', { fetcher: fetcher as never, size: 20 })
    expect(page).toMatchObject({ nextCursor: '10', hasMore: true })
    expect(page.items[0]).toMatchObject({ id: '11', author: 'Alice', content: '<safe text>', isLiked: true })
    expect(page.items[0]?.children?.[0]).toMatchObject({ id: '12', replyToUserId: '2', replyToUser: 'Alice' })
  })

  it('keeps BIGINT reply identifiers as exact decimal strings', async () => {
    const fetcher = vi.fn(async (_url: string, options?: { body?: unknown }) => ({
      code: 200,
      message: 'ok',
      data: {
        id: '1', userId: '2', author: 'Alice', avatarUrl: null, content: 'Reply',
        createdAt: '2026-07-19T01:02:03Z', likes: 0, liked: false,
        replyToUserId: '9007199254740998', replyToUser: 'Bob', children: []
      },
      requestBody: options?.body
    }))

    await postArticleComment('7', {
      content: 'Reply',
      parentId: '9007199254740997',
      replyToUserId: '9007199254740998'
    }, { fetcher: fetcher as never })

    expect(fetcher.mock.calls[0]?.[1]?.body).toEqual({
      content: 'Reply',
      parentId: '9007199254740997',
      replyToUserId: '9007199254740998'
    })
  })
})
