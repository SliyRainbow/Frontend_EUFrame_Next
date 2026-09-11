import { ApiError, type Fetcher } from '../services/http'
import {
  abortMediaUploadSession,
  authorizeMediaUploadPart,
  completeMediaUploadSession,
  createMediaUploadSession,
  getMediaUploadSession,
  listMediaUploadParts,
  type MediaUploadApiOptions
} from '../features/content/api/content-media-upload'
import {
  fingerprintMediaFile,
  mediaFileMatchesFingerprint,
  recoveryRecordFromSession,
  type CompletionResult,
  type CreateMediaUploadSessionInput,
  type MediaFileFingerprint,
  type MediaUploadRecoveryRecord,
  type MediaUploadTaskStatus,
  type PartAuthorization,
  type UploadedPart,
  type UploadSession
} from '../features/content/model/media-upload'

const STORAGE_PREFIX = 'euframe:media-upload:v1:'
const MAX_PART_ATTEMPTS = 3
const DEFAULT_CONCURRENCY_CAP = 6
const SPEED_WINDOW_MS = 3_000
const DEFAULT_POLL_INTERVAL_MS = 1_000
const DEFAULT_POLL_TIMEOUT_MS = 30_000

export interface MediaUploadApi {
  create(
    input: CreateMediaUploadSessionInput,
    idempotencyKey: string,
    options?: MediaUploadApiOptions
  ): Promise<UploadSession>
  get(sessionId: string, options?: MediaUploadApiOptions): Promise<UploadSession>
  listParts(sessionId: string, options?: MediaUploadApiOptions): Promise<UploadedPart[]>
  authorizePart(
    sessionId: string,
    partNumber: number,
    options?: MediaUploadApiOptions
  ): Promise<PartAuthorization>
  complete(sessionId: string, options?: MediaUploadApiOptions): Promise<CompletionResult>
  abort(sessionId: string, options?: MediaUploadApiOptions): Promise<UploadSession>
}

export interface MediaUploadXhr {
  status: number
  responseText: string
  withCredentials: boolean
  upload: {
    onprogress: ((event: ProgressEvent) => void) | null
  }
  onload: (() => void) | null
  onerror: (() => void) | null
  onabort: (() => void) | null
  open(method: string, url: string, async?: boolean): void
  setRequestHeader(name: string, value: string): void
  getResponseHeader(name: string): string | null
  send(body?: Document | XMLHttpRequestBodyInit | null): void
  abort(): void
}

export type MediaUploadXhrFactory = () => MediaUploadXhr

export interface UploadTaskCallbacks {
  onChange?: (task: UploadTask) => void
  onStorageChanged?: () => void
}

export interface UploadTaskOptions extends UploadTaskCallbacks {
  mediaKind: string
  apiBase?: string
  fetcher?: Fetcher
  api?: Partial<MediaUploadApi>
  xhrFactory?: MediaUploadXhrFactory
  storage?: Storage | null
  concurrencyCap?: number
  pollIntervalMs?: number
  pollTimeoutMs?: number
  now?: () => number
  random?: () => number
  sleep?: (milliseconds: number) => Promise<void>
  idempotencyKey?: string
  recovery?: MediaUploadRecoveryRecord
}

interface SpeedSample {
  time: number
  bytes: number
}

function defaultApi(): MediaUploadApi {
  return {
    create: createMediaUploadSession,
    get: getMediaUploadSession,
    listParts: listMediaUploadParts,
    authorizePart: authorizeMediaUploadPart,
    complete: completeMediaUploadSession,
    abort: abortMediaUploadSession
  }
}

function browserStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function browserXhrFactory(): MediaUploadXhr {
  return new XMLHttpRequest() as unknown as MediaUploadXhr
}

function defaultSleep(milliseconds: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, milliseconds))
}

