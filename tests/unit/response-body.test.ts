import { readBoundedResponse, ResponseBodyTooLargeError } from '../../app/utils/response-body'
import { fetchMusicLyrics, loadSubtitleBlobUrl, MAX_LYRIC_PREVIEW_BYTES } from '../../app/features/content/api/media-files'

describe('bounded media response reading', () => {
  it.each([{}, { 'content-length': '1' }, { 'content-length': '1', 'content-encoding': 'gzip' }])(
    'cancels while streaming even when headers understate the decoded size: %j', async (headers) => {
      let pulls = 0
      const cancel = vi.fn()
      const stream = new ReadableStream<Uint8Array>({
        pull(controller) { pulls += 1; controller.enqueue(new Uint8Array(1024)) }, cancel
      }, { highWaterMark: 0 })
      const response = new Response(stream, { headers })
      await expect(readBoundedResponse(response, 2048)).rejects.toBeInstanceOf(ResponseBodyTooLargeError)
      expect(pulls).toBe(3)
      expect(cancel).toHaveBeenCalledOnce()
    }
  )

  it('accepts the exact limit and preserves bytes split across UTF-8 characters', async () => {
    const bytes = new TextEncoder().encode('你好')
    const response = new Response(new ReadableStream({ start(controller) {
      controller.enqueue(bytes.slice(0, 2)); controller.enqueue(bytes.slice(2)); controller.close()
    } }))
    expect(new TextDecoder().decode(await readBoundedResponse(response, bytes.length))).toBe('你好')
  })

  it('cancels a declared oversized body before pulling any bytes', async () => {
    const pull = vi.fn()
    const cancel = vi.fn()
    const response = new Response(new ReadableStream({ pull, cancel }, { highWaterMark: 0 }), { headers: { 'content-length': '999' } })
    await expect(readBoundedResponse(response, 10)).rejects.toBeInstanceOf(ResponseBodyTooLargeError)
    expect(pull).not.toHaveBeenCalled()
    expect(cancel).toHaveBeenCalledOnce()
  })

  it('aborts a stalled body and does not return a partial success', async () => {
    const controller = new AbortController()
    const cancel = vi.fn()
    const response = new Response(new ReadableStream({ cancel }))
    const result = readBoundedResponse(response, 10, controller.signal)
    controller.abort()
    await expect(result).rejects.toMatchObject({ name: 'AbortError' })
    expect(cancel).toHaveBeenCalledOnce()
  })

  it('applies the lyric preview budget and timeout to the response stream', async () => {
    const tooLarge = vi.fn(async () => new Response(new Uint8Array(MAX_LYRIC_PREVIEW_BYTES + 1)))
    await expect(fetchMusicLyrics('https://example.com/a.lrc', { fetcher: tooLarge })).rejects.toMatchObject({ reason: 'too-large' })
    vi.useFakeTimers()
    const cancel = vi.fn()
    const stalled = vi.fn(async () => new Response(new ReadableStream({ cancel })))
    const result = expect(loadSubtitleBlobUrl('/a.vtt', { fetcher: stalled, timeout: 10 })).rejects.toMatchObject({ reason: 'timeout' })
    await vi.advanceTimersByTimeAsync(10)
    await result
    expect(cancel).toHaveBeenCalledOnce()
  })
})
