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

  // 作品评论没有特权视角：封禁账号的评论对所有人屏蔽，回复它的评论照常
  it('marks comments of banned accounts as masked and leaves the replies to them alone', async () => {
    const fetcher = vi.fn(async () => ({
      code: 200,
      message: 'ok',
      data: {
        nextCursor: null,
        hasMore: false,
        items: [{
          id: 11, userId: 2, author: 'Spammer', avatarUrl: null, content: '', contentHtml: '',
          createdAt: '2026-07-19T01:02:03Z', likes: 3, liked: false,
          replyToUserId: null, replyToUser: null, mentions: [], authorBanned: true,
          children: [{
            id: 12, userId: 3, author: 'Bob', avatarUrl: '', content: 'Reply',
            createdAt: '2026-07-19T01:03:03Z', likes: 0, liked: false,
            replyToUserId: 2, replyToUser: 'Spammer', authorBanned: false, children: []
          }]
        }]
      }
    }))

    const [masked] = (await fetchArticleComments('7', { fetcher: fetcher as never })).items
    expect(masked).toMatchObject({ id: '11', author: 'Spammer', likes: 3, authorBanned: true, contentMasked: true })
    expect(masked?.children?.[0]).toMatchObject({ id: '12', content: 'Reply' })
    expect(masked?.children?.[0]).not.toHaveProperty('contentMasked')
  })

  // 老站游客：署名是他当时填的昵称，没有主页可去；回复游客的评论同理
  it('carries the legacy guest flags so guest names are not rendered as profile links', async () => {
    const fetcher = vi.fn(async () => ({
      code: 200,
      message: 'ok',
      data: {
        nextCursor: null,
        hasMore: false,
        items: [{
          id: 21, userId: 3423, author: '小马迷', avatarUrl: '', content: '好看',
          createdAt: '2024-03-01T01:02:03Z', likes: 0, liked: false,
          replyToUserId: null, replyToUser: null, authorBanned: false, authorGuest: true, replyToGuest: false,
          children: [{
            id: 22, userId: 3, author: 'Bob', avatarUrl: '', content: '同感',
            createdAt: '2024-03-01T01:03:03Z', likes: 0, liked: false,
            replyToUserId: 3423, replyToUser: '小马迷', authorGuest: false, replyToGuest: true, children: []
          }]
        }]
      }
    }))

    const [guest] = (await fetchArticleComments('7', { fetcher: fetcher as never })).items
    expect(guest).toMatchObject({ author: '小马迷', authorGuest: true })
    expect(guest).not.toHaveProperty('replyToGuest')
    expect(guest?.children?.[0]).toMatchObject({ replyToUser: '小马迷', replyToGuest: true })
    expect(guest?.children?.[0]).not.toHaveProperty('authorGuest')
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
