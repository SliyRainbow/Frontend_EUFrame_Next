/**
 * 无索引分片 MP4（如 OBS Studio 默认录制的 Fragmented MP4）按需 MediaSource 流式会话控制器。
 *
 * 职责边界：通过 32 KiB 头部嗅探仅拦截无头部索引的 fMP4，读取文件末尾 `mfra` 随机访问表后由
 * W3C MediaSource 按当前播放与跳转时间点拉取对应字节区间，并在播放推进时自动回收历史缓冲区；
 * 普通 MP4、WebM 或带 `sidx` 的媒体直接返回 `null` 交由浏览器原生 `<video>` 处理。
 */
import {
  extractMfraSizeFromTail,
  findFragmentIndexForTime,
  normalizeMediaSegmentForMse,
  parseMfraFragments,
  parseUnindexedFmp4Header
} from './fmp4Parser'

export interface Fmp4StreamSession {
  objectUrl: string
  destroy: () => void
}

export interface PreparedFmp4Stream {
  objectUrl: string
  attach: (video: HTMLVideoElement, onError?: () => void) => Fmp4StreamSession
  destroy: () => void
}

const PROBE_BYTES = 32 * 1024
const TAIL_PROBE_BYTES = 64 * 1024
const PAUSED_AHEAD_SECONDS = 4
const PLAYING_AHEAD_SECONDS = 16
const MAX_BATCH_FRAGMENTS = 3
const MAX_BATCH_BYTES = 4 * 1024 * 1024
const BACK_BUFFER_EVICT_THRESHOLD_SEC = 60
const BACK_BUFFER_KEEP_SEC = 30

function parseContentRangeTotal(contentRange: string | null): number | null {
  if (!contentRange) return null
  const slash = contentRange.lastIndexOf('/')
  if (slash === -1) return null
  const total = Number(contentRange.slice(slash + 1).trim())
  return Number.isFinite(total) && total > 0 ? total : null
}

async function fetchByteRange(
  url: string,
  start: number,
  end: number,
  credentials: RequestCredentials,
  signal: AbortSignal
): Promise<{ status: number; totalSize: number | null; bytes: Uint8Array }> {
  const response = await fetch(url, {
    headers: { Range: `bytes=${start}-${end}` },
    credentials,
    signal
  })
  const totalSize = parseContentRangeTotal(response.headers.get('content-range'))
  const buffer = await response.arrayBuffer()
  return { status: response.status, totalSize, bytes: new Uint8Array(buffer) }
}

function bufferedAheadEnd(buffered: TimeRanges, timeSec: number): number | null {
  for (let i = 0; i < buffered.length; i++) {
    const start = buffered.start(i)
    const end = buffered.end(i)
    if (timeSec >= start - 0.35 && timeSec <= end + 0.25) {
      return end
    }
  }
  return null
}

/**
 * 预嗅探目标地址是否为无头部索引分片 MP4（如 OBS 默认录制）：若是则读取末尾 `mfra` 索引并准备
 * `MediaSource` 对象地址，待播放器 `<video>` 元素就绪后通过 `attach(video)` 启动按需分片流。
 * 普通 MP4、WebM 或带 `sidx` 的媒体直接返回 `null`。
 */
