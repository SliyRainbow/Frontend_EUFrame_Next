/**
 * 无索引分片 MP4（ISO-BMFF Fragmented MP4）二进制盒结构解析器与 W3C MSE 字节流归一化纯函数。
 *
 * 职责边界：本模块仅包含无副作用的纯字节解析与就地字节变换算法，不依赖 DOM、MediaSource 或网络层，
 * 可在任意运行时独立测试。
 */

export interface BoxSpan {
  type: string
  offset: number
  headerSize: number
  size: number
  end: number
}

export interface Fmp4TrackInfo {
  trackId: number
  handlerType: string
  timescale: number
  codec: string | null
}

export interface UnindexedFmp4Header {
  initEnd: number
  mimeCodec: string
  tracks: Fmp4TrackInfo[]
}

export interface Fmp4FragmentRange {
  index: number
  startSec: number
  endSec: number
  byteStart: number
  byteEnd: number
}

const MAX_MFRA_BYTES = 4 * 1024 * 1024

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  let out = ''
  const end = Math.min(bytes.byteLength, start + length)
  for (let i = start; i < end; i++) {
    out += String.fromCharCode(bytes[i]!)
  }
  return out
}

function hexByte(value: number): string {
  return value.toString(16).padStart(2, '0')
}

/**
 * 顺序枚举给定字节区间内的顶层 ISO-BMFF 盒区间。
 */
export function iterateIsoBoxes(bytes: Uint8Array, start = 0, end = bytes.byteLength): BoxSpan[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const boxes: BoxSpan[] = []
  let offset = start
  while (offset + 8 <= end) {
    const rawSize = view.getUint32(offset)
    const type = readAscii(bytes, offset + 4, 4)
    let headerSize = 8
    let size = rawSize
    if (rawSize === 1) {
      if (offset + 16 > end) break
      const hi = view.getUint32(offset + 8)
      const lo = view.getUint32(offset + 12)
      size = hi * 4294967296 + lo
      headerSize = 16
    } else if (rawSize === 0) {
      size = end - offset
    }
    if (size < headerSize) break
    const boxEnd = offset + size
    boxes.push({ type, offset, headerSize, size, end: boxEnd })
    if (boxEnd > end) break
    offset = boxEnd
  }
  return boxes
}

function parseMvhdDuration(bytes: Uint8Array, box: BoxSpan): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const body = box.offset + box.headerSize
  if (body + 20 > box.end) return -1
  const version = bytes[body]!
  if (version === 1) {
    if (body + 32 > box.end) return -1
    const hi = view.getUint32(body + 24)
    const lo = view.getUint32(body + 28)
    return hi * 4294967296 + lo
  }
  return view.getUint32(body + 16)
}

function parseMehdDuration(bytes: Uint8Array, mvexBox: BoxSpan): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  for (const child of iterateIsoBoxes(bytes, mvexBox.offset + mvexBox.headerSize, mvexBox.end)) {
    if (child.type !== 'mehd') continue
    const body = child.offset + child.headerSize
    if (body + 8 > child.end) return 0
    const version = bytes[body]!
    if (version === 1) {
      if (body + 12 > child.end) return 0
      return view.getUint32(body + 4) * 4294967296 + view.getUint32(body + 8)
    }
    return view.getUint32(body + 4)
  }
  return 0
}

function parseMp4aAudioObjectType(bytes: Uint8Array, esdsBox: BoxSpan): string {
  const start = esdsBox.offset + esdsBox.headerSize + 4
  const end = esdsBox.end
  for (let i = start; i + 4 < end; i++) {
    if (bytes[i] === 0x04) {
      let p = i + 1
      while (p < end && (bytes[p]! & 0x80) !== 0) p++
      p++
      if (p + 13 <= end) {
        const oti = bytes[p]!
        if (oti !== 0x40) return `mp4a.${hexByte(oti)}`
        let q = p + 13
        if (q < end && bytes[q] === 0x05) {
          q++
          while (q < end && (bytes[q]! & 0x80) !== 0) q++
          q++
          if (q < end) {
            let aot = (bytes[q]! >> 3) & 0x1f
            if (aot === 31 && q + 1 < end) {
              aot = 32 + (((bytes[q]! & 0x07) << 3) | ((bytes[q + 1]! >> 5) & 0x07))
            }
            if (aot > 0) return `mp4a.40.${aot}`
          }
        }
        return 'mp4a.40.2'
      }
    }
  }
  return 'mp4a.40.2'
}

