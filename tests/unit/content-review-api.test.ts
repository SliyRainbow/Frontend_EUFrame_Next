/**
 * 后台审核接口：路径、动作的请求体（都带着审核员看到的版本），以及审核台两个版本的映射——
 * 修订稿里新加的子项没有 id、取不到的文件只剩 id，都照样映射出来而不是整篇失败。
 */
import { describe, expect, it, vi } from 'vitest'
import {
  deleteContentByModerator,
  fetchReviewChapter,
  fetchReviewChapters,
  fetchReviewDetail,
  fetchReviewMediaLibrary,
  fetchReviewQueue,
  reviewContent,
  reviseContentByModerator,
  takeDownContent,
  type ApiReviewDetail
} from '../../app/features/content/api/review'
import type { ApiContentArticleDetail } from '../../app/features/content/api/article'
import type { Fetcher } from '../../app/services/http'

function fetcherReturning(data: unknown) {
  return vi.fn(async () => ({ data })) as unknown as Fetcher & ReturnType<typeof vi.fn>
}

function wireArticle(content: ApiContentArticleDetail['content'], title = '线上标题'): ApiContentArticleDetail {
  return {
    id: 5, authorId: 9, type: content.kind, status: 'PUBLISHED', visibility: 'PUBLIC', title, summary: '',
    bodyHtml: '', rating: 'GENERAL', publishedAt: null, updatedAt: '2026-09-27T00:00:00Z', version: 3, tags: [], taxonomy: [],
    cover: null, author: null, stats: { views: 0, likes: 0, comments: 0, favorites: 0 }, content
  }
}

