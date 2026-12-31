import { describe, expect, it, vi } from 'vitest'
import { resetNuxtImportMocks, useI18n } from '#imports'
import {
  deleteArticleComment,
  editArticleComment,
  fetchArticleActionStatus,
  fetchArticleCommentReplies,
  fetchArticleComments,
  fetchArticleCommentThread,
  pinArticleComment,
  postArticleComment,
  setArticleCollected,
  setArticleLike,
  setCommentLike,
  unpinArticleComment
} from '../../app/features/content/api/articleActions'
import { ApiError } from '../../app/services/http'
import { resolveErrorMessage } from '../../app/utils/errorMessage'

describe('article actions API', () => {
  it('combines interaction and collection status', async () => {
    const fetcher = vi.fn(async (url: string) => ({ data: url.includes('/collections/') ? { collected: true } : { liked: true } }))

    await expect(fetchArticleActionStatus('7', { fetcher: fetcher as never }))
      .resolves.toEqual({ liked: true, collected: true })
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('uses explicit idempotent methods instead of toggle endpoints', async () => {
    const fetcher = vi.fn(async (_url: string, options?: { method?: string }) => ({ data: options?.method !== 'DELETE' }))

    await expect(setArticleLike('7', { fetcher: fetcher as never }, true)).resolves.toBe(true)
    await expect(setArticleCollected('7', { fetcher: fetcher as never }, false)).resolves.toBe(false)
    await expect(setCommentLike('7', '9', false, { fetcher: fetcher as never })).resolves.toBe(false)
    expect(fetcher.mock.calls.map(call => call[1]?.method)).toEqual(['PUT', 'DELETE', 'DELETE'])
  })

  it('maps cursor pages and nested comments to the existing presentation DTO', async () => {
    const fetcher = vi.fn(async () => ({ data: {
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
      } }))

    const page = await fetchArticleComments('7', { fetcher: fetcher as never, size: 20 })
    expect(page).toMatchObject({ nextCursor: '10', hasMore: true })
    expect(page.items[0]).toMatchObject({ id: '11', author: 'Alice', content: '<safe text>', isLiked: true })
    expect(page.items[0]?.children?.[0]).toMatchObject({ id: '12', replyToUserId: '2', replyToUser: 'Alice' })
  })

  // 作品评论没有特权视角：封禁账号的评论对所有人屏蔽，回复它的评论照常
  it('marks comments of banned accounts as masked and leaves the replies to them alone', async () => {
    const fetcher = vi.fn(async () => ({ data: {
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
      } }))

    const [masked] = (await fetchArticleComments('7', { fetcher: fetcher as never })).items
    expect(masked).toMatchObject({ id: '11', author: 'Spammer', likes: 3, authorBanned: true, contentMasked: true })
    expect(masked?.children?.[0]).toMatchObject({ id: '12', content: 'Reply' })
    expect(masked?.children?.[0]).not.toHaveProperty('contentMasked')
  })

  // 老站游客：署名是他当时填的昵称，没有主页可去；回复游客的评论同理
  it('carries the legacy guest flags so guest names are not rendered as profile links', async () => {
    const fetcher = vi.fn(async () => ({ data: {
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
      } }))

    const [guest] = (await fetchArticleComments('7', { fetcher: fetcher as never })).items
    expect(guest).toMatchObject({ author: '小马迷', authorGuest: true })
    expect(guest).not.toHaveProperty('replyToGuest')
    expect(guest?.children?.[0]).toMatchObject({ replyToUser: '小马迷', replyToGuest: true })
    expect(guest?.children?.[0]).not.toHaveProperty('authorGuest')
  })

  it('keeps BIGINT reply identifiers as exact decimal strings', async () => {
    const fetcher = vi.fn(async (_url: string, options?: { body?: unknown }) => ({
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

  it('edits an article comment via PATCH and maps pinned and editedAt fields', async () => {
    const fetcher = vi.fn(async () => ({
      data: {
        id: '9007199254740999',
        userId: '2',
        author: 'Alice',
        avatarUrl: null,
        content: 'Updated comment',
        contentHtml: '<p>Updated comment</p>',
        createdAt: '2026-07-19T01:02:03Z',
        editedAt: '2026-07-19T02:03:04Z',
        pinned: true,
        likes: 5,
        liked: false,
        replyToUserId: null,
        replyToUser: null,
        children: []
      }
    }))

    const updated = await editArticleComment('7', '9007199254740999', '<p>Updated comment</p>', {
      fetcher: fetcher as never
    })

    expect(fetcher).toHaveBeenCalledWith(
      '/api/v1/interaction/articles/7/comments/9007199254740999',
      expect.objectContaining({ method: 'PATCH', body: { content: '<p>Updated comment</p>' } })
    )
    expect(updated).toMatchObject({
      id: '9007199254740999',
      content: 'Updated comment',
      contentHtml: '<p>Updated comment</p>',
      pinned: true,
      editedAt: '2026-07-19T02:03:04Z'
    })
  })

  it('pins and unpins an article comment via PUT and DELETE /pin', async () => {
    const fetcher = vi.fn(async (_url: string, options?: { method?: string }) => ({
      data: {
        id: '15',
        userId: '2',
        author: 'Alice',
        avatarUrl: null,
        content: 'Root comment',
        createdAt: '2026-07-19T01:02:03Z',
        pinned: options?.method === 'PUT',
        editedAt: null,
        likes: 1,
        liked: false,
        replyToUserId: null,
        replyToUser: null,
        children: []
      }
    }))

    const pinned = await pinArticleComment('7', '15', { fetcher: fetcher as never })
    const unpinned = await unpinArticleComment('7', '15', { fetcher: fetcher as never })

    expect(fetcher.mock.calls[0]?.[0]).toBe('/api/v1/interaction/articles/7/comments/15/pin')
    expect(fetcher.mock.calls[0]?.[1]?.method).toBe('PUT')
    expect(pinned.pinned).toBe(true)

    expect(fetcher.mock.calls[1]?.[0]).toBe('/api/v1/interaction/articles/7/comments/15/pin')
    expect(fetcher.mock.calls[1]?.[1]?.method).toBe('DELETE')
    expect(unpinned.pinned).toBeUndefined()
  })

  it('leaves empty comment authors blank instead of prefixing hardcoded Chinese', async () => {
    const fetcher = vi.fn(async () => ({
      data: {
        nextCursor: null,
        hasMore: false,
        items: [{
          id: 31, userId: 77, author: '   ', avatarUrl: null, content: 'Hello',
          createdAt: '2026-07-19T01:02:03Z', likes: 0, liked: false,
          replyToUserId: null, replyToUser: null, children: []
        }]
      }
    }))

    const [item] = (await fetchArticleComments('7', { fetcher: fetcher as never })).items
    expect(item).toMatchObject({ id: '31', userId: '77', author: '' })
  })

  it('emits api.interaction.* fallback keys that resolve to en-US with zero CJK and preserves problem.detail', async () => {
    resetNuxtImportMocks()
    const { setLocale, t } = useI18n()
    setLocale('en-US')
    const CJK = /[\u4E00-\u9FFF]/

    const failingFetcher = vi.fn(async () => {
      throw Object.assign(new Error('Network error'), { statusCode: 500 })
    })

    const cases: Array<[string, () => Promise<unknown>]> = [
      ['api.interaction.fetchLikeStatus', () => fetchArticleActionStatus('7', { fetcher: failingFetcher as never })],
      ['api.interaction.fetchCollectionStatus', () => fetchArticleActionStatus('7', {
        fetcher: vi.fn(async (url: string) => {
          if (url.includes('/collections/')) throw Object.assign(new Error('Network error'), { statusCode: 500 })
          return { data: { liked: false } }
        }) as never
      })],
      ['api.interaction.likeArticle', () => setArticleLike('7', { fetcher: failingFetcher as never }, true)],
      ['api.interaction.unlikeArticle', () => setArticleLike('7', { fetcher: failingFetcher as never }, false)],
      ['api.interaction.collectArticle', () => setArticleCollected('7', { fetcher: failingFetcher as never }, true)],
      ['api.interaction.uncollectArticle', () => setArticleCollected('7', { fetcher: failingFetcher as never }, false)],
      ['api.interaction.comments', () => fetchArticleComments('7', { fetcher: failingFetcher as never })],
      ['api.interaction.comments', () => fetchArticleCommentThread('7', '9', { fetcher: failingFetcher as never })],
      ['api.interaction.comments', () => fetchArticleCommentReplies('7', '9', { fetcher: failingFetcher as never })],
      ['api.interaction.postComment', () => postArticleComment('7', { content: 'hi' }, { fetcher: failingFetcher as never })],
      ['api.interaction.likeComment', () => setCommentLike('7', '9', true, { fetcher: failingFetcher as never })],
      ['api.interaction.unlikeComment', () => setCommentLike('7', '9', false, { fetcher: failingFetcher as never })],
      ['api.interaction.deleteComment', () => deleteArticleComment('7', '9', { fetcher: failingFetcher as never })],
      ['api.interaction.editComment', () => editArticleComment('7', '9', 'edit', { fetcher: failingFetcher as never })],
      ['api.interaction.pinComment', () => pinArticleComment('7', '9', { fetcher: failingFetcher as never })],
      ['api.interaction.unpinComment', () => unpinArticleComment('7', '9', { fetcher: failingFetcher as never })]
    ]

    for (const [expectedCode, run] of cases) {
      let caught: unknown
      try {
        await run()
      } catch (error) {
        caught = error
      }
      expect(caught).toBeInstanceOf(ApiError)
      expect((caught as ApiError).code).toBe(expectedCode)
      const resolved = resolveErrorMessage(caught, t, 'common.loadFailed')
      expect(resolved).not.toBe(expectedCode)
      expect(resolved).not.toMatch(CJK)
    }

    const problemFetcher = vi.fn(async () => {
      throw {
        statusCode: 403,
        data: { type: 'about:blank', title: 'Forbidden', status: 403, detail: 'Comments are locked by moderator', code: 'COMMENT_LOCKED' }
      }
    })
    let problemErr: unknown
    try {
      await postArticleComment('7', { content: 'hi' }, { fetcher: problemFetcher as never })
    } catch (error) {
      problemErr = error
    }
    expect(resolveErrorMessage(problemErr, t, 'common.loadFailed')).toBe('Comments are locked by moderator')
    resetNuxtImportMocks()
  })
})
