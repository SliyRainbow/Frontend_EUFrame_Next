import type { MusicLyricsSource } from '../types/music'
import { mediaRequestCredentials } from './media-file'

export interface MusicLyricLine {
  id: string
  timeMs: number | null
  text: string
}

export interface ParsedMusicLyrics {
  mode: 'plain' | 'synced'
  lines: MusicLyricLine[]
}

const MAX_LYRIC_BYTES = 262_144
/**
 * 歌词缓存条目上限。模块级 Map 在 SSR 进程里跨请求存活（MusicLyricsPanel 的
 * watch 带 immediate，服务端渲染音乐详情页时就会写入），没有上限时会随访问过的
 * 歌曲数无界增长，每条最多 MAX_LYRIC_BYTES。满了先淘汰最早放进来的一条。
 */
const LYRIC_CACHE_LIMIT = 32
const lyricCache = new Map<string, string>()

function plainLines(content: string): MusicLyricLine[] {
  return content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n').map((text, index) => ({ id: `plain-${index}`, timeMs: null, text }))
}

function timestampMs(minutes: string, seconds: string, fraction?: string) {
  const minuteValue = Number(minutes), secondValue = Number(seconds)
  if (!Number.isFinite(minuteValue) || !Number.isFinite(secondValue) || secondValue >= 60) return null
  const fractionValue = fraction ? Number(`0.${fraction}`) * 1000 : 0
  return Math.round((minuteValue * 60 + secondValue) * 1000 + fractionValue)
}

export function parseMusicLyrics(source: MusicLyricsSource, content = source.content ?? ''): ParsedMusicLyrics {
  const normalized = content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  if (!normalized) return { mode: 'plain', lines: [] }
  if (source.format === 'plain') return { mode: 'plain', lines: plainLines(normalized) }

  const offsetMatch = normalized.match(/^\s*\[offset:([+-]?\d+)\]\s*$/im)
  const offset = (offsetMatch ? Number(offsetMatch[1]) : 0) + (source.offsetMs ?? 0)
  const lines: Array<MusicLyricLine & { order: number }> = []
  normalized.split('\n').forEach((rawLine, order) => {
    const timestamps = [...rawLine.matchAll(/\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g)]
    if (!timestamps.length) return
    const text = rawLine.replace(/\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g, '').trim()
    timestamps.forEach((match, index) => {
      const time = timestampMs(match[1]!, match[2]!, match[3])
      if (time === null) return
      lines.push({ id: `lrc-${order}-${index}`, timeMs: Math.max(0, time + offset), text, order })
    })
  })
  if (!lines.length) return { mode: 'plain', lines: plainLines(normalized) }
  lines.sort((first, second) => (first.timeMs! - second.timeMs!) || first.order - second.order)
  return { mode: 'synced', lines: lines.map(({ order: _order, ...line }) => line) }
}

export function findCurrentLyricIndex(lines: MusicLyricLine[], currentTimeMs: number): number {
  let low = 0, high = lines.length - 1, result = -1
  while (low <= high) {
    const middle = Math.floor((low + high) / 2)
    const time = lines[middle]?.timeMs
    if (time !== null && time !== undefined && time <= currentTimeMs) { result = middle; low = middle + 1 } else high = middle - 1
  }
  return result
}

export function safeLyricsUrl(value: string, locationHref = typeof location !== 'undefined' ? location.href : 'https://localhost/'): string {
  try {
    const parsed = new URL(value, locationHref)
    const current = new URL(locationHref)
    if (parsed.username || parsed.password) return ''
    if (parsed.origin === current.origin && (parsed.protocol === 'http:' || parsed.protocol === 'https:')) return parsed.href
    return parsed.protocol === 'https:' ? parsed.href : ''
  } catch {
    return ''
  }
}

export async function fetchMusicLyrics(url: string, options: { fetcher?: typeof fetch; timeout?: number; locationHref?: string } = {}): Promise<string> {
  const safeUrl = safeLyricsUrl(url, options.locationHref)
  if (!safeUrl) throw new Error('unsafe-lyrics-url')
  const cached = lyricCache.get(safeUrl)
  if (cached !== undefined) return cached
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), options.timeout ?? 8000)
  try {
    const response = await (options.fetcher ?? fetch)(safeUrl, {
      signal: controller.signal,
      credentials: mediaRequestCredentials(safeUrl, options.locationHref)
    })
    if (!response.ok) throw new Error('lyrics-request-failed')
    const contentLength = Number(response.headers.get('content-length') ?? 0)
    if (contentLength > MAX_LYRIC_BYTES) throw new Error('lyrics-too-large')
    const text = (await response.text()).replace(/^\uFEFF/, '')
    if (new TextEncoder().encode(text).byteLength > MAX_LYRIC_BYTES) throw new Error('lyrics-too-large')
    lyricCache.set(safeUrl, text)
    while (lyricCache.size > LYRIC_CACHE_LIMIT) lyricCache.delete(lyricCache.keys().next().value as string)
    return text
  } finally {
    clearTimeout(timeout)
  }
}

export function resetMusicLyricsCache() {
  lyricCache.clear()
}
