import { describe, expect, it, vi } from 'vitest'
import { mediaRequestCredentials } from '../../app/utils/media-file'
import { MAX_SUBTITLE_PREVIEW_BYTES as MAX_SUBTITLE_BYTES, loadSubtitleBlobUrl } from '../../app/features/content/api/media-files'

const grants = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('../../app/features/content/api/content-media-assets', () => ({ getMediaAssetAccess: grants.get }))

describe('media files read by script', () => {
  it('sends cookies to the site, where media is authorised and may continue to the gateway, and to no one else', () => {
    const page = 'https://eqmemory.cn/video/1'
    expect(mediaRequestCredentials('/api/v1/media/7/content', page)).toBe('include')
    expect(mediaRequestCredentials('https://eqmemory.cn/api/v1/media/7/content', page)).toBe('include')
    expect(mediaRequestCredentials('https://cdn.example.org/a.srt', page)).toBe('omit')
    expect(mediaRequestCredentials('https://file.eqmemory.cn/v2/o/x', page)).toBe('omit')
    expect(mediaRequestCredentials('http://[bad', page)).toBe('omit')
  })

  it('hands the player a page-local copy of the subtitle, fetched with the site cookies', async () => {
    const fetcher = vi.fn(async () => new Response('WEBVTT\n\n00:00.000 --> 00:01.000\n你好'))

    grants.get.mockResolvedValue({ url: '/api/v1/media/7/content', method: 'GET',
      headers: {}, credentials: 'include', expiresAt: '2099-01-01T00:00:00Z' })
    const url = await loadSubtitleBlobUrl('/api/v1/media/7/content', { fetcher: fetcher as typeof fetch })

    expect(url).toMatch(/^blob:/)
    expect(fetcher).toHaveBeenCalledWith('/api/v1/media/7/content', expect.objectContaining({ credentials: 'include', cache: 'no-store' }))
    URL.revokeObjectURL(url)
  })

  it.each(['omit', 'include'] as const)('obeys the grant credentials (%s) for a remote subtitle', async (credentials) => {
    grants.get.mockResolvedValue({ url: 'https://media.example/signed', method: 'GET', headers: {}, credentials })
    const fetcher = vi.fn(async () => new Response('WEBVTT'))
    const url = await loadSubtitleBlobUrl('/api/v1/media/7/content', { fetcher })
    expect(grants.get).toHaveBeenCalledWith('7', expect.objectContaining({ signal: expect.any(AbortSignal) }))
    expect(fetcher).toHaveBeenCalledWith('https://media.example/signed',
      expect.objectContaining({ credentials, headers: {}, method: 'GET' }))
    URL.revokeObjectURL(url)
  })

  it('refuses failed and oversized subtitle files', async () => {
    const forbidden = vi.fn(async () => new Response(null, { status: 403 }))
    await expect(loadSubtitleBlobUrl('/s.vtt', { fetcher: forbidden as typeof fetch })).rejects.toMatchObject({ reason: 'unavailable' })

    const declaredTooLarge = vi.fn(async () => new Response('x', { headers: { 'content-length': String(MAX_SUBTITLE_BYTES + 1) } }))
    await expect(loadSubtitleBlobUrl('/s.vtt', { fetcher: declaredTooLarge as typeof fetch })).rejects.toMatchObject({ reason: 'too-large' })

    const actuallyTooLarge = vi.fn(async () => new Response(new Uint8Array(MAX_SUBTITLE_BYTES + 1)))
    await expect(loadSubtitleBlobUrl('/s.vtt', { fetcher: actuallyTooLarge as typeof fetch })).rejects.toMatchObject({ reason: 'too-large' })
  })
})