function parseSampleEntryCodec(bytes: Uint8Array, stsdBox: BoxSpan, handlerType: string): string | null {
  const entriesStart = stsdBox.offset + stsdBox.headerSize + 8
  if (entriesStart + 8 > stsdBox.end) return null
  const entries = iterateIsoBoxes(bytes, entriesStart, stsdBox.end)
  const entry = entries[0]
  if (!entry || entry.end > stsdBox.end) return null

  if (handlerType === 'vide') {
    if (entry.type === 'avc1' || entry.type === 'avc3') {
      const childrenStart = entry.offset + entry.headerSize + 78
      if (childrenStart < entry.end) {
        for (const child of iterateIsoBoxes(bytes, childrenStart, entry.end)) {
          if (child.type === 'avcC' && child.offset + child.headerSize + 4 <= child.end) {
            const p = child.offset + child.headerSize
            return `${entry.type}.${hexByte(bytes[p + 1]!)}${hexByte(bytes[p + 2]!)}${hexByte(bytes[p + 3]!)}`
          }
        }
      }
      return `${entry.type}.640028`
    }
    if (entry.type === 'av01') return 'av01.0.08M.08'
    if (entry.type === 'vp09') return 'vp09.00.10.08'
    if (entry.type === 'hvc1' || entry.type === 'hev1') return `${entry.type}.1.6.L93.B0`
    return null
  }

  if (handlerType === 'soun') {
    if (entry.type === 'mp4a') {
      const childrenStart = entry.offset + entry.headerSize + 28
      if (childrenStart < entry.end) {
        for (const child of iterateIsoBoxes(bytes, childrenStart, entry.end)) {
          if (child.type === 'esds') {
            return parseMp4aAudioObjectType(bytes, child)
          }
        }
      }
      return 'mp4a.40.2'
    }
    if (entry.type === 'Opus' || entry.type === 'opus') return 'opus'
    if (entry.type === 'fLaC') return 'flac'
  }
  return null
}

function parseTrakBox(bytes: Uint8Array, trakBox: BoxSpan): Fmp4TrackInfo | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let trackId = 0
  let handlerType = ''
  let timescale = 0
  let stsdBox: BoxSpan | null = null

  for (const child of iterateIsoBoxes(bytes, trakBox.offset + trakBox.headerSize, trakBox.end)) {
    if (child.type === 'tkhd') {
      const body = child.offset + child.headerSize
      if (body + 24 <= child.end) {
        const version = bytes[body]!
        trackId = version === 1 ? view.getUint32(body + 20) : view.getUint32(body + 12)
      }
    } else if (child.type === 'mdia') {
      for (const mdiaChild of iterateIsoBoxes(bytes, child.offset + child.headerSize, child.end)) {
        if (mdiaChild.type === 'mdhd') {
          const body = mdiaChild.offset + mdiaChild.headerSize
          if (body + 20 <= mdiaChild.end) {
            const version = bytes[body]!
            timescale = version === 1 ? view.getUint32(body + 20) : view.getUint32(body + 12)
          }
        } else if (mdiaChild.type === 'hdlr') {
          const body = mdiaChild.offset + mdiaChild.headerSize
          if (body + 12 <= mdiaChild.end) {
            handlerType = readAscii(bytes, body + 8, 4)
          }
        } else if (mdiaChild.type === 'minf') {
          for (const minfChild of iterateIsoBoxes(bytes, mdiaChild.offset + mdiaChild.headerSize, mdiaChild.end)) {
            if (minfChild.type === 'stbl') {
              for (const stblChild of iterateIsoBoxes(bytes, minfChild.offset + minfChild.headerSize, minfChild.end)) {
                if (stblChild.type === 'stsd') stsdBox = stblChild
              }
            }
          }
        }
      }
    }
  }

  if (!trackId || !timescale || (handlerType !== 'vide' && handlerType !== 'soun')) return null
  const codec = stsdBox ? parseSampleEntryCodec(bytes, stsdBox, handlerType) : null
  return { trackId, handlerType, timescale, codec }
}

/**
 * 识别起始字节是否为无头部索引分片 MP4（含 `mvex`、无 `sidx` 且头部声明时长为 0）。
 * 普通 MP4、WebM 或带 `sidx` 的标准 DASH 分片均返回 `null`。
 */
