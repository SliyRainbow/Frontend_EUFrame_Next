import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { prepareFmp4Stream } from '../../app/features/media/player/fmp4Session'

describe('prepareFmp4Stream range & timeout guards', () => {
  const originalMediaSource = globalThis.MediaSource

  beforeEach(() => {
    ;(globalThis as { MediaSource?: unknown }).MediaSource = {
      isTypeSupported: () => true
    }
  })

  afterEach(() => {
    if (originalMediaSource === undefined) {
      delete (globalThis as { MediaSource?: unknown }).MediaSource
    } else {
      globalThis.MediaSource = originalMediaSource
    }
    vi.restoreAllMocks()
  })

  it('cancels a 200 OK multi-GB stream immediately without reading its body into memory', async () => {
    let cancelled = false
    let pulledChunks = 0
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      const stream = new ReadableStream<Uint8Array>({
        pull(controller) {
          pulledChunks++
          controller.enqueue(new Uint8Array(64 * 1024))
        },
        cancel() {
          cancelled = true
        }
      })
      return new Response(stream, {
        status: 200,
        headers: {
          'Content-Type': 'video/mp4',
          'Content-Length': '1287319695'
        }
      })
    })

    const outer = new AbortController()
    const result = await prepareFmp4Stream({
      url: 'https://file.eqmemory.cn/v2/o/video-953',
      credentials: 'include',
      signal: outer.signal
    })

    expect(result).toBeNull()
    expect(cancelled).toBe(true)
    // ReadableStream may pull at most its initial highWaterMark (1 chunk) before cancel(), never the 1.28 GB stream.
    expect(pulledChunks).toBeLessThanOrEqual(1)
  })

  it('rejects mismatched Content-Range spans and cancels streams that exceed the 32 KiB probe window', async () => {
    let mismatchCancelled = false
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementationOnce(async () => {
      const stream = new ReadableStream<Uint8Array>({
        cancel() {
          mismatchCancelled = true
        }
      })
      return new Response(stream, {
        status: 206,
        headers: {
          'Content-Range': 'bytes 0-1048575/1287319695',
          'Content-Length': '1048576'
        }
      })
    })

    const outer = new AbortController()
    expect(await prepareFmp4Stream({
      url: 'https://file.eqmemory.cn/v2/o/oversized-range',
      credentials: 'include',
      signal: outer.signal
    })).toBeNull()
    expect(mismatchCancelled).toBe(true)

    let overflowCancelled = false
    fetchSpy.mockImplementationOnce(async () => {
      const stream = new ReadableStream<Uint8Array>({
        pull(controller) {
          controller.enqueue(new Uint8Array(24 * 1024))
        },
        cancel() {
          overflowCancelled = true
        }
      })
      return new Response(stream, {
        status: 206,
        headers: {
          'Content-Range': 'bytes 0-32767/1287319695'
        }
      })
    })

    expect(await prepareFmp4Stream({
      url: 'https://file.eqmemory.cn/v2/o/lying-stream',
      credentials: 'include',
      signal: outer.signal
    })).toBeNull()
    expect(overflowCancelled).toBe(true)
  })

  it('aborts a stalled head probe after probeTimeoutMs without aborting the caller scope', async () => {
    let probeAborted = false
    vi.spyOn(globalThis, 'fetch').mockImplementation((_input, init) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          probeAborted = true
          reject(init.signal?.reason ?? new DOMException('Aborted', 'AbortError'))
        }, { once: true })
      })
    })

    const outer = new AbortController()
    const startedAt = Date.now()
    const result = await prepareFmp4Stream({
      url: 'https://file.eqmemory.cn/v2/o/stalled',
      credentials: 'include',
      signal: outer.signal,
      probeTimeoutMs: 40
    })

    expect(result).toBeNull()
    expect(probeAborted).toBe(true)
    expect(outer.signal.aborted).toBe(false)
    expect(Date.now() - startedAt).toBeLessThan(1000)
  })
})
