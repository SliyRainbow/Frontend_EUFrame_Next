import { safeMediaTextUrl } from '../../../utils/mediaFile'
import { readBoundedResponse, ResponseBodyTooLargeError } from '../../../utils/responseBody'
import { resolveMediaReadRequest } from './read'

/** Preview budgets are independent of upload limits; larger valid files remain downloadable. */
export const MAX_LYRIC_PREVIEW_BYTES = 256 * 1024
export const MAX_SUBTITLE_PREVIEW_BYTES = 10 * 1024 * 1024

export class MediaFileLoadError extends Error {
  constructor(readonly reason: 'too-large' | 'unavailable' | 'timeout', readonly maxBytes: number) {
    super(`media-file-${reason}`)
    this.name = 'MediaFileLoadError'
  }
}

export interface MediaFileOptions {
  fetcher?: typeof fetch
  signal?: AbortSignal
  timeout?: number
  locationHref?: string
}

async function fetchContent(url: string, maxBytes: number, options: MediaFileOptions): Promise<Uint8Array> {
  const controller = new AbortController()
  const abort = () => controller.abort(options.signal?.reason)
  options.signal?.addEventListener('abort', abort, { once: true })
  if (options.signal?.aborted) abort()
  const timeout = setTimeout(() => controller.abort(new MediaFileLoadError('timeout', maxBytes)), options.timeout ?? 8000)
  try {
    if (controller.signal.aborted) throw controller.signal.reason
    const access = await resolveMediaReadRequest(url, { signal: controller.signal, locationHref: options.locationHref })
    if (controller.signal.aborted) throw controller.signal.reason
    const response = await (options.fetcher ?? fetch)(access.url, {
      method: access.method, headers: access.headers, credentials: access.credentials,
      signal: controller.signal, cache: 'no-store'
    })
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined)
      throw new MediaFileLoadError('unavailable', maxBytes)
    }
    return await readBoundedResponse(response, maxBytes, controller.signal)
  } catch (error) {
    if (controller.signal.aborted) throw controller.signal.reason
    if (error instanceof ResponseBodyTooLargeError) throw new MediaFileLoadError('too-large', maxBytes)
    throw error
  } finally {
    clearTimeout(timeout)
    options.signal?.removeEventListener('abort', abort)
  }
}

/** Every load revalidates access. Private media text is never retained in a module-level cache. */
export async function fetchMusicLyrics(url: string, options: MediaFileOptions = {}): Promise<string> {
  const safe = safeMediaTextUrl(url, options.locationHref)
  if (!safe) throw new MediaFileLoadError('unavailable', MAX_LYRIC_PREVIEW_BYTES)
  const bytes = await fetchContent(safe, MAX_LYRIC_PREVIEW_BYTES, options)
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '')
}

/** The caller owns the returned URL and must revoke it when its view or identity changes. */
export async function loadSubtitleBlobUrl(url: string, options: MediaFileOptions = {}): Promise<string> {
  const safe = safeMediaTextUrl(url, options.locationHref)
  if (!safe) throw new MediaFileLoadError('unavailable', MAX_SUBTITLE_PREVIEW_BYTES)
  const bytes = await fetchContent(safe, MAX_SUBTITLE_PREVIEW_BYTES, options)
  return URL.createObjectURL(new Blob([bytes.buffer as ArrayBuffer], { type: 'text/plain;charset=utf-8' }))
}