export function parseUnindexedFmp4Header(headBytes: Uint8Array): UnindexedFmp4Header | null {
  const topBoxes = iterateIsoBoxes(headBytes)
  let ftypBox: BoxSpan | null = null
  let moovBox: BoxSpan | null = null
  let hasSidx = false

  for (const box of topBoxes) {
    if (box.type === 'ftyp') ftypBox = box
    else if (box.type === 'moov') {
      if (box.end > headBytes.byteLength) return null
      moovBox = box
    } else if (box.type === 'sidx') {
      hasSidx = true
    } else if (box.type === 'moof' || box.type === 'mdat') {
      break
    }
  }

  if (!ftypBox || !moovBox || hasSidx) return null

  let mvhdDuration = -1
  let mvexBox: BoxSpan | null = null
  const tracks: Fmp4TrackInfo[] = []

  for (const child of iterateIsoBoxes(headBytes, moovBox.offset + moovBox.headerSize, moovBox.end)) {
    if (child.type === 'mvhd') mvhdDuration = parseMvhdDuration(headBytes, child)
    else if (child.type === 'mvex') mvexBox = child
    else if (child.type === 'trak') {
      const parsed = parseTrakBox(headBytes, child)
      if (parsed) tracks.push(parsed)
    }
  }

  if (!mvexBox || mvhdDuration !== 0) return null
  if (parseMehdDuration(headBytes, mvexBox) > 0) return null

  const videoTrack = tracks.find(t => t.handlerType === 'vide' && t.codec)
  if (!videoTrack) return null

  const codecs = tracks.map(t => t.codec).filter((c): c is string => Boolean(c))
  if (codecs.length === 0) return null

  return {
    initEnd: moovBox.end,
    mimeCodec: `video/mp4; codecs="${codecs.join(', ')}"`,
    tracks
  }
}

/**
 * 从文件尾部字节块的 `mfro` 盒中提取完整 `mfra` 随机访问索引盒字节长度。
 */
export function extractMfraSizeFromTail(tailBytes: Uint8Array): number | null {
  if (tailBytes.byteLength < 16) return null
  const mfroOffset = tailBytes.byteLength - 16
  const view = new DataView(tailBytes.buffer, tailBytes.byteOffset, tailBytes.byteLength)
  const mfroSize = view.getUint32(mfroOffset)
  const mfroType = readAscii(tailBytes, mfroOffset + 4, 4)
  if (mfroSize !== 16 || mfroType !== 'mfro') return null
  const mfraSize = view.getUint32(mfroOffset + 12)
  if (mfraSize < 24 || mfraSize > MAX_MFRA_BYTES) return null
  return mfraSize
}

/**
 * 解析 `mfra` 内的 `tfra` 表，构造按字节偏移升序且连续闭合的分片时间与字节区间列表。
 */
export function parseMfraFragments(
  mfraBytes: Uint8Array,
  mfraFileOffset: number,
  header: UnindexedFmp4Header
): { fragments: Fmp4FragmentRange[], totalDurationSec: number } | null {
  const mfraTop = iterateIsoBoxes(mfraBytes)
  const mfraBox = mfraTop.find(b => b.type === 'mfra' && b.end <= mfraBytes.byteLength)
  if (!mfraBox) return null

  const view = new DataView(mfraBytes.buffer, mfraBytes.byteOffset, mfraBytes.byteLength)
  const trackMap = new Map(header.tracks.map(t => [t.trackId, t]))
  const preferredVideoId = header.tracks.find(t => t.handlerType === 'vide')?.trackId ?? null

  interface RawEntry { timeSec: number, moofOffset: number }
  let bestEntries: RawEntry[] | null = null

  for (const child of iterateIsoBoxes(mfraBytes, mfraBox.offset + mfraBox.headerSize, mfraBox.end)) {
    if (child.type !== 'tfra') continue
    const body = child.offset + child.headerSize
    if (body + 16 > child.end) continue
    const version = mfraBytes[body]!
    const trackId = view.getUint32(body + 4)
    const track = trackMap.get(trackId)
    if (!track || track.timescale <= 0) continue

    const lengths = view.getUint32(body + 8)
    const trafNumBytes = ((lengths >> 4) & 0x03) + 1
    const trunNumBytes = ((lengths >> 2) & 0x03) + 1
    const sampleNumBytes = (lengths & 0x03) + 1
    const entryCount = view.getUint32(body + 12)
    const step = (version === 1 ? 16 : 8) + trafNumBytes + trunNumBytes + sampleNumBytes
    let cursor = body + 16
    if (entryCount === 0 || cursor + entryCount * step > child.end) continue

    const parsed: RawEntry[] = []
    for (let i = 0; i < entryCount; i++) {
      let time: number
      let moofOffset: number
      if (version === 1) {
        time = view.getUint32(cursor) * 4294967296 + view.getUint32(cursor + 4)
        moofOffset = view.getUint32(cursor + 8) * 4294967296 + view.getUint32(cursor + 12)
      } else {
        time = view.getUint32(cursor)
        moofOffset = view.getUint32(cursor + 4)
      }
      cursor += step
      if (moofOffset >= header.initEnd && moofOffset < mfraFileOffset) {
        parsed.push({ timeSec: time / track.timescale, moofOffset })
      }
    }

    if (parsed.length > 0) {
      if (trackId === preferredVideoId) {
        bestEntries = parsed
        break
      }
      if (!bestEntries) bestEntries = parsed
    }
  }

  if (!bestEntries || bestEntries.length === 0) return null

  bestEntries.sort((a, b) => a.moofOffset - b.moofOffset)
  const deduped: RawEntry[] = []
  for (const entry of bestEntries) {
    if (deduped.length === 0 || entry.moofOffset > deduped[deduped.length - 1]!.moofOffset) {
      deduped.push(entry)
    }
  }
  if (deduped.length === 0) return null

  const firstTime = deduped[0]!.timeSec
  const lastSpan = deduped.length > 1
    ? Math.max(0.5, (deduped[deduped.length - 1]!.timeSec - firstTime) / (deduped.length - 1))
    : 2
  const totalDurationSec = Math.max(0.5, deduped[deduped.length - 1]!.timeSec + lastSpan)

  const fragments: Fmp4FragmentRange[] = deduped.map((entry, idx) => {
    const startSec = idx === 0 ? 0 : Math.max(0, entry.timeSec)
    const endSec = idx + 1 < deduped.length ? Math.max(startSec, deduped[idx + 1]!.timeSec) : totalDurationSec
    const byteStart = entry.moofOffset
    const byteEnd = idx + 1 < deduped.length ? deduped[idx + 1]!.moofOffset - 1 : mfraFileOffset - 1
    return { index: idx, startSec, endSec, byteStart, byteEnd }
  })

  return { fragments, totalDurationSec }
}

