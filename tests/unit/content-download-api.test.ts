import { fetchDownloadUrl } from '../../app/features/content/api/content-download'
import { ApiError } from '../../app/services/http'

describe('fetchDownloadUrl', () => {
  it('reads the bare { url, expiresAt } payload (the endpoint is not Result-wrapped)', async () => {
    const fetcher = vi.fn(async () => ({ url: 'https://cdn.test/1', expiresAt: '2026-01-01T00:00:00Z' }))
    const grant = await fetchDownloadUrl('55', { fetcher: fetcher as never })
    expect(grant).toEqual({ url: 'https://cdn.test/1', expiresAt: '2026-01-01T00:00:00Z' })
    expect(fetcher).toHaveBeenCalledWith('/api/content/media-assets/55/download-url', expect.anything())
  })

  it('also unwraps a Result envelope if the endpoint is standardized later', async () => {
    const fetcher = vi.fn(async () => ({ code: 200, data: { url: 'https://cdn.test/2', expiresAt: 'x' } }))
    const grant = await fetchDownloadUrl('7', { fetcher: fetcher as never })
    expect(grant).toEqual({ url: 'https://cdn.test/2', expiresAt: 'x' })
  })

  it('surfaces a rejected request as an ApiError so 401/429 reach the global toast', async () => {
    const fetcher = vi.fn(async () => {
      throw Object.assign(new Error('too many'), { data: { code: 429, message: '下载过于频繁' } })
    })
    await expect(fetchDownloadUrl('9', { fetcher: fetcher as never })).rejects.toBeInstanceOf(ApiError)
  })
})
