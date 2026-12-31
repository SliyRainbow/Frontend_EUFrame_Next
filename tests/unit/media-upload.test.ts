import { describe, expect, it, vi } from 'vitest'
import { resetNuxtImportMocks, useI18n } from '#imports'
import { ApiError, type FetchOptions } from '../../app/services/http'
import { resolveErrorMessage } from '../../app/utils/errorMessage'
import {
  abortMediaUploadSession,
  authorizeMediaUploadPart,
  completeMediaUploadSession,
  createMediaUploadSession,
  getMediaUploadSession,
  listMediaUploadParts,
  uploadProxyMediaPart
} from '../../app/features/media/api/upload'
import type {
  CompletionResult,
  MediaUploadRecoveryRecord,
  PartAuthorization,
  UploadSession
} from '../../app/features/media/model/upload'
import {
  calculateMediaPartRange,
  findPendingMediaUploads,
  UploadTask,
  type MediaUploadApi,
  type MediaUploadXhr,
  type MediaUploadXhrFactory
} from '../../app/runtime/mediaUpload.client'

function session(overrides: Partial<UploadSession> = {}): UploadSession {
  return {
    sessionId: 'session-1',
    strategy: 'DIRECT_MULTIPART',
    uploadMethod: 'PUT',
    partSize: 4,
    totalParts: 3,
    maxConcurrency: 2,
    expiresAt: '2099-01-01T00:00:00Z',
    expectedSize: 10,
    status: 'CREATED',
    replayed: false,
    ...overrides
  }
}

function authorization(partNumber: number, contentLength: number): PartAuthorization {
  return {
    partNumber,
    url: `https://upload.example.test/signed/${partNumber}?secret=do-not-store`,
    method: 'PUT',
    headers: { 'x-provider-token': `token-${partNumber}` },
    contentLength,
    expiresAt: '2099-01-01T00:00:00Z'
  }
}

function completion(overrides: Partial<CompletionResult> = {}): CompletionResult {
  return {
    sessionId: 'session-1',
    status: 'COMPLETED',
    assetId: 'asset-1',
    sha256: 'hash',
    mimeType: 'video/mp4',
    byteSize: 10,
    ...overrides
  }
}

function file(size = 10): File {
  return new File([new Uint8Array(size)], 'clip.mp4', {
    type: 'video/mp4',
    lastModified: 1_725_000_000_000
  })
}

interface XhrRequest {
  xhr: MockXhr
  method: string
  url: string
  headers: Record<string, string>
  body?: Blob
}

type XhrHandler = (request: XhrRequest) => void

class MockXhr implements MediaUploadXhr {
  status = 0
  responseText = ''
  withCredentials = false
  upload = { onprogress: null as ((event: ProgressEvent) => void) | null }
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  onabort: (() => void) | null = null
  method = ''
  url = ''
  headers: Record<string, string> = {}
  body?: Blob
  aborted = false

  constructor(private readonly handler: XhrHandler) {}

  open(method: string, url: string): void {
    this.method = method
    this.url = url
  }

  setRequestHeader(name: string, value: string): void {
    this.headers[name] = value
  }

  getResponseHeader(name: string): string | null {
    return name.toLowerCase() === 'etag' ? '"provider-etag"' : null
  }

  send(body?: Document | XMLHttpRequestBodyInit | null): void {
    this.body = body instanceof Blob ? body : undefined
    this.handler({ xhr: this, method: this.method, url: this.url, headers: this.headers, body: this.body })
  }

  abort(): void {
    if (this.aborted) return
    this.aborted = true
    this.onabort?.()
  }

  progress(loaded: number): void {
    this.upload.onprogress?.({ loaded, lengthComputable: true, total: this.body?.size ?? 0 } as ProgressEvent)
  }

  succeed(responseText = ''): void {
    if (this.aborted) return
    this.status = 200
    this.responseText = responseText
    this.onload?.()
  }

  fail(status = 500): void {
    if (this.aborted) return
    this.status = status
    this.onload?.()
  }
}