/**
 * 二分查找覆盖目标时间点的分片下标。
 */
export function findFragmentIndexForTime(fragments: Fmp4FragmentRange[], timeSec: number): number {
  if (fragments.length === 0) return -1
  if (timeSec <= 0) return 0
  let lo = 0
  let hi = fragments.length - 1
  let ans = 0
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (fragments[mid]!.startSec <= timeSec) {
      ans = mid
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  return ans
}

/**
 * 将媒体分片中 `tfhd` 的 `base-data-offset-present (0x000001)` 就地改写为 W3C MSE 规范要求的
 * `default-base-is-moof (0x020000)`，并以 8 字节 `free` 盒补偿字段缩减长度以保持 `mdat` 相对偏移不变。
 */
export function normalizeMediaSegmentForMse(chunkBytes: Uint8Array, chunkFileOffset: number): Uint8Array {
  const view = new DataView(chunkBytes.buffer, chunkBytes.byteOffset, chunkBytes.byteLength)
  for (const topBox of iterateIsoBoxes(chunkBytes)) {
    if (topBox.type !== 'moof' || topBox.end > chunkBytes.byteLength) continue
    const moofFileOffset = chunkFileOffset + topBox.offset
    for (const trafBox of iterateIsoBoxes(chunkBytes, topBox.offset + topBox.headerSize, topBox.end)) {
      if (trafBox.type !== 'traf' || trafBox.end > topBox.end) continue
      const trafChildren = iterateIsoBoxes(chunkBytes, trafBox.offset + trafBox.headerSize, trafBox.end)
      let delta = 0
      let rewroteTfhd = false

      for (const child of trafChildren) {
        if (child.type !== 'tfhd' || child.headerSize !== 8 || child.size < 24 || child.end > trafBox.end) continue
        const o = child.offset
        const flags = (chunkBytes[o + 9]! << 16) | (chunkBytes[o + 10]! << 8) | chunkBytes[o + 11]!
        if ((flags & 0x000001) === 0) continue

        const baseDataOffset = view.getUint32(o + 16) * 4294967296 + view.getUint32(o + 20)
        delta = baseDataOffset - moofFileOffset
        const nextFlags = (flags & ~0x000001) | 0x020000

        chunkBytes.copyWithin(o + 16, o + 24, child.end)
        view.setUint32(o, child.size - 8)
        chunkBytes[o + 9] = (nextFlags >> 16) & 0xff
        chunkBytes[o + 10] = (nextFlags >> 8) & 0xff
        chunkBytes[o + 11] = nextFlags & 0xff

        const freeOffset = child.end - 8
        view.setUint32(freeOffset, 8)
        chunkBytes[freeOffset + 4] = 0x66
        chunkBytes[freeOffset + 5] = 0x72
        chunkBytes[freeOffset + 6] = 0x65
        chunkBytes[freeOffset + 7] = 0x65
        rewroteTfhd = true
      }

      if (rewroteTfhd && delta !== 0) {
        for (const child of trafChildren) {
          if (child.type !== 'trun' || child.headerSize !== 8 || child.size < 20 || child.end > trafBox.end) continue
          const o = child.offset
          const trunFlags = (chunkBytes[o + 9]! << 16) | (chunkBytes[o + 10]! << 8) | chunkBytes[o + 11]!
          if ((trunFlags & 0x000001) !== 0) {
            const currentOffset = view.getInt32(o + 16)
            view.setInt32(o + 16, currentOffset + delta)
          }
        }
      }
    }
  }
  return chunkBytes
}
