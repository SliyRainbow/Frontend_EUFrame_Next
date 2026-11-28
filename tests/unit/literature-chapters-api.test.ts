import { describe, expect, it, vi } from 'vitest'
import { fetchReadableLiteratureChapter } from '../../app/features/content/api/literature-chapters'
import {
  deleteContentArticle,
  discardContentRevision,
  fetchEditableChapterBody
} from '../../app/features/content/api/content-authoring'
import type { Fetcher } from '../../app/services/http'

function fetcherReturning(data: unknown) {
  return vi.fn(async () => ({ data })) as unknown as Fetcher & ReturnType<typeof vi.fn>
}

describe('reading a chapter', () => {
  it('maps the neighbours of a readable chapter', async () => {
    const fetcher = fetcherReturning({
      id: 12, articleId: 9, position: 1, title: '二', bodyHtml: '<p>x</p>', wordCount: 1,
      publishedAt: '2026-09-01T00:00:00Z', updatedAt: '2026-09-01T00:00:00Z', previousChapterId: 11, nextChapterId: null
    })
    await expect(fetchReadableLiteratureChapter('9', '12', { fetcher })).resolves.toMatchObject({
      id: '12', articleId: '9', previousChapterId: '11', nextChapterId: null
    })
    expect(fetcher.mock.calls[0]![0]).toBe('/api/v1/content/articles/9/chapters/12')
  })

  it('keeps a chapter without a first publication time undated', async () => {
    const fetcher = fetcherReturning({
      id: 12, articleId: 9, position: 0, title: '一', bodyHtml: '', wordCount: 0,
      publishedAt: null, updatedAt: '2026-09-01T00:00:00Z', previousChapterId: null, nextChapterId: null
    })
    await expect(fetchReadableLiteratureChapter('9', '12', { fetcher })).resolves.toMatchObject({ publishedAt: null })
  })

  it('keeps every id inside its own path segment', async () => {
    const fetcher = fetcherReturning({
      id: 1, articleId: 1, position: 0, title: '一', bodyHtml: '', wordCount: 0,
      publishedAt: null, updatedAt: '2026-09-01T00:00:00Z', previousChapterId: null, nextChapterId: null
    })
    await fetchReadableLiteratureChapter('../9', '1', { fetcher })
    expect(fetcher.mock.calls[0]![0]).toBe('/api/v1/content/articles/..%2F9/chapters/1')
  })
})

describe('writing a novel as one work', () => {
  it('loads the body of one chapter for the editor', async () => {
    const fetcher = fetcherReturning({ id: 12, title: '二', bodyHtml: '<p>正文</p>', wordCount: 2 })
    await expect(fetchEditableChapterBody('9', '12', { fetcher })).resolves.toBe('<p>正文</p>')
    expect(fetcher.mock.calls[0]![0]).toBe('/api/v1/content/articles/9/chapters/12/edit')
  })

  it('sends the expected version when discarding a revision or deleting the work', async () => {
    const fetcher = fetcherReturning(5)
    await expect(discardContentRevision('9', 4, { fetcher })).resolves.toBe(5)
    expect(fetcher.mock.calls[0]![0]).toBe('/api/v1/content/articles/9/revision')
    expect(fetcher.mock.calls[0]![1]).toMatchObject({ method: 'DELETE', query: { expectedVersion: 4 } })

    fetcher.mockResolvedValueOnce(undefined)
    await deleteContentArticle('9', 5, { fetcher })
    expect(fetcher.mock.calls[1]![0]).toBe('/api/v1/content/articles/9')
    expect(fetcher.mock.calls[1]![1]).toMatchObject({ method: 'DELETE', query: { expectedVersion: 5 } })
  })
})
