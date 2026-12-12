export class ResponseBodyTooLargeError extends Error {
  constructor(readonly maxBytes: number) {
    super('Response body exceeds the byte limit')
    this.name = 'ResponseBodyTooLargeError'
  }
}

/** Reads a response incrementally and cancels its body as soon as the byte budget is exceeded. */
export async function readBoundedResponse(response: Response, maxBytes: number, signal?: AbortSignal): Promise<Uint8Array> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) throw new RangeError('Invalid response byte limit')
  if (signal?.aborted) {
    await response.body?.cancel().catch(() => undefined)
    throw signal.reason ?? new DOMException('Request aborted', 'AbortError')
  }
  const declared = Number(response.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > maxBytes) {
    await response.body?.cancel().catch(() => undefined)
    throw new ResponseBodyTooLargeError(maxBytes)
  }
  if (!response.body) return new Uint8Array()
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  const abort = () => { void reader.cancel(signal?.reason).catch(() => undefined) }
  signal?.addEventListener('abort', abort, { once: true })
  try {
    while (true) {
      if (signal?.aborted) throw signal.reason ?? new DOMException('Request aborted', 'AbortError')
      const result = await reader.read()
      if (signal?.aborted) throw signal.reason ?? new DOMException('Request aborted', 'AbortError')
      if (result.done) break
      if (result.value.byteLength > maxBytes - total) throw new ResponseBodyTooLargeError(maxBytes)
      chunks.push(result.value)
      total += result.value.byteLength
    }
    const content = new Uint8Array(total)
    let offset = 0
    for (const chunk of chunks) { content.set(chunk, offset); offset += chunk.byteLength }
    return content
  } catch (error) {
    await reader.cancel(error).catch(() => undefined)
    throw error
  } finally {
    signal?.removeEventListener('abort', abort)
    reader.releaseLock()
  }
}