describe('content review api', () => {
  it('maps the queue with ids as strings', async () => {
    const fetcher = fetcherReturning({
      content: [{ id: 5, subject: 'REVISION', type: 'VIDEO', title: '改后的标题', authorId: 9, authorUsername: 'a', authorNickname: null,
        coverUrl: null, submittedAt: '2026-09-27T00:00:00Z', version: 4 }],
      totalElements: 1, totalPages: 1, size: 20, number: 0, first: true, last: true
    })

    const page = await fetchReviewQueue({ page: 2, size: 20 }, { fetcher })

    expect(page.content[0]).toMatchObject({ id: '5', authorId: '9', subject: 'REVISION' })
    expect(fetcher.mock.calls[0]![0]).toBe('/api/v1/admin/content/reviews')
    expect(fetcher.mock.calls[0]![1]).toMatchObject({ query: { page: 2, size: 20 } })
  })

  it('maps both versions of a submitted revision as complete views', async () => {
    const detail: ApiReviewDetail = {
      id: 5, type: 'VIDEO', status: 'PUBLISHED', version: 3, createdAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-27T00:00:00Z',
      publishedAt: '2026-09-02T00:00:00Z', rejectionReason: null,
      author: { id: 9, username: 'author', nickname: '作者', submissionCount: 3, rejectedCount: 1 },
      pending: 'REVISION',
      revision: { status: 'IN_REVIEW', submittedAt: '2026-09-27T00:00:00Z', updatedAt: '2026-09-27T00:00:00Z', rejectionReason: null },
      current: wireArticle({ kind: 'VIDEO', episodes: [{ id: 11, title: '第一集', position: 0,
        source: { id: 101, url: null, mimeType: null, byteSize: 0, durationMs: null, width: null, height: null }, poster: null, subtitles: [] }] }),
      proposed: wireArticle({ kind: 'VIDEO', episodes: [{ id: null, title: '新的一集', position: 0,
        source: { id: 102, url: '/media/102', mimeType: 'video/mp4', byteSize: 1, durationMs: 1000, width: null, height: null }, poster: null, subtitles: [] }] } as unknown as ApiContentArticleDetail['content'], '改后的标题'),
      media: [{ id: 101, role: 'VIDEO', originalFilename: 'a.mp4', mediaKind: 'VIDEO', mimeType: 'video/mp4', byteSize: 1, sha256: 'x',
        status: 'QUARANTINED', durationMs: null, previewUrl: '/media/101', caption: null, editable: true }],
      history: [{ id: 70, reviewerId: 2, reviewerName: '审核员', action: 'REJECT', fromStatus: 'PUBLISHED', toStatus: 'PUBLISHED',
        reasonCode: 'CONTENT_QUALITY', reason: '再改改', internalNote: null, createdAt: '2026-09-20T00:00:00Z', revision: true }],
      riskFlags: ['MEDIA_NOT_READY']
    }

    const mapped = await fetchReviewDetail('5', { fetcher: fetcherReturning(detail) })

    expect(mapped).toMatchObject({ id: '5', author: { id: '9' }, pending: 'REVISION', media: [{ id: '101' }], history: [{ id: '70', reviewerId: '2', revision: true }] })
    if (mapped.current.content.kind !== 'VIDEO' || mapped.proposed?.content.kind !== 'VIDEO') throw new Error('unexpected content')
    expect(mapped.current.content.episodes[0]!.source).toMatchObject({ id: '101', url: '' })
    expect(mapped.proposed.content.episodes[0]).toMatchObject({ id: '', title: '新的一集' })
    expect(mapped.proposed.title).toBe('改后的标题')
  })

  it('loads a chapter body of the current version', async () => {
    const fetcher = fetcherReturning({ id: 50, title: '第一章', bodyHtml: '<p>正文</p>', wordCount: 2 })
    await expect(fetchReviewChapter('5', '50', { fetcher })).resolves.toEqual({ id: '50', title: '第一章', bodyHtml: '<p>正文</p>', wordCount: 2 })
    expect(fetcher.mock.calls[0]![0]).toBe('/api/v1/admin/content/5/chapters/50')
  })

  it('loads multiple chapters in a single deduplicated batch request', async () => {
    const fetcher = fetcherReturning([
      { id: 50, title: '第一章', bodyHtml: '<p>一</p>', wordCount: 1 },
      { id: 51, title: '第二章', bodyHtml: '<p>二</p>', wordCount: 1 }
    ])
    await expect(fetchReviewChapters('5', ['50', '51', '50'], { fetcher })).resolves.toEqual([
      { id: '50', title: '第一章', bodyHtml: '<p>一</p>', wordCount: 1 },
      { id: '51', title: '第二章', bodyHtml: '<p>二</p>', wordCount: 1 }
    ])
    expect(fetcher.mock.calls[0]![0]).toBe('/api/v1/admin/content/5/chapters')
    expect(fetcher.mock.calls[0]![1]).toMatchObject({ query: { ids: '50,51' } })
  })

  it('posts every action with the version the reviewer saw', async () => {
    const fetcher = fetcherReturning('ok')
    const reason = { reasonCode: 'COPYRIGHT', reason: '搬运', note: '内部', version: 3 }

    await reviewContent('5', 'approve', { note: '看过了', version: 3 }, { fetcher })
    await reviewContent('5', 'reject', reason, { fetcher })
    await takeDownContent('5', reason, { fetcher })
    await deleteContentByModerator('5', reason, { fetcher })

    expect(fetcher.mock.calls.map(call => [call[0], (call[1] as { method: string, body: unknown }).method, (call[1] as { body: unknown }).body])).toEqual([
      ['/api/v1/admin/content/5/review', 'POST', { action: 'approve', note: '看过了', version: 3 }],
      ['/api/v1/admin/content/5/review', 'POST', { action: 'reject', ...reason }],
      ['/api/v1/admin/content/5/withdraw', 'POST', reason],
      ['/api/v1/admin/content/5/delete', 'POST', reason]
    ])
  })

  it('returns the new version after a moderator revision', async () => {
    const fetcher = fetcherReturning(4)
    const payload = { title: '标题', tags: [], note: '改错字', version: 3 }
    await expect(reviseContentByModerator('5', payload, { fetcher })).resolves.toBe(4)
    expect(fetcher.mock.calls[0]![0]).toBe('/api/v1/admin/content/5/revision')
  })

  it('queries the article-scoped moderator media library with canonical /media path and decimal string IDs', async () => {
    const fetcher = fetcherReturning({
      items: [
        {
          id: '9007199254740993',
          originalFilename: 'ep02.zh-CN.ass',
          kind: 'SUBTITLE',
          mimeType: 'text/x-ssa',
          byteSize: 4096,
          width: null,
          height: null,
          durationMs: null,
          status: 'READY',
          createdAt: '2026-12-17T08:00:00Z',
          previewable: true,
          inUse: false,
          usedInArticle: false
        }
      ],
      nextCursor: 'cursor-next'
    })

    const page = await fetchReviewMediaLibrary('801', {
      scope: 'AUTHOR',
      kinds: ['SUBTITLE'],
      keyword: '  ep02  ',
      size: 20
    }, { fetcher })

    expect(fetcher.mock.calls[0]![0]).toBe('/api/v1/admin/content/801/media')
    expect(fetcher.mock.calls[0]![1]).toMatchObject({
      query: {
        scope: 'AUTHOR',
        kind: 'SUBTITLE',
        keyword: 'ep02',
        size: 20
      }
    })
    expect(page.items[0]?.id).toBe('9007199254740993')
    expect(page.nextCursor).toBe('cursor-next')
  })
})
