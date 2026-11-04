import { deleteModerationComment, fetchModerationComments } from '../../app/features/content/api/comment-moderation'
import type { Fetcher } from '../../app/services/http'

function fetcherReturning(data: unknown) {
  return vi.fn(async () => ({ code: 200, message: 'ok', data })) as unknown as Fetcher & ReturnType<typeof vi.fn>
}

describe('comment moderation api', () => {
  it('sends only the filters that are set', async () => {
    const fetcher = fetcherReturning({
      content: [{
        id: '501', articleId: '77', articleTitle: null, articleType: 'VIDEO', authorId: '9', authorName: '夜流',
        authorAvatarUrl: null, legacyGuest: false, parentId: '480', replyCount: 0, content: '评论', status: 'VISIBLE',
        likeCount: 0, createdAt: '2026-09-26T08:00:00Z', deletedBy: null, deletedByName: null, deletedAt: null, deleteReason: null
      }],
      totalElements: 1, totalPages: 1, number: 0, size: 20
    })

    await fetchModerationComments(
      { status: 'visible', keyword: '  广告 ', articleId: '', userId: '9', page: 2, size: 20 },
      { fetcher }
    )
    const [url, options] = fetcher.mock.calls[0] as [string, { query: Record<string, unknown> }]
    expect(url).toBe('/api/admin/comments')
    expect(options.query).toEqual({ status: 'visible', keyword: '广告', articleId: undefined, userId: '9', page: 2, size: 20 })
  })

  it('maps a page with nullable fields filled in', async () => {
    const fetcher = fetcherReturning({
      content: [{
        id: '501', articleId: '77', articleTitle: null, articleType: 'VIDEO', authorId: '9', authorName: '老站的小明',
        authorAvatarUrl: null, legacyGuest: true, parentId: null, replyCount: 2, content: null, status: 'DELETED',
        likeCount: 0, createdAt: '2026-09-26T08:00:00Z', deletedBy: 1, deletedByName: '审核员乙',
        deletedAt: '2026-09-27T00:00:00Z', deleteReason: '广告'
      }],
      totalElements: 1, totalPages: 1, number: 0, size: 20
    })

    const page = await fetchModerationComments({ status: 'deleted', page: 1, size: 20 }, { fetcher })

    expect(page.content[0]).toMatchObject({
      id: '501', articleTitle: '', authorAvatarUrl: '', legacyGuest: true, parentId: null, content: '', deletedBy: '1'
    })
  })

  it('posts the reason and returns how many comments went', async () => {
    const fetcher = fetcherReturning({ articleId: '77', deletedCount: 3 })

    await expect(deleteModerationComment('501', '广告', { fetcher })).resolves.toEqual({ articleId: '77', deletedCount: 3 })
    const [url, options] = fetcher.mock.calls[0] as [string, { method: string, body: unknown }]
    expect(url).toBe('/api/admin/comments/501/delete')
    expect(options.method).toBe('POST')
    expect(options.body).toEqual({ reason: '广告' })
  })
})