export async function prepareFmp4Stream(options: {
  url: string
  credentials: RequestCredentials
  signal: AbortSignal
}): Promise<PreparedFmp4Stream | null> {
  const { url, credentials, signal } = options
  if (typeof window === 'undefined' || typeof MediaSource === 'undefined') return null
  if (!/^https?:\/\//i.test(url)) return null

  let headProbe: { status: number; totalSize: number | null; bytes: Uint8Array }
  try {
    headProbe = await fetchByteRange(url, 0, PROBE_BYTES - 1, credentials, signal)
  } catch {
    return null
  }
  if (signal.aborted) return null
  if (headProbe.status !== 206 || !headProbe.totalSize || headProbe.totalSize <= TAIL_PROBE_BYTES) {
    return null
  }

  const header = parseUnindexedFmp4Header(headProbe.bytes)
  if (!header || !MediaSource.isTypeSupported(header.mimeCodec)) {
    return null
  }

  const totalSize = headProbe.totalSize
  let mfraBytes: Uint8Array
  let mfraFileOffset: number
  try {
    const tailLen = Math.min(TAIL_PROBE_BYTES, totalSize)
    const tailStart = totalSize - tailLen
    const tailRes = await fetchByteRange(url, tailStart, totalSize - 1, credentials, signal)
    if (tailRes.status !== 206) return null
    const mfraSize = extractMfraSizeFromTail(tailRes.bytes)
    if (!mfraSize || mfraSize >= totalSize - header.initEnd) return null
    mfraFileOffset = totalSize - mfraSize
    if (mfraSize <= tailRes.bytes.byteLength) {
      mfraBytes = tailRes.bytes.subarray(tailRes.bytes.byteLength - mfraSize)
    } else {
      const fullMfra = await fetchByteRange(url, mfraFileOffset, totalSize - 1, credentials, signal)
      if (fullMfra.status !== 206) return null
      mfraBytes = fullMfra.bytes
    }
  } catch {
    return null
  }
  if (signal.aborted) return null

  const indexResult = parseMfraFragments(mfraBytes, mfraFileOffset, header)
  if (!indexResult) return null

  const { fragments, totalDurationSec } = indexResult
  const mimeCodec = header.mimeCodec
  const initSegment = headProbe.bytes.slice(0, header.initEnd)
  const mediaSource = new MediaSource()
  const objectUrl = URL.createObjectURL(mediaSource)

  let revoked = false
  let activeCleanup: (() => void) | null = null

  const destroyPrepared = () => {
    if (activeCleanup) {
      activeCleanup()
      activeCleanup = null
      return
    }
    if (!revoked) {
      revoked = true
      URL.revokeObjectURL(objectUrl)
    }
  }

  signal.addEventListener('abort', destroyPrepared, { once: true })

  function attach(video: HTMLVideoElement, onError?: () => void): Fmp4StreamSession {
    let disposed = revoked
    let sourceBuffer: SourceBuffer | null = null
    let initAppended = false
    let fetchAbort: AbortController | null = null
    let pumping = false
    let pumpRequested = false
    const loadedFragments = new Set<number>()

    function waitForUpdateEnd(sb: SourceBuffer): Promise<void> {
      if (!sb.updating) return Promise.resolve()
      return new Promise((resolve) => {
        const done = () => {
          sb.removeEventListener('updateend', done)
          sb.removeEventListener('error', done)
          resolve()
        }
        sb.addEventListener('updateend', done)
        sb.addEventListener('error', done)
      })
    }

    async function appendChunk(sb: SourceBuffer, chunk: Uint8Array): Promise<void> {
      await waitForUpdateEnd(sb)
      if (disposed || mediaSource.readyState === 'closed') return
      sb.appendBuffer(chunk as BufferSource)
      await waitForUpdateEnd(sb)
    }

    async function evictOldBackBuffer(sb: SourceBuffer): Promise<void> {
      if (disposed || sb.buffered.length === 0) return
      const current = video.currentTime
      const start = sb.buffered.start(0)
      if (current - start <= BACK_BUFFER_EVICT_THRESHOLD_SEC) return
      const removeEnd = Math.max(start, current - BACK_BUFFER_KEEP_SEC)
      if (removeEnd <= start + 1) return
      await waitForUpdateEnd(sb)
      if (disposed || mediaSource.readyState === 'closed') return
      sb.remove(start, removeEnd)
      await waitForUpdateEnd(sb)
      for (const idx of [...loadedFragments]) {
        if (fragments[idx]!.endSec < removeEnd - 0.5) {
          loadedFragments.delete(idx)
        }
      }
    }

    function pickNextBatch(sb: SourceBuffer): { startIdx: number; endIdx: number } | null {
      const now = Math.max(0, Number.isFinite(video.currentTime) ? video.currentTime : 0)
      const aheadEnd = bufferedAheadEnd(sb.buffered, now)
      const targetHorizon = video.paused
        ? now + PAUSED_AHEAD_SECONDS
        : now + PLAYING_AHEAD_SECONDS

      let startIdx: number
      if (aheadEnd === null) {
        startIdx = Math.max(0, findFragmentIndexForTime(fragments, now) - (now > 0.5 ? 1 : 0))
        while (startIdx < fragments.length && loadedFragments.has(startIdx)) {
          startIdx++
        }
      } else if (aheadEnd >= targetHorizon || aheadEnd >= totalDurationSec - 0.25) {
        return null
      } else {
        startIdx = findFragmentIndexForTime(fragments, aheadEnd + 0.05)
        while (startIdx < fragments.length && loadedFragments.has(startIdx) && fragments[startIdx]!.endSec <= aheadEnd + 0.25) {
          startIdx++
        }
      }

      if (startIdx < 0 || startIdx >= fragments.length) return null

      let endIdx = startIdx
      let batchBytes = fragments[startIdx]!.byteEnd - fragments[startIdx]!.byteStart + 1
      while (endIdx + 1 < fragments.length && endIdx - startIdx + 1 < MAX_BATCH_FRAGMENTS) {
        const nextFrag = fragments[endIdx + 1]!
        const nextBytes = nextFrag.byteEnd - nextFrag.byteStart + 1
        if (nextFrag.byteStart !== fragments[endIdx]!.byteEnd + 1) break
        if (batchBytes + nextBytes > MAX_BATCH_BYTES) break
        if (video.paused && fragments[endIdx]!.endSec >= targetHorizon) break
        endIdx++
        batchBytes += nextBytes
      }
      return { startIdx, endIdx }
    }

    async function pump(): Promise<void> {
      if (disposed || !sourceBuffer) return
      if (pumping) {
        pumpRequested = true
        return
      }
      pumping = true
      try {
        do {
          pumpRequested = false
          if (disposed || !sourceBuffer) return
          if (!initAppended) {
            await appendChunk(sourceBuffer, initSegment)
            initAppended = true
          }
          await evictOldBackBuffer(sourceBuffer)
          const batch = pickNextBatch(sourceBuffer)
          if (!batch) {
            if (
              loadedFragments.has(fragments.length - 1)
              && mediaSource.readyState === 'open'
              && !sourceBuffer.updating
              && bufferedAheadEnd(sourceBuffer.buffered, video.currentTime) !== null
            ) {
              try { mediaSource.endOfStream() } catch { /* noop */ }
            }
            continue
          }

          const first = fragments[batch.startIdx]!
          const last = fragments[batch.endIdx]!
          const controller = new AbortController()
          fetchAbort = controller
          let chunkRes: { status: number; totalSize: number | null; bytes: Uint8Array }
          try {
            chunkRes = await fetchByteRange(url, first.byteStart, last.byteEnd, credentials, controller.signal)
          } catch (err) {
            if (fetchAbort === controller) fetchAbort = null
            if (disposed) return
            if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') {
              pumpRequested = true
              continue
            }
            throw err
          }
          if (fetchAbort === controller) fetchAbort = null
          if (disposed || controller.signal.aborted) {
            pumpRequested = true
            continue
          }
          if (chunkRes.status !== 206) {
            onError?.()
            return
          }
          const normalized = normalizeMediaSegmentForMse(chunkRes.bytes, first.byteStart)
          await appendChunk(sourceBuffer, normalized)
          for (let i = batch.startIdx; i <= batch.endIdx; i++) {
            loadedFragments.add(i)
          }
          pumpRequested = true
        } while (pumpRequested && !disposed)
      } catch {
        if (!disposed) onError?.()
      } finally {
        pumping = false
        if (pumpRequested && !disposed) void pump()
      }
    }

    const onSeeking = () => {
      if (disposed || !sourceBuffer) return
      if (bufferedAheadEnd(sourceBuffer.buffered, video.currentTime) === null) {
        fetchAbort?.abort()
        fetchAbort = null
      }
      void pump()
    }

    const onProgressTick = () => {
      if (!disposed) void pump()
    }

    const onSourceOpen = () => {
      if (disposed || sourceBuffer) return
      try {
        mediaSource.duration = totalDurationSec
        sourceBuffer = mediaSource.addSourceBuffer(mimeCodec)
        void pump()
      } catch {
        onError?.()
      }
    }

    if (mediaSource.readyState === 'open') {
      onSourceOpen()
    } else {
      mediaSource.addEventListener('sourceopen', onSourceOpen, { once: true })
    }
    video.addEventListener('timeupdate', onProgressTick)
    video.addEventListener('play', onProgressTick)
    video.addEventListener('waiting', onProgressTick)
    video.addEventListener('seeking', onSeeking)

    const destroy = () => {
      if (disposed) return
      disposed = true
      fetchAbort?.abort()
      fetchAbort = null
      mediaSource.removeEventListener('sourceopen', onSourceOpen)
      video.removeEventListener('timeupdate', onProgressTick)
      video.removeEventListener('play', onProgressTick)
      video.removeEventListener('waiting', onProgressTick)
      video.removeEventListener('seeking', onSeeking)
      if (!revoked) {
        revoked = true
        URL.revokeObjectURL(objectUrl)
      }
    }

    activeCleanup = destroy
    return { objectUrl, destroy }
  }

  return { objectUrl, attach, destroy: destroyPrepared }
}

/**
 * 若目标地址为无索引分片 MP4 且当前运行时支持对应 MSE 编码，则直接绑定 `<video>` 建立按需流式会话；
 * 否则返回 `null`。
 */
export async function createFmp4StreamSession(options: {
  video: HTMLVideoElement
  url: string
  credentials: RequestCredentials
  signal: AbortSignal
  onError?: () => void
}): Promise<Fmp4StreamSession | null> {
  const prepared = await prepareFmp4Stream(options)
  if (!prepared) return null
  return prepared.attach(options.video, options.onError)
}