function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `upload-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function abortError(): Error {
  return Object.assign(new Error('Upload aborted'), { name: 'AbortError' })
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError'
}

function isMissingSession(error: unknown): boolean {
  return error instanceof ApiError && (error.code === 404 || error.code === 410)
}

function safeError(message: string, cause?: unknown): Error {
  const error = new Error(message)
  if (cause !== undefined) error.cause = cause instanceof Error ? cause.name : undefined
  return error
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function parseRecoveryRecord(value: unknown): MediaUploadRecoveryRecord | null {
  if (!isRecord(value) || !isRecord(value.fingerprint) || !isRecord(value.layout)) return null
  const { fingerprint, layout } = value
  if (
    typeof value.sessionId !== 'string'
    || !['DIRECT_MULTIPART', 'PROXY_MULTIPART', 'MANAGED_MULTIPART'].includes(String(value.strategy))
    || typeof value.expiresAt !== 'string'
    || typeof fingerprint.name !== 'string'
    || typeof fingerprint.size !== 'number'
    || typeof fingerprint.lastModified !== 'number'
    || typeof layout.uploadMethod !== 'string'
    || typeof layout.partSize !== 'number'
    || typeof layout.totalParts !== 'number'
    || typeof layout.maxConcurrency !== 'number'
    || typeof layout.expectedSize !== 'number'
  ) return null

  return value as unknown as MediaUploadRecoveryRecord
}

function storageKey(sessionId: string): string {
  return `${STORAGE_PREFIX}${sessionId}`
}

export function savePendingMediaUpload(
  record: MediaUploadRecoveryRecord,
  storage: Storage | null = browserStorage()
): void {
  if (!storage) return
  try {
    storage.setItem(storageKey(record.sessionId), JSON.stringify(record))
  } catch {
    // Storage can be unavailable in private mode. Uploading still works without recovery.
  }
}

export function removePendingMediaUpload(
  sessionId: string,
  storage: Storage | null = browserStorage()
): void {
  if (!storage) return
  try {
    storage.removeItem(storageKey(sessionId))
  } catch {
    // Ignore unavailable browser storage.
  }
}

export function findPendingMediaUploads(
  storage: Storage | null = browserStorage(),
  now = Date.now()
): MediaUploadRecoveryRecord[] {
  if (!storage) return []
  const records: MediaUploadRecoveryRecord[] = []
  try {
    for (let index = storage.length - 1; index >= 0; index -= 1) {
      const key = storage.key(index)
      if (!key?.startsWith(STORAGE_PREFIX)) continue
      let record: MediaUploadRecoveryRecord | null = null
      try {
        const raw = storage.getItem(key)
        record = raw ? parseRecoveryRecord(JSON.parse(raw)) : null
      } catch {
        record = null
      }
      const expiry = record ? Date.parse(record.expiresAt) : Number.NaN
      if (!record || !Number.isFinite(expiry) || expiry <= now) {
        storage.removeItem(key)
        continue
      }
      records.push(record)
    }
  } catch {
    return []
  }
  return records.sort((left, right) => Date.parse(left.expiresAt) - Date.parse(right.expiresAt))
}

export function calculateMediaPartRange(
  fileSize: number,
  partSize: number,
  partNumber: number
): { start: number; end: number; size: number } {
  if (!Number.isSafeInteger(fileSize) || fileSize < 0) throw new RangeError('Invalid file size')
  if (!Number.isSafeInteger(partSize) || partSize <= 0) throw new RangeError('Invalid part size')
  if (!Number.isSafeInteger(partNumber) || partNumber <= 0) throw new RangeError('Invalid part number')
  const start = (partNumber - 1) * partSize
  if (start >= fileSize && !(fileSize === 0 && partNumber === 1)) {
    throw new RangeError('Part is outside the file')
  }
  const end = Math.min(start + partSize, fileSize)
  return { start, end, size: end - start }
}

function joinApiUrl(apiBase: string | undefined, path: string): string {
  if (!apiBase) return path
  return `${apiBase.replace(/\/$/, '')}${path}`
}

function proxyPartPath(sessionId: string, partNumber: number): string {
  return `/api/content/media-upload-sessions/${encodeURIComponent(sessionId)}/parts/${partNumber}`
}

function parseProxyPart(responseText: string): UploadedPart {
  let parsed: unknown
  try {
    parsed = JSON.parse(responseText)
  } catch {
    throw safeError('Upload server returned an invalid response')
  }
  if (!isRecord(parsed) || parsed.code !== 200 || !isRecord(parsed.data)) {
    throw safeError('Upload server rejected the part')
  }
  const part = parsed.data
  if (typeof part.partNumber !== 'number' || typeof part.byteSize !== 'number') {
    throw safeError('Upload server returned an invalid part')
  }
  return part as unknown as UploadedPart
}

export class UploadTask {
  readonly id: string
  readonly file: File
  readonly mediaKind: string
  readonly fingerprint: MediaFileFingerprint
  status: MediaUploadTaskStatus = 'idle'
  progress = 0
  speed = 0
  uploadedBytes = 0
  error: Error | null = null
  session: UploadSession | null = null
  completion: CompletionResult | null = null
  readonly parts = new Map<number, UploadedPart>()

  private readonly apiBase?: string
  private readonly fetcher?: Fetcher
  private readonly api: MediaUploadApi
  private readonly xhrFactory: MediaUploadXhrFactory
  private readonly storage: Storage | null
  private readonly concurrencyCap: number
  private readonly pollIntervalMs: number
  private readonly pollTimeoutMs: number
  private readonly now: () => number
  private readonly random: () => number
  private readonly sleep: (milliseconds: number) => Promise<void>
  private readonly callbacks: UploadTaskCallbacks
  private idempotencyKey: string
  private recovery: MediaUploadRecoveryRecord | null
  private readonly abortedSessionIds = new Set<string>()
  private runPromise: Promise<void> | null = null
  private initializationPromise: Promise<UploadSession> | null = null
  private initializationController: AbortController | null = null
  private abortSessionPromise: Promise<void> | null = null
  private canceled = false
  private paused = false
  private pauseWaiters = new Set<() => void>()
  private activeXhrs = new Set<MediaUploadXhr>()
  private partProgress = new Map<number, number>()
  private speedSamples: SpeedSample[] = []
  private workerFailure = false

  constructor(file: File, options: UploadTaskOptions) {
    this.file = file
    this.mediaKind = options.mediaKind
    this.fingerprint = fingerprintMediaFile(file)
    this.id = `${this.fingerprint.name}:${this.fingerprint.size}:${this.fingerprint.lastModified}`
    this.apiBase = options.apiBase
    this.fetcher = options.fetcher
    this.api = { ...defaultApi(), ...options.api }
    this.xhrFactory = options.xhrFactory ?? browserXhrFactory
    this.storage = options.storage === undefined ? browserStorage() : options.storage
    this.concurrencyCap = Math.max(1, Math.min(
      Math.floor(options.concurrencyCap ?? DEFAULT_CONCURRENCY_CAP),
      DEFAULT_CONCURRENCY_CAP
    ))
    this.pollIntervalMs = Math.max(0, options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS)
    this.pollTimeoutMs = Math.max(1, options.pollTimeoutMs ?? DEFAULT_POLL_TIMEOUT_MS)
    this.now = options.now ?? Date.now
    this.random = options.random ?? Math.random
    this.sleep = options.sleep ?? defaultSleep
    this.callbacks = options
    this.idempotencyKey = options.idempotencyKey ?? createIdempotencyKey()
    this.recovery = options.recovery ?? null
    if (this.recovery && !mediaFileMatchesFingerprint(file, this.recovery.fingerprint)) {
      throw new Error('Selected file does not match the pending upload')
    }
  }

  static recover(
    file: File,
    record: MediaUploadRecoveryRecord,
    options: Omit<UploadTaskOptions, 'recovery'>
  ): UploadTask {
    return new UploadTask(file, { ...options, recovery: record })
  }

  start(): Promise<void> {
    if (this.runPromise) return this.runPromise
    if (this.status === 'completed' || this.status === 'canceled') return Promise.resolve()
    this.canceled = false
    this.paused = false
    this.error = null
    const promise = this.run()
      .finally(() => {
        if (this.runPromise === promise) this.runPromise = null
      })
    this.runPromise = promise
    return promise
  }

  pause(): void {
    if (this.status !== 'uploading') return
    this.paused = true
    this.status = 'paused'
    this.abortActiveXhrs()
    this.partProgress.clear()
    this.speed = 0
    this.speedSamples = []
    this.updateProgress(false)
  }

  resume(): void {
    if (this.status !== 'paused') return
    this.paused = false
    this.status = 'uploading'
    const waiters = [...this.pauseWaiters]
    this.pauseWaiters.clear()
    for (const resolve of waiters) resolve()
    this.notify()
  }

  async cancel(): Promise<void> {
    if (this.status === 'completed' || this.status === 'canceled') return
    this.canceled = true
    this.paused = false
    this.status = 'canceling'
    this.abortActiveXhrs()
    const waiters = [...this.pauseWaiters]
    this.pauseWaiters.clear()
    for (const resolve of waiters) resolve()
    this.notify()

    await this.initializationPromise?.catch(() => undefined)
    if (this.session) await this.abortRemoteSession().catch(error => {
      this.error = safeError('Canceling the upload failed', error)
      this.status = 'failed'
      this.notify()
      throw this.error
    })

    this.clearRecovery()
    this.status = 'canceled'
    this.speed = 0
    this.notify()
  }

  private async run(): Promise<void> {
    try {
      const session = await this.ensureSession()
      if (this.canceled) throw abortError()
      if (session.status === 'COMPLETED') {
        this.markCompleted({
          sessionId: session.sessionId,
          status: 'COMPLETED',
          assetId: session.assetId,
          mimeType: this.file.type,
          byteSize: this.file.size
        })
        return
      }
      await this.uploadMultipart()
    } catch (error) {
      if (this.canceled || isAbortError(error)) return
      this.error = safeError(error instanceof Error ? error.message : 'Upload failed')
      this.status = 'failed'
      this.speed = 0
      this.notify()
      throw this.error
    }
  }

  private apiOptions(signal?: AbortSignal): MediaUploadApiOptions {
    return {
      ...(this.apiBase === undefined ? {} : { apiBase: this.apiBase }),
      ...(this.fetcher ? { fetcher: this.fetcher } : {}),
      ...(signal ? { signal } : {})
    }
  }

  private async ensureSession(): Promise<UploadSession> {
    if (this.session) return this.session
    this.status = 'initializing'
    this.notify()

    if (this.recovery) {
      try {
        const recovered = await this.api.get(this.recovery.sessionId, this.apiOptions())
        if (recovered.expectedSize !== this.file.size) {
          throw new Error('Pending upload size does not match the selected file')
        }
        if (['EXPIRED', 'ABORTED'].includes(recovered.status)) {
          this.clearRecovery()
        } else if (recovered.status === 'FAILED') {
          throw new Error(recovered.failureReason || recovered.failureCode || 'Pending upload failed')
        } else {
          this.session = recovered
          this.persistRecovery()
          return recovered
        }
      } catch (error) {
        if (!isMissingSession(error)) throw error
        this.clearRecovery()
      }
    }

    this.initializationController = new AbortController()
    const input: CreateMediaUploadSessionInput = {
      mediaKind: this.mediaKind,
      originalFilename: this.file.name,
      mimeType: this.file.type || 'application/octet-stream',
      byteSize: this.file.size
    }
    const promise = this.api.create(
      input,
      this.idempotencyKey,
      this.apiOptions(this.initializationController.signal)
    )
    this.initializationPromise = promise
    try {
      const session = await promise
      this.session = session
      if (session.expectedSize !== this.file.size) {
        await this.abortRemoteSession().catch(() => undefined)
        throw new Error('Upload session size does not match the selected file')
      }
      if (this.canceled) {
        await this.abortRemoteSession().catch(() => undefined)
        throw abortError()
      }
      this.persistRecovery()
      return session
    } finally {
      if (this.initializationPromise === promise) this.initializationPromise = null
      this.initializationController = null
    }
  }

  private async uploadMultipart(): Promise<void> {
    let session = this.session
    if (!session) throw new Error('Upload session is unavailable')
    this.status = 'uploading'
    this.notify()

    let providerParts: UploadedPart[]
    try {
      providerParts = await this.api.listParts(session.sessionId, this.apiOptions())
    } catch (error) {
      if (!isMissingSession(error)) throw error
      this.clearRecovery()
      this.session = null
      this.recovery = null
      this.idempotencyKey = createIdempotencyKey()
      session = await this.ensureSession()
      if (this.canceled) throw abortError()
      this.status = 'uploading'
      providerParts = await this.api.listParts(session.sessionId, this.apiOptions())
    }

    if (this.canceled) throw abortError()
    this.parts.clear()
    this.partProgress.clear()
    for (const part of providerParts) {
      if (!Number.isInteger(part.partNumber) || part.partNumber < 1 || part.partNumber > session.totalParts) continue
      this.parts.set(part.partNumber, part)
    }
    this.recalculateCompletedBytes()
    this.updateProgress(false)

    const queue: number[] = []
    for (let partNumber = 1; partNumber <= session.totalParts; partNumber += 1) {
      if (!this.parts.has(partNumber)) queue.push(partNumber)
    }

    if (queue.length > 0) {
      const workerCount = Math.min(
        queue.length,
        this.concurrencyCap,
        Math.max(1, Math.floor(session.maxConcurrency || 1))
      )
      let workerError: Error | null = null
      this.workerFailure = false
      const worker = async () => {
        while (!this.canceled && !workerError) {
          await this.waitWhilePaused()
          if (this.canceled || workerError) return
          const partNumber = queue.shift()
          if (partNumber === undefined) return
          try {
            await this.uploadPartWithRetry(partNumber)
          } catch (error) {
            if (this.canceled) return
            if (isAbortError(error) && this.paused) {
              queue.unshift(partNumber)
              continue
            }
            if (isAbortError(error) && this.workerFailure) return
            workerError = safeError(`Part ${partNumber} failed to upload`, error)
            this.workerFailure = true
            this.abortActiveXhrs()
          }
        }
      }
      await Promise.all(Array.from({ length: workerCount }, () => worker()))
      if (this.canceled) throw abortError()
      if (workerError) throw workerError
    }

    await this.finishUpload()
  }

  private async uploadPartWithRetry(partNumber: number): Promise<void> {
    for (let attempt = 1; attempt <= MAX_PART_ATTEMPTS; attempt += 1) {
      await this.waitWhilePaused()
      if (this.canceled) throw abortError()
      try {
        await this.uploadPart(partNumber)
        return
      } catch (error) {
        if (isAbortError(error) || this.workerFailure) throw error
        if (attempt === MAX_PART_ATTEMPTS) throw error
        const exponential = 500 * 2 ** (attempt - 1)
        const jitter = Math.floor(exponential * 0.25 * this.random())
        await this.sleep(exponential + jitter)
      }
    }
  }

  private async uploadPart(partNumber: number): Promise<void> {
    const session = this.session
    if (!session) throw new Error('Upload session is unavailable')
    const range = calculateMediaPartRange(this.file.size, session.partSize, partNumber)
    const blob = this.file.slice(range.start, range.end)
    let url: string
    let method = 'PUT'
    let headers: Record<string, string>
    let direct = false

    if (session.strategy === 'DIRECT_MULTIPART') {
      const authorization = await this.api.authorizePart(session.sessionId, partNumber, this.apiOptions())
      if (authorization.partNumber !== partNumber || authorization.contentLength !== blob.size) {
        throw new Error('Authorized part size does not match the local file')
      }
      url = authorization.url
      method = 'PUT'
      headers = authorization.headers ?? {}
      direct = true
    } else {
      url = joinApiUrl(this.apiBase, proxyPartPath(session.sessionId, partNumber))
      headers = {
        'Content-Type': 'application/octet-stream',
        'X-EUFrame-CSRF': '1'
      }
    }

    if (this.canceled || this.paused || this.workerFailure) throw abortError()
    const part = await this.sendPart({ partNumber, blob, url, method, headers, direct })
    this.parts.set(partNumber, {
      ...part,
      partNumber,
      byteSize: blob.size
    })
    this.partProgress.delete(partNumber)
    this.recalculateCompletedBytes()
    this.updateProgress(true)
  }

  private sendPart(input: {
    partNumber: number
    blob: Blob
    url: string
    method: string
    headers: Record<string, string>
    direct: boolean
  }): Promise<UploadedPart> {
    return new Promise((resolve, reject) => {
      const xhr = this.xhrFactory()
      this.activeXhrs.add(xhr)
      xhr.open(input.method, input.url, true)
      xhr.withCredentials = !input.direct

      const forbiddenDirectHeaders = new Set([
        'authorization',
        'cookie',
        'content-length',
        'host',
        'x-euframe-csrf'
      ])
      try {
        for (const [name, value] of Object.entries(input.headers)) {
          if (input.direct && forbiddenDirectHeaders.has(name.toLowerCase())) continue
          if (name.toLowerCase() === 'content-length') continue
          xhr.setRequestHeader(name, value)
        }
      } catch {
        this.activeXhrs.delete(xhr)
        reject(safeError('Upload request headers were rejected'))
        return
      }

      const cleanup = () => {
        this.activeXhrs.delete(xhr)
        this.partProgress.delete(input.partNumber)
      }
      xhr.upload.onprogress = event => {
        const loaded = Math.min(Math.max(0, event.loaded), input.blob.size)
        this.partProgress.set(input.partNumber, loaded)
        this.updateProgress(true)
      }
      xhr.onload = () => {
        cleanup()
        if (xhr.status < 200 || xhr.status >= 300) {
          reject(safeError(`Part upload returned HTTP ${xhr.status}`))
          return
        }
        if (input.direct) {
          const etag = xhr.getResponseHeader('ETag')?.replaceAll('"', '') || undefined
          resolve({ partNumber: input.partNumber, byteSize: input.blob.size, ...(etag ? { etag } : {}) })
          return
        }
        try {
          resolve(parseProxyPart(xhr.responseText))
        } catch (error) {
          reject(error)
        }
      }
      xhr.onerror = () => {
        cleanup()
        reject(safeError('Part upload failed because of a network error'))
      }
      xhr.onabort = () => {
        cleanup()
        reject(abortError())
      }
      xhr.send(input.blob)
    })
  }

  private async finishUpload(): Promise<void> {
    const session = this.session
    if (!session) throw new Error('Upload session is unavailable')
    this.status = 'completing'
    this.speed = 0
    this.notify()
    const completion = await this.api.complete(session.sessionId, this.apiOptions())
    if (this.canceled) throw abortError()
    if (completion.status === 'COMPLETED') {
      this.markCompleted(completion)
      return
    }

    const deadline = this.now() + this.pollTimeoutMs
    while (this.now() < deadline) {
      if (this.canceled) throw abortError()
      await this.sleep(this.pollIntervalMs)
      if (this.canceled) throw abortError()
      const current = await this.api.get(session.sessionId, this.apiOptions())
      if (this.canceled) throw abortError()
      this.session = current
      if (current.status === 'COMPLETED') {
        this.markCompleted({
          ...completion,
          status: 'COMPLETED',
          assetId: current.assetId ?? completion.assetId
        })
        return
      }
      if (current.status === 'FAILED') {
        throw new Error(current.failureReason || current.failureCode || 'Upload processing failed')
      }
      if (current.status === 'ABORTED' || current.status === 'EXPIRED') {
        throw new Error(`Upload session ${current.status.toLowerCase()}`)
      }
    }
    throw new Error('Timed out while waiting for upload processing')
  }

  private markCompleted(completion: CompletionResult): void {
    this.completion = completion
    this.status = 'completed'
    this.uploadedBytes = this.file.size
    this.progress = 1
    this.speed = 0
    this.clearRecovery()
    this.notify()
  }

  private recalculateCompletedBytes(): void {
    let completed = 0
    for (const [partNumber, part] of this.parts) {
      try {
        const range = this.session
          ? calculateMediaPartRange(this.file.size, this.session.partSize, partNumber)
          : null
        completed += Math.min(part.byteSize, range?.size ?? part.byteSize)
      } catch {
        // Invalid provider entries were filtered before reaching this point.
      }
    }
    this.uploadedBytes = Math.min(completed, this.file.size)
  }

  private updateProgress(trackSpeed: boolean): void {
    let inFlight = 0
    for (const loaded of this.partProgress.values()) inFlight += loaded
    const total = Math.min(this.file.size, this.uploadedBytes + inFlight)
    this.progress = this.file.size === 0 ? (this.status === 'completed' ? 1 : 0) : total / this.file.size
    if (trackSpeed) this.trackSpeed(total)
    this.notify()
  }

  private trackSpeed(bytes: number): void {
    const time = this.now()
    this.speedSamples.push({ time, bytes })
    this.speedSamples = this.speedSamples.filter(sample => time - sample.time <= SPEED_WINDOW_MS)
    const first = this.speedSamples[0]
    const last = this.speedSamples.at(-1)
    if (!first || !last || last.time <= first.time) return
    this.speed = Math.max(0, (last.bytes - first.bytes) / ((last.time - first.time) / 1_000))
  }

  private waitWhilePaused(): Promise<void> {
    if (!this.paused || this.canceled) return Promise.resolve()
    return new Promise(resolve => this.pauseWaiters.add(resolve))
  }

  private abortActiveXhrs(): void {
    for (const xhr of [...this.activeXhrs]) xhr.abort()
  }

  private async abortRemoteSession(): Promise<void> {
    if (!this.session) return
    if (this.abortedSessionIds.has(this.session.sessionId)) return
    if (this.abortSessionPromise) return this.abortSessionPromise
    const sessionId = this.session.sessionId
    const promise = this.api.abort(sessionId, this.apiOptions())
      .then(() => {
        this.abortedSessionIds.add(sessionId)
      })
      .finally(() => {
        if (this.abortSessionPromise === promise) this.abortSessionPromise = null
      })
    this.abortSessionPromise = promise
    return promise
  }

  private persistRecovery(): void {
    if (!this.session) return
    this.recovery = recoveryRecordFromSession(this.file, this.session)
    savePendingMediaUpload(this.recovery, this.storage)
    this.callbacks.onStorageChanged?.()
  }

  private clearRecovery(): void {
    const sessionId = this.session?.sessionId ?? this.recovery?.sessionId
    if (sessionId) removePendingMediaUpload(sessionId, this.storage)
    this.recovery = null
    this.callbacks.onStorageChanged?.()
  }

  private notify(): void {
    this.callbacks.onChange?.(this)
  }
}
