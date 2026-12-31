import { describe, expect, it } from 'vitest'
import {
  extractMfraSizeFromTail,
  findFragmentIndexForTime,
  iterateIsoBoxes,
  normalizeMediaSegmentForMse,
  parseMfraFragments,
  parseUnindexedFmp4Header
} from '../../app/features/media/player/fmp4Parser'

function box(type: string, ...payloads: Uint8Array[]): Uint8Array {
  const bodyLen = payloads.reduce((sum, p) => sum + p.byteLength, 0)
  const total = 8 + bodyLen
  const out = new Uint8Array(total)
  const view = new DataView(out.buffer)
  view.setUint32(0, total)
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
  let offset = 8
  for (const p of payloads) {
    out.set(p, offset)
    offset += p.byteLength
  }
  return out
}

function u32(value: number): Uint8Array {
  const b = new Uint8Array(4)
  new DataView(b.buffer).setUint32(0, value)
  return b
}

function concat(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, a) => sum + a.byteLength, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const a of arrays) {
    out.set(a, offset)
    offset += a.byteLength
  }
  return out
}

function buildSyntheticObsFmp4Head(options: { mvhdDuration?: number, includeMvex?: boolean, includeSidx?: boolean } = {}): Uint8Array {
  const { mvhdDuration = 0, includeMvex = true, includeSidx = false } = options
  const ftyp = box('ftyp', new Uint8Array(16))

  // mvhd v0: ver/flags(4) + ctime(4) + mtime(4) + timescale(4) + duration(4) + rest(80)
  const mvhdBody = new Uint8Array(100)
  const mvhdView = new DataView(mvhdBody.buffer)
  mvhdView.setUint32(12, 1000)
  mvhdView.setUint32(16, mvhdDuration)
  const mvhd = box('mvhd', mvhdBody)

  // Video trak: tkhd(trackId=1), mdia(mdhd timescale=15360, hdlr='vide', minf(stbl(stsd(avc1(avcC)))))
  const tkhdVid = new Uint8Array(84)
  new DataView(tkhdVid.buffer).setUint32(12, 1)
  const mdhdVid = new Uint8Array(24)
  new DataView(mdhdVid.buffer).setUint32(12, 15360)
  const hdlrVid = new Uint8Array(24)
  hdlrVid.set([0x76, 0x69, 0x64, 0x65], 8) // 'vide'
  const avcC = box('avcC', new Uint8Array([0x01, 0x64, 0x00, 0x28, 0xff, 0xe1]))
  const avc1 = box('avc1', new Uint8Array(78), avcC)
  const stsdVid = box('stsd', new Uint8Array([0, 0, 0, 0, 0, 0, 0, 1]), avc1)
  const trakVid = box('trak', box('tkhd', tkhdVid), box('mdia', box('mdhd', mdhdVid), box('hdlr', hdlrVid), box('minf', box('stbl', stsdVid))))

  // Audio trak: tkhd(trackId=2), mdia(mdhd timescale=48000, hdlr='soun', minf(stbl(stsd(mp4a(esds)))))
  const tkhdAud = new Uint8Array(84)
  new DataView(tkhdAud.buffer).setUint32(12, 2)
  const mdhdAud = new Uint8Array(24)
  new DataView(mdhdAud.buffer).setUint32(12, 48000)
  const hdlrAud = new Uint8Array(24)
  hdlrAud.set([0x73, 0x6f, 0x75, 0x6e], 8) // 'soun'
  const esds = box('esds', new Uint8Array([
    0, 0, 0, 0,
    0x03, 0x19, 0x00, 0x02, 0x00,
    0x04, 0x11, 0x40, 0x15, 0x00, 0x00, 0x00, 0x00, 0x01, 0xf4, 0x00, 0x00, 0x01, 0xf4, 0x00,
    0x05, 0x02, 0x11, 0x90
  ]))
  const mp4a = box('mp4a', new Uint8Array(28), esds)
  const stsdAud = box('stsd', new Uint8Array([0, 0, 0, 0, 0, 0, 0, 1]), mp4a)
  const trakAud = box('trak', box('tkhd', tkhdAud), box('mdia', box('mdhd', mdhdAud), box('hdlr', hdlrAud), box('minf', box('stbl', stsdAud))))

  const moovChildren = [mvhd, trakVid, trakAud]
  if (includeMvex) {
    moovChildren.push(box('mvex', box('trex', new Uint8Array(24))))
  }
  const moov = box('moov', ...moovChildren)
  const parts = [ftyp, moov]
  if (includeSidx) parts.push(box('sidx', new Uint8Array(24)))
  parts.push(box('moof', new Uint8Array(16)))
  return concat(...parts)
}

function buildSyntheticMfra(entries: Array<{ time: number, moofOffset: number }>): Uint8Array {
  // tfra v0: ver/flags(4) + trackId(4) + lengths(4)=0 + count(4) + entries*(time(4)+moofOffset(4)+1+1+1)
  const body = new Uint8Array(16 + entries.length * 11)
  const view = new DataView(body.buffer)
  view.setUint32(4, 1) // trackId = 1
  view.setUint32(8, 0) // 1 byte each for traf/trun/sample numbers
  view.setUint32(12, entries.length)
  let p = 16
  for (const entry of entries) {
    view.setUint32(p, entry.time)
    view.setUint32(p + 4, entry.moofOffset)
    body[p + 8] = 1
    body[p + 9] = 1
    body[p + 10] = 1
    p += 11
  }
  const tfra = box('tfra', body)
  const totalSize = 8 + tfra.byteLength + 16
  const mfro = box('mfro', u32(0), u32(totalSize))
  return box('mfra', tfra, mfro)
}

