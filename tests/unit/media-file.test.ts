import { describe, expect, it, vi } from 'vitest'
import { mediaRequestCredentials } from '../../app/utils/media-file'
import { MAX_SUBTITLE_PREVIEW_BYTES as MAX_SUBTITLE_BYTES, loadSubtitleBlobUrl } from '../../app/features/content/api/media-files'

describe('media files read by script', () => {
  it('sends cookies to the site, where media is authorised and may continue to the gateway, and to no one else', () => {
    const page = 'https://eqmemory.cn/video/1'
    expect(mediaRequestCredentials('/api/content/media-assets/7/content', page)).toBe('include')
    expect(mediaRequestCredentials('https://eqmemory.cn/api/content/media-assets/7/content', page)).toBe('include')
    expect(mediaRequestCredentials('https://cdn.example.org/a.srt', page)).toBe('omit')
    expect(mediaRequestCredentials('https://file.eqmemory.cn/v2/o/x', page)).toBe('omit')
    expect(mediaRequestCredentials('http://[bad', page)).toBe('omit')
  })

  it('hands the player a page-local copy of the subtitle, fetched with the site cookies', async () => {
    const fetcher = vi.fn(async () => new Response('WEBVTT\n\n00:00.000 --> 00:01.000\n你好'))

    const url = await loadSubtitleBlobUrl('/api/content/media-assets/7/content', { fetcher: fetcher as typeof fetch })

    expect(url).toMatch(/^blob:/)
    expect(fetcher).toHaveBeenCalledWith('/api/content/media-assets/7/content', expect.objectContaining({ credentials: 'include', cache: 'no-store' }))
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
