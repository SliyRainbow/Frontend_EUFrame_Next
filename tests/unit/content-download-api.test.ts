import { apiProblem } from '../fixtures/api-problem'
import { fetchDownloadUrl } from '../../app/features/content/api/content-download'
import { ApiError } from '../../app/services/http'

describe('fetchDownloadUrl', () => {
  it('rejects a download grant outside the resource envelope', async () => {
    const fetcher = vi.fn(async () => ({ url: 'https://cdn.test/1', expiresAt: '2026-01-01T00:00:00Z' }))
    await expect(fetchDownloadUrl('55', { fetcher: fetcher as never })).rejects.toBeInstanceOf(ApiError)
  })

  it('reads a download grant from the resource representation', async () => {
    const fetcher = vi.fn(async () => ({ data: { url: 'https://cdn.test/2', expiresAt: 'x' } }))
    const grant = await fetchDownloadUrl('7', { fetcher: fetcher as never })
    expect(grant).toEqual({ url: 'https://cdn.test/2', expiresAt: 'x' })
  })

  it('surfaces a rejected request as an ApiError so 401/429 reach the global toast', async () => {
    const fetcher = vi.fn(async () => {
      throw Object.assign(new Error('too many'), { data: apiProblem(429, "api.rate_limited", '下载过于频繁') })
    })
    await expect(fetchDownloadUrl('9', { fetcher: fetcher as never })).rejects.toBeInstanceOf(ApiError)
  })
})