function xhrHarness(handler: XhrHandler) {
  const requests: XhrRequest[] = []
  const factory: MediaUploadXhrFactory = () => new MockXhr((request) => {
    requests.push(request)
    handler(request)
  })
  return { requests, factory }
}

function mockApi(overrides: Partial<MediaUploadApi> = {}): MediaUploadApi {
  const uploadSession = session()
  return {
    create: vi.fn(async () => uploadSession),
    get: vi.fn(async () => uploadSession),
    listParts: vi.fn(async () => []),
    authorizePart: vi.fn(async (_id, number) => authorization(number, number === 3 ? 2 : 4)),
    complete: vi.fn(async () => completion()),
    abort: vi.fn(async () => session({ status: 'ABORTED' })),
    ...overrides
  }
}

async function settle(): Promise<void> {
  for (let index = 0; index < 12; index += 1) await Promise.resolve()
}

async function waitFor(predicate: () => boolean): Promise<void> {
  for (let index = 0; index < 50; index += 1) {
    if (predicate()) return
    await Promise.resolve()
  }
  throw new Error('Condition did not settle')
}

describe('media upload API', () => {
  it('uses shared request options and keeps proxy blobs raw', async () => {
    const fetcher = vi.fn(async () => ({ data: session() }))
    await createMediaUploadSession({
      mediaKind: 'VIDEO',
      originalFilename: 'clip.mp4',
      mimeType: 'video/mp4',
      byteSize: 10
    }, 'idem-1', { apiBase: '/backend', fetcher: fetcher as never })

    expect(fetcher).toHaveBeenCalledWith('/api/v1/media/uploads', expect.objectContaining({
      baseURL: '/backend',
      credentials: 'include',
      method: 'POST',
      headers: expect.objectContaining({
        'Idempotency-Key': 'idem-1',
        'X-EUFrame-CSRF': '1'
      })
    }))

    const blob = new Blob(['part'])
    const proxyFetcher = vi.fn(async () => ({ data: { partNumber: 2, byteSize: blob.size } }))
    await uploadProxyMediaPart('a/b', 2, blob, { fetcher: proxyFetcher as never })
    const proxyCall = proxyFetcher.mock.calls[0] as unknown as [string, FetchOptions]
    const proxyOptions = proxyCall[1]
    expect(proxyOptions.body).toBe(blob)
    expect(proxyOptions.headers).toMatchObject({
      'Content-Type': 'application/octet-stream',
      'X-EUFrame-CSRF': '1'
    })
    expect(proxyOptions.headers).not.toHaveProperty('Content-Length')

    const authFetcher = vi.fn(async () => ({ data: authorization(1, 4) }))
    await authorizeMediaUploadPart('a/b', 1, { fetcher: authFetcher as never })
    const authCall = authFetcher.mock.calls[0] as unknown as [string]
    expect(authCall[0]).toContain('a%2Fb')
  })

  it('emits api.content.* fallback keys that resolve to en-US with zero CJK and preserves problem.detail', async () => {
    resetNuxtImportMocks()
    const { setLocale, t } = useI18n()
    setLocale('en-US')
    const CJK = /[\u4E00-\u9FFF]/

    const failingFetcher = vi.fn(async () => {
      throw Object.assign(new Error('Network error'), { statusCode: 500 })
    })

    const cases: Array<[string, () => Promise<unknown>]> = [
      ['api.content.getMediaUploadSession', () => getMediaUploadSession('sess-1', { fetcher: failingFetcher as never })],
      ['api.content.listMediaUploadParts', () => listMediaUploadParts('sess-1', { fetcher: failingFetcher as never })],
      ['api.content.completeMediaUploadSession', () => completeMediaUploadSession('sess-1', { fetcher: failingFetcher as never })],
      ['api.content.abortMediaUploadSession', () => abortMediaUploadSession('sess-1', { fetcher: failingFetcher as never })]
    ]

    for (const [expectedCode, run] of cases) {
      let caught: unknown
      try {
        await run()
      } catch (error) {
        caught = error
      }
      expect(caught).toBeInstanceOf(ApiError)
      expect((caught as ApiError).code).toBe(expectedCode)
      const resolved = resolveErrorMessage(caught, t, 'common.loadFailed')
      expect(resolved).not.toBe(expectedCode)
      expect(resolved).not.toMatch(CJK)
    }

    const problemFetcher = vi.fn(async () => {
      throw {
        statusCode: 409,
        data: { type: 'about:blank', title: 'Conflict', status: 409, detail: 'Upload session already finalized', code: 'UPLOAD_FINALIZED' }
      }
    })
    let problemErr: unknown
    try {
      await completeMediaUploadSession('sess-1', { fetcher: problemFetcher as never })
    } catch (error) {
      problemErr = error
    }
    expect(resolveErrorMessage(problemErr, t, 'common.loadFailed')).toBe('Upload session already finalized')
    resetNuxtImportMocks()
  })
})