describe('fragmented-mp4-mse utilities', () => {
  it('detects OBS-style unindexed fragmented MP4 headers and extracts exact MSE codecs', () => {
    const head = buildSyntheticObsFmp4Head()
    const parsed = parseUnindexedFmp4Header(head)
    expect(parsed).not.toBeNull()
    expect(parsed?.mimeCodec).toBe('video/mp4; codecs="avc1.640028, mp4a.40.2"')
    expect(parsed?.tracks).toHaveLength(2)
    expect(parsed?.initEnd).toBeGreaterThan(200)
  })

  it('ignores ordinary non-fragmented MP4s and indexed DASH fMP4s with sidx or nonzero duration', () => {
    expect(parseUnindexedFmp4Header(buildSyntheticObsFmp4Head({ includeMvex: false }))).toBeNull()
    expect(parseUnindexedFmp4Header(buildSyntheticObsFmp4Head({ mvhdDuration: 120000 }))).toBeNull()
    expect(parseUnindexedFmp4Header(buildSyntheticObsFmp4Head({ includeSidx: true }))).toBeNull()
  })

  it('parses tail mfro + mfra random-access entries into contiguous byte and time ranges', () => {
    const head = buildSyntheticObsFmp4HeaderOrThrow()
    const mfra = buildSyntheticMfra([
      { time: 1024, moofOffset: 1000 },
      { time: 31744, moofOffset: 1050000 },
      { time: 62464, moofOffset: 2100000 }
    ])
    const size = extractMfraSizeFromTail(concat(new Uint8Array(128), mfra))
    expect(size).toBe(mfra.byteLength)

    const result = parseMfraFragments(mfra, 3200000, head)
    expect(result).not.toBeNull()
    expect(result!.fragments).toHaveLength(3)
    expect(result!.fragments[0]).toMatchObject({ index: 0, startSec: 0, byteStart: 1000, byteEnd: 1049999 })
    expect(result!.fragments[1]).toMatchObject({ index: 1, byteStart: 1050000, byteEnd: 2099999 })
    expect(result!.fragments[2]).toMatchObject({ index: 2, byteStart: 2100000, byteEnd: 3199999 })
    expect(result!.totalDurationSec).toBeCloseTo(6.066, 2)

    expect(findFragmentIndexForTime(result!.fragments, 0)).toBe(0)
    expect(findFragmentIndexForTime(result!.fragments, 2.5)).toBe(1)
    expect(findFragmentIndexForTime(result!.fragments, 5.2)).toBe(2)
  })

  it('normalizes OBS tfhd base-data-offset in place to W3C MSE default-base-is-moof without shifting mdat', () => {
    // tfhd flags=0x000039 (base-data-offset + sample-description-index + default-duration/size/flags)
    const tfhdPayload = new Uint8Array(28)
    const tfhdView = new DataView(tfhdPayload.buffer)
    tfhdPayload[3] = 0x39
    tfhdView.setUint32(4, 1) // track_ID = 1
    tfhdView.setUint32(8, 0)
    tfhdView.setUint32(12, 1328) // base_data_offset = 1328 (equals moof file offset)
    tfhdView.setUint32(16, 1) // sample_description_index
    tfhdView.setUint32(20, 512) // default_sample_duration
    tfhdView.setUint32(24, 4096) // default_sample_size

    const trunPayload = new Uint8Array(12)
    const trunView = new DataView(trunPayload.buffer)
    trunPayload[2] = 0x0a
    trunPayload[3] = 0x05 // data-offset-present
    trunView.setUint32(4, 1) // sample_count
    trunView.setInt32(8, 120) // data_offset

    const moof = box('moof', box('mfhd', new Uint8Array(8)), box('traf', box('tfhd', tfhdPayload), box('trun', trunPayload)))
    const mdat = box('mdat', new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))
    const segment = concat(moof, mdat)
    const originalLen = segment.byteLength

    normalizeMediaSegmentForMse(segment, 1328)
    expect(segment.byteLength).toBe(originalLen)

    const top = iterateIsoBoxes(segment)
    expect(top.map(b => b.type)).toEqual(['moof', 'mdat'])
    expect(top[0]!.size).toBe(moof.byteLength)

    const traf = iterateIsoBoxes(segment, top[0]!.offset + 8, top[0]!.end).find(b => b.type === 'traf')!
    const trafChildren = iterateIsoBoxes(segment, traf.offset + 8, traf.end)
    expect(trafChildren.map(b => b.type)).toEqual(['tfhd', 'free', 'trun'])

    const rewrittenTfhd = trafChildren[0]!
    const flags = (segment[rewrittenTfhd.offset + 9]! << 16) | (segment[rewrittenTfhd.offset + 10]! << 8) | segment[rewrittenTfhd.offset + 11]!
    expect(flags & 0x000001).toBe(0)
    expect(flags & 0x020000).toBe(0x020000)
  })
})

function buildSyntheticObsFmp4HeaderOrThrow() {
  const parsed = parseUnindexedFmp4Header(buildSyntheticObsFmp4Head())
  if (!parsed) throw new Error('Expected synthetic header to parse')
  return parsed
}
