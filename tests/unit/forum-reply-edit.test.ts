import { describe, expect, it, vi } from 'vitest'
import { editForumReply } from '../../app/features/forum/api/forum'

describe('forum reply edit API', () => {
  it('patches a forum reply with content and returns updated editedAt metadata', async () => {
    const fetcher = vi.fn(async () => ({
      data: {
        id: '9007199254740999',
        floorNo: 2,
        author: { id: '42', displayName: 'Alice', avatarUrl: '' },
        contentHtml: '<p>Updated forum reply</p>',
        replyToUserId: null,
        replyToUserName: null,
        accepted: false,
        likeCount: 3,
        liked: false,
        highlighted: false,
        childCount: 0,
        createdAt: '2026-07-19T01:02:03Z',
        editedAt: '2026-07-19T02:05:00Z',
        children: [],
        authorBanned: false,
        contentMasked: false
      }
    }))

    const updated = await editForumReply('9007199254740997', '9007199254740999', '<p>Updated forum reply</p>', {
      fetcher: fetcher as never
    })

    expect(fetcher).toHaveBeenCalledWith(
      '/api/v1/forum/topics/9007199254740997/replies/9007199254740999',
      expect.objectContaining({
        method: 'PATCH',
        body: { content: '<p>Updated forum reply</p>' }
      })
    )
    expect(updated.contentHtml).toBe('<p>Updated forum reply</p>')
    expect(updated.editedAt).toBe('2026-07-19T02:05:00Z')
  })
})
