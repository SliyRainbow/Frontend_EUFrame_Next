import { describe, expect, it, vi } from 'vitest'
import {
  grantAdminForumModerator, revokeAdminForumModerator, createAdminForumBoard, updateAdminForumBoard,
  fetchAdminForumTopicImages, fetchAdminForumTopicHistory, fetchAdminForumReplies
} from '../../app/features/forum/api/admin'
import { normalizeId } from '../../app/utils/id'

describe('admin forum integer ID contract', () => {
  it('keeps topic, event and reply identifiers exact in history and comment management', async () => {
    const topicId = '9007199254740993'
    const id = '9223372036854775807'
    const signal = new AbortController().signal
    const fetcher = vi.fn()
      .mockResolvedValueOnce({ data: { content: [{ id }], totalPages: 4 } })
      .mockResolvedValueOnce({ data: { content: [{ id, topicId, authorId: 8, parentReplyId: 4 }] } })
    const history = await fetchAdminForumTopicHistory(topicId, 2, { fetcher, signal })
    expect(fetcher).toHaveBeenCalledWith('/api/v1/admin/forum/topics/9007199254740993/history',
      expect.objectContaining({ signal, query: { page: 2, size: 12 } }))
    expect(history.content[0]?.id).toBe(id)
    const replies = await fetchAdminForumReplies({ topicId }, { fetcher, signal })
    expect(fetcher).toHaveBeenCalledWith('/api/v1/admin/forum/replies',
      expect.objectContaining({ signal, query: expect.objectContaining({ topicId }) }))
    expect(replies.content[0]).toMatchObject({ id, topicId, authorId: '8', parentReplyId: '4' })
  })

  it('keeps forum image queries scoped to the exact topic, with no client-specified owner', async () => {
    const fetcher = vi.fn().mockResolvedValue({ data: { items: [{ id: '9223372036854775807' }, { id: 17 }], nextCursor: 'next' } })
    const signal = new AbortController().signal
    const page = await fetchAdminForumTopicImages('9007199254740993', {
      scope: 'TOPIC', keyword: '  cover  ', cursor: 'current', size: 5
    }, { fetcher, signal })
    expect(fetcher).toHaveBeenCalledWith('/api/v1/admin/forum/topics/9007199254740993/media', expect.objectContaining({
      signal, query: { scope: 'TOPIC', keyword: 'cover', cursor: 'current', size: 5 }
    }))
    expect(page).toEqual({ items: [{ id: '9223372036854775807' }, { id: '17' }], nextCursor: 'next' })
  })

  it.each(['9007199254740993', '9223372036854775807'])('keeps %s exact through grant and revoke JSON bodies', async (id) => {
    const fetcher = vi.fn().mockResolvedValue({ data: 'ok' })
    await grantAdminForumModerator('7', id, { fetcher })
    await revokeAdminForumModerator('7', id, { fetcher })
    expect(fetcher).toHaveBeenNthCalledWith(1, '/api/v1/admin/forum/boards/7/moderators',
      expect.objectContaining({ method: 'POST', body: { userId: id } }))
    expect(fetcher).toHaveBeenNthCalledWith(2, '/api/v1/admin/forum/boards/7/moderators/remove',
      expect.objectContaining({ method: 'POST', body: { userId: id } }))
  })

  it('preserves large board category IDs in create and update payloads', async () => {
    const fetcher = vi.fn().mockResolvedValue({ data: '8' })
    const payload = { name: 'Board', sort: 0, categoryId: '9007199254740993' }
    await createAdminForumBoard(payload, { fetcher })
    await updateAdminForumBoard('8', payload, { fetcher })
    expect(fetcher.mock.calls.map(call => call[1].body.categoryId)).toEqual([payload.categoryId, payload.categoryId])
  })

  it.each([Number.MAX_SAFE_INTEGER + 1, Number.NaN, Number.POSITIVE_INFINITY, 1.5])(
    'rejects an already imprecise or non-integer numeric ID before any request: %s', (id) => {
      const fetcher = vi.fn()
      expect(() => grantAdminForumModerator('7', id, { fetcher })).toThrow(/exact integer/)
      expect(fetcher).not.toHaveBeenCalled()
    })

  it('continues accepting exact legacy numeric IDs', () => {
    expect(normalizeId(42)).toBe('42')
    expect(normalizeId(Number.MAX_SAFE_INTEGER)).toBe('9007199254740991')
  })
})
