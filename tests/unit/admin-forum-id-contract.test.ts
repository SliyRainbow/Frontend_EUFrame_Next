import { describe, expect, it, vi } from 'vitest'
import { grantAdminForumModerator, revokeAdminForumModerator, createAdminForumBoard, updateAdminForumBoard } from '../../app/features/forum/api/forum-admin'
import { normalizeId } from '../../app/utils/id'

describe('admin forum integer ID contract', () => {
  it.each(['9007199254740993', '9223372036854775807'])('keeps %s exact through grant and revoke JSON bodies', async (id) => {
    const fetcher = vi.fn().mockResolvedValue({ code: 200, data: 'ok' })
    await grantAdminForumModerator('7', id, { fetcher })
    await revokeAdminForumModerator('7', id, { fetcher })
    expect(fetcher).toHaveBeenNthCalledWith(1, '/api/admin/forum/boards/7/moderators',
      expect.objectContaining({ method: 'POST', body: { userId: id } }))
    expect(fetcher).toHaveBeenNthCalledWith(2, '/api/admin/forum/boards/7/moderators/remove',
      expect.objectContaining({ method: 'POST', body: { userId: id } }))
  })

  it('preserves large board category IDs in create and update payloads', async () => {
    const fetcher = vi.fn().mockResolvedValue({ code: 200, data: '8' })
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