describe('UploadTask', () => {
  it('starts a new upload after the in-memory session expires between retries', async () => {
    const first = session({ sessionId: 'old', status: 'UPLOADING' })
    const renewed = session({ sessionId: 'fresh', status: 'UPLOADING' })
    let firstRead = true
    const api = mockApi({
      create: vi.fn().mockResolvedValueOnce(first).mockResolvedValue(renewed),
      get: vi.fn(async () => session({ ...first, status: 'EXPIRED' })),
      listParts: vi.fn(async (id: string) => {
        if (id === 'fresh') return []
        if (firstRead) { firstRead = false; throw new ApiError(503, 'temporarily unavailable') }
        throw new ApiError(410, 'upload expired')
      })
    })
    const harness = xhrHarness(({ xhr }) => queueMicrotask(() => xhr.succeed()))
    const task = new UploadTask(file(), { mediaKind: 'VIDEO', api, xhrFactory: harness.factory, storage: null })
    await expect(task.start()).rejects.toThrow('temporarily unavailable')
    await expect(task.start()).resolves.toBeUndefined()
    expect(task.status).toBe('completed')
  })

  it('calculates exact first, middle, and final part boundaries', () => {
    expect(calculateMediaPartRange(10, 4, 1)).toEqual({ start: 0, end: 4, size: 4 })
    expect(calculateMediaPartRange(10, 4, 2)).toEqual({ start: 4, end: 8, size: 4 })
    expect(calculateMediaPartRange(10, 4, 3)).toEqual({ start: 8, end: 10, size: 2 })
    expect(() => calculateMediaPartRange(10, 4, 4)).toThrow(RangeError)
  })

  it('respects backend concurrency and totals completed plus in-flight progress', async () => {
    let active = 0
    let maximum = 0
    const harness = xhrHarness(({ xhr }) => {
      active += 1
      maximum = Math.max(maximum, active)
      xhr.progress(xhr.body?.size === 2 ? 1 : 2)
    })
    const api = mockApi()
    const task = new UploadTask(file(), {
      mediaKind: 'VIDEO', api, xhrFactory: harness.factory, storage: null
    })
    const running = task.start()
    await waitFor(() => harness.requests.length === 2)

    expect(harness.requests).toHaveLength(2)
    expect(maximum).toBe(2)
    expect(task.progress).toBeCloseTo(0.4)

    active -= 1
    harness.requests[0]!.xhr.succeed()
    await settle()
    expect(harness.requests).toHaveLength(3)
    expect(maximum).toBe(2)

    active -= 1
    harness.requests[1]!.xhr.succeed()
    active -= 1
    harness.requests[2]!.xhr.succeed()
    await running

    expect(task.status).toBe('completed')
    expect(task.progress).toBe(1)
    expect(task.speed).toBeGreaterThanOrEqual(0)
    expect(api.complete).toHaveBeenCalledTimes(1)
  })

  it('computes upload speed from a three-second sliding window', async () => {
    let time = 0
    const harness = xhrHarness(({ xhr }) => {
      time = 1_000
      xhr.progress(1)
      time = 2_000
      xhr.progress(3)
    })
    const task = new UploadTask(file(4), {
      mediaKind: 'VIDEO',
      api: mockApi({
        create: vi.fn(async () => session({ partSize: 4, totalParts: 1, expectedSize: 4, maxConcurrency: 1 })),
        authorizePart: vi.fn(async () => authorization(1, 4)),
        complete: vi.fn(async () => completion({ byteSize: 4 }))
      }),
      xhrFactory: harness.factory,
      storage: null,
      now: () => time
    })

    const original = task.start()
    await waitFor(() => harness.requests.length === 1)
    expect(task.speed).toBe(2)
    harness.requests[0]!.xhr.succeed()
    await original
    expect(task.speed).toBe(0)
  })

  it('aborts in-flight requests on pause and requeues them on resume', async () => {
    const harness = xhrHarness(() => undefined)
    const task = new UploadTask(file(4), {
      mediaKind: 'VIDEO',
      api: mockApi({
        create: vi.fn(async () => session({ partSize: 4, totalParts: 1, expectedSize: 4, maxConcurrency: 1 })),
        get: vi.fn(async () => session({ partSize: 4, totalParts: 1, expectedSize: 4, maxConcurrency: 1 })),
        authorizePart: vi.fn(async () => authorization(1, 4)),
        complete: vi.fn(async () => completion({ byteSize: 4 }))
      }),
      xhrFactory: harness.factory,
      storage: null
    })
    const running = task.start()
    await waitFor(() => harness.requests.length === 1)
    task.pause()
    await settle()

    expect(task.status).toBe('paused')
    expect(harness.requests[0]?.xhr.aborted).toBe(true)
    expect(harness.requests).toHaveLength(1)

    task.resume()
    await settle()
    expect(harness.requests).toHaveLength(2)
    harness.requests[1]!.xhr.succeed()
    await running
    expect(task.status).toBe('completed')
  })

  it('retries each part at most three times with exponential backoff', async () => {
    const waits: number[] = []
    const harness = xhrHarness(({ xhr }) => queueMicrotask(() => xhr.fail(503)))
    const task = new UploadTask(file(4), {
      mediaKind: 'VIDEO',
      api: mockApi({
        create: vi.fn(async () => session({ partSize: 4, totalParts: 1, expectedSize: 4, maxConcurrency: 1 })),
        authorizePart: vi.fn(async () => authorization(1, 4))
      }),
      xhrFactory: harness.factory,
      storage: null,
      random: () => 0,
      sleep: async (milliseconds) => { waits.push(milliseconds) }
    })

    await expect(task.start()).rejects.toThrow('Part 1 failed to upload')
    expect(harness.requests).toHaveLength(3)
    expect(waits).toEqual([500, 1000])
    expect(task.status).toBe('failed')
  })

  it('recovers a session, skips provider parts, and keeps signed URLs out of storage', async () => {
    const uploadSession = session()
    const record: MediaUploadRecoveryRecord = {
      sessionId: uploadSession.sessionId,
      fingerprint: { name: 'clip.mp4', size: 10, lastModified: 1_725_000_000_000 },
      strategy: uploadSession.strategy,
      layout: {
        uploadMethod: uploadSession.uploadMethod,
        partSize: uploadSession.partSize,
        totalParts: uploadSession.totalParts,
        maxConcurrency: uploadSession.maxConcurrency,
        expectedSize: uploadSession.expectedSize
      },
      expiresAt: uploadSession.expiresAt
    }
    const storage = window.localStorage
    storage.clear()
    storage.setItem('euframe:media-upload:v1:session-1', JSON.stringify(record))
    const api = mockApi({
      get: vi.fn(async () => uploadSession),
      listParts: vi.fn(async () => [{ partNumber: 1, byteSize: 4, etag: 'already-there' }])
    })
    const harness = xhrHarness(({ xhr }) => queueMicrotask(() => xhr.succeed()))
    const task = UploadTask.recover(file(), record, {
      mediaKind: 'VIDEO', api, xhrFactory: harness.factory, storage
    })

    await task.start()

    expect(api.create).not.toHaveBeenCalled()
    expect(api.authorizePart).toHaveBeenCalledTimes(2)
    expect(api.authorizePart).not.toHaveBeenCalledWith(expect.anything(), 1, expect.anything())
    expect(task.status).toBe('completed')
    expect(storage.length).toBe(0)

    const pendingTask = new UploadTask(file(), {
      mediaKind: 'VIDEO', api: mockApi(),
      xhrFactory: xhrHarness(() => undefined).factory,
      storage
    })
    void pendingTask.start()
    await settle()
    const stored = storage.getItem(storage.key(0)!) ?? ''
    expect(stored).toContain('session-1')
    expect(stored).not.toContain('upload.example.test')
    expect(stored).not.toContain('do-not-store')
    await pendingTask.cancel()
  })

  it('uses credential-free direct requests and credentialed same-origin proxy requests', async () => {
    const directHarness = xhrHarness(({ xhr }) => queueMicrotask(() => xhr.succeed()))
    const directApi = mockApi({
      create: vi.fn(async () => session({ partSize: 4, totalParts: 1, expectedSize: 4, maxConcurrency: 1 })),
      authorizePart: vi.fn(async () => ({
        ...authorization(1, 4),
        headers: {
          'Authorization': 'must-not-forward',
          'Cookie': 'must-not-forward',
          'Content-Length': '4',
          'x-provider-token': 'allowed'
        }
      })),
      complete: vi.fn(async () => completion({ byteSize: 4 }))
    })
    await new UploadTask(file(4), {
      mediaKind: 'VIDEO', api: directApi, xhrFactory: directHarness.factory, storage: null
    }).start()

    expect(directHarness.requests[0]?.xhr.withCredentials).toBe(false)
    expect(directHarness.requests[0]?.headers).toEqual({ 'x-provider-token': 'allowed' })

    const proxyHarness = xhrHarness(({ xhr }) => queueMicrotask(() => xhr.succeed(JSON.stringify({ data: { partNumber: 1, byteSize: 4, etag: 'proxy-etag' } }))))
    const proxyApi = mockApi({
      create: vi.fn(async () => session({
        strategy: 'PROXY_MULTIPART', partSize: 4, totalParts: 1, expectedSize: 4, maxConcurrency: 1
      })),
      complete: vi.fn(async () => completion({ byteSize: 4 }))
    })
    await new UploadTask(file(4), {
      mediaKind: 'VIDEO', api: proxyApi, xhrFactory: proxyHarness.factory, storage: null
    }).start()

    expect(proxyHarness.requests[0]).toMatchObject({
      method: 'PUT',
      url: '/api/v1/media/uploads/session-1/parts/1'
    })
    expect(proxyHarness.requests[0]?.xhr.withCredentials).toBe(true)
    expect(proxyHarness.requests[0]?.headers).toMatchObject({
      'Content-Type': 'application/octet-stream',
      'X-EUFrame-CSRF': '1'
    })
  })

  it('polls after complete and aborts both active and initializing sessions', async () => {
    const processingApi = mockApi({
      create: vi.fn(async () => session({ partSize: 4, totalParts: 1, expectedSize: 4, maxConcurrency: 1 })),
      authorizePart: vi.fn(async () => authorization(1, 4)),
      complete: vi.fn(async () => completion({ status: 'UPLOADED', assetId: undefined, byteSize: 4 })),
      get: vi.fn()
        .mockResolvedValueOnce(session({ partSize: 4, totalParts: 1, expectedSize: 4, maxConcurrency: 1, status: 'UPLOADED' }))
        .mockResolvedValueOnce(session({ partSize: 4, totalParts: 1, expectedSize: 4, maxConcurrency: 1, status: 'COMPLETED', assetId: 'asset-final' }))
    })
    const processingHarness = xhrHarness(({ xhr }) => queueMicrotask(() => xhr.succeed()))
    const processingTask = new UploadTask(file(4), {
      mediaKind: 'VIDEO', api: processingApi, xhrFactory: processingHarness.factory,
      storage: null, sleep: async () => undefined, now: (() => { let time = 0; return () => ++time })()
    })
    await processingTask.start()
    expect(processingApi.get).toHaveBeenCalledTimes(2)
    expect(processingTask.completion?.assetId).toBe('asset-final')

    const activeHarness = xhrHarness(() => undefined)
    const activeApi = mockApi({
      create: vi.fn(async () => session({ partSize: 4, totalParts: 1, expectedSize: 4, maxConcurrency: 1 })),
      authorizePart: vi.fn(async () => authorization(1, 4))
    })
    const activeTask = new UploadTask(file(4), {
      mediaKind: 'VIDEO', api: activeApi, xhrFactory: activeHarness.factory, storage: null
    })
    void activeTask.start()
    await waitFor(() => activeHarness.requests.length === 1)
    await activeTask.cancel()
    expect(activeHarness.requests[0]?.xhr.aborted).toBe(true)
    expect(activeApi.abort).toHaveBeenCalledWith('session-1', expect.anything())
    expect(activeTask.status).toBe('canceled')

    let resolveCreate!: (value: UploadSession) => void
    const createPromise = new Promise<UploadSession>((resolve) => { resolveCreate = resolve })
    const initializingApi = mockApi({ create: vi.fn(() => createPromise) })
    const initializingTask = new UploadTask(file(), {
      mediaKind: 'VIDEO', api: initializingApi, xhrFactory: activeHarness.factory, storage: null
    })
    void initializingTask.start()
    await settle()
    const canceling = initializingTask.cancel()
    resolveCreate(session())
    await canceling
    expect(initializingApi.abort).toHaveBeenCalledTimes(1)
    expect(initializingTask.status).toBe('canceled')
  })

  it('creates a fresh session when a recovery record points to 404/410', async () => {
    const record: MediaUploadRecoveryRecord = {
      sessionId: 'gone',
      fingerprint: { name: 'clip.mp4', size: 4, lastModified: 1_725_000_000_000 },
      strategy: 'DIRECT_MULTIPART',
      layout: { uploadMethod: 'PUT', partSize: 4, totalParts: 1, maxConcurrency: 1, expectedSize: 4 },
      expiresAt: '2099-01-01T00:00:00Z'
    }
    const api = mockApi({
      get: vi.fn(async () => { throw new ApiError(410, 'gone') }),
      create: vi.fn(async () => session({ partSize: 4, totalParts: 1, expectedSize: 4, maxConcurrency: 1 })),
      authorizePart: vi.fn(async () => authorization(1, 4)),
      complete: vi.fn(async () => completion({ byteSize: 4 }))
    })
    const harness = xhrHarness(({ xhr }) => queueMicrotask(() => xhr.succeed()))
    const task = UploadTask.recover(file(4), record, {
      mediaKind: 'VIDEO', api, xhrFactory: harness.factory, storage: null
    })
    await task.start()
    expect(api.create).toHaveBeenCalledTimes(1)
    expect(task.status).toBe('completed')
  })
})

