import { describe, expect, it, vi } from 'vitest'
import {
  fetchLiteratureReadingProgress,
  saveLiteratureReadingProgress
} from '../../app/features/content/api/literatureReadingProgress'
import { ApiError, type Fetcher } from '../../app/services/http'

function fetcherReturning(data: unknown) {
  return vi.fn(async () => ({ data })) as unknown as Fetcher & ReturnType<typeof vi.fn>
}

describe('literature reading progress API client', () => {
  it('fetches and normalizes reading progress from /reading/progress', async () => {
    const fetcher = fetcherReturning({
      articleId: '9007199254740993',
      chapterId: '9007199254740999',
      scrollRatio: 1.4,
      updatedAt: '2026-12-29T10:00:00Z'
    })
    await expect(fetchLiteratureReadingProgress('9007199254740993', { fetcher })).resolves.toEqual({
      articleId: '9007199254740993',
      chapterId: '9007199254740999',
      scrollRatio: 1,
      updatedAt: '2026-12-29T10:00:00Z'
    })
    expect(fetcher.mock.calls[0]![0]).toBe('/api/v1/content/articles/9007199254740993/reading/progress')
  })

  it('returns null when the server has no progress or the saved chapter was deleted', async () => {
    const fetcher = fetcherReturning(null)
    await expect(fetchLiteratureReadingProgress('9', { fetcher })).resolves.toBeNull()
  })

  it('serializes PUT payload with string chapterId, clamped scrollRatio, CSRF header and ISO updatedAt', async () => {
    const timestamp = Date.parse('2026-12-29T10:15:30.000Z')
    const fetcher = fetcherReturning({
      articleId: '9',
      chapterId: '12',
      scrollRatio: 0.65,
      updatedAt: '2026-12-29T10:15:30.000Z'
    })
    const result = await saveLiteratureReadingProgress('9', {
      chapterId: '12',
      scrollRatio: -0.25,
      updatedAt: timestamp
    }, { fetcher })

    expect(result).toEqual({
      articleId: '9',
      chapterId: '12',
      scrollRatio: 0.65,
      updatedAt: '2026-12-29T10:15:30.000Z'
    })
    expect(fetcher.mock.calls[0]![0]).toBe('/api/v1/content/articles/9/reading/progress')
    expect(fetcher.mock.calls[0]![1]).toMatchObject({
      method: 'PUT',
      headers: { 'X-EUFrame-CSRF': '1' },
      body: {
        chapterId: '12',
        scrollRatio: 0,
        updatedAt: '2026-12-29T10:15:30.000Z'
      }
    })
  })

  it('omits updatedAt when not provided or non-positive and keeps ids path-encoded', async () => {
    const fetcher = fetcherReturning({
      articleId: '9',
      chapterId: '12',
      scrollRatio: 0.5,
      updatedAt: '2026-12-29T10:15:30.000Z'
    })
    await saveLiteratureReadingProgress('../9', { chapterId: '12', scrollRatio: 0.5, updatedAt: 0 }, { fetcher })
    expect(fetcher.mock.calls[0]![0]).toBe('/api/v1/content/articles/..%2F9/reading/progress')
    expect(fetcher.mock.calls[0]![1]?.body).toEqual({ chapterId: '12', scrollRatio: 0.5 })
  })

  it('marks background GET and PUT errors as silent so reading is never interrupted', async () => {
    const failingFetcher = vi.fn(async () => {
      throw new ApiError(503, 'service unavailable')
    }) as unknown as Fetcher

    await expect(fetchLiteratureReadingProgress('9', { fetcher: failingFetcher }))
      .rejects.toMatchObject({ status: 503, silent: true })
    await expect(saveLiteratureReadingProgress('9', { chapterId: '12', scrollRatio: 0.2 }, { fetcher: failingFetcher }))
      .rejects.toMatchObject({ status: 503, silent: true })
  })
})