describe('media upload recovery storage', () => {
  it('removes malformed and expired records while returning valid records', () => {
    localStorage.clear()
    localStorage.setItem('euframe:media-upload:v1:bad', 'not-json')
    localStorage.setItem('euframe:media-upload:v1:expired', JSON.stringify({
      sessionId: 'expired',
      strategy: 'DIRECT_MULTIPART',
      fingerprint: { name: 'old', size: 1, lastModified: 1 },
      layout: { uploadMethod: 'PUT', partSize: 1, totalParts: 1, maxConcurrency: 1, expectedSize: 1 },
      expiresAt: '2020-01-01T00:00:00Z'
    }))
    localStorage.setItem('euframe:media-upload:v1:valid', JSON.stringify({
      sessionId: 'valid',
      strategy: 'PROXY_MULTIPART',
      fingerprint: { name: 'new', size: 2, lastModified: 2 },
      layout: { uploadMethod: 'PUT', partSize: 2, totalParts: 1, maxConcurrency: 1, expectedSize: 2 },
      expiresAt: '2099-01-01T00:00:00Z'
    }))

    expect(findPendingMediaUploads(localStorage, Date.parse('2026-01-01T00:00:00Z')))
      .toEqual([expect.objectContaining({ sessionId: 'valid' })])
    expect(localStorage.length).toBe(1)
  })
})
