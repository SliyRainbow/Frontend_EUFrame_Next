import type { MusicLyricsSource } from '../../../types/music'

export interface MusicLyricLine {
  id: string
  timeMs: number | null
  text: string
  /** 作词、作曲、编曲等片头制作署名行（如网易云 JSON 头部行或标准署名行）。 */
  credit?: boolean
  /** 持续时间较长的纯器乐间奏占位行。 */
  interlude?: boolean
}

export interface ParsedMusicLyrics {
  mode: 'plain' | 'synced'
  lines: MusicLyricLine[]
}

/** 空白时间戳仅在后续人声间隔不低于该阈值时保留为器乐间奏提示，避免句末收尾时间点被渲染为省略号碎行。 */
const INTERLUDE_MIN_DURATION_MS = 10_000
const CREDIT_PREFIX_PATTERN = /^(?:作词|作曲|编曲|制作人|混音|母带|演唱|和声|词|曲|Lyricist|Composer|Arranged by|Produced by)\s*[:：]/i

function plainLines(content: string): MusicLyricLine[] {
  return content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n').map((text, index) => ({ id: `plain-${index}`, timeMs: null, text }))
}

function timestampMs(minutes: string, seconds: string, fraction?: string) {
  const minuteValue = Number(minutes), secondValue = Number(seconds)
  if (!Number.isFinite(minuteValue) || !Number.isFinite(secondValue) || secondValue >= 60) return null
  const fractionValue = fraction ? Number(`0.${fraction}`) * 1000 : 0
  return Math.round((minuteValue * 60 + secondValue) * 1000 + fractionValue)
}

/**
 * 解析网易云音乐 LRC/YRC 内嵌的 JSON 时间轴制作信息行，例如：
 * `{"t":0,"c":[{"tx":"作词: "},{"tx":"AJ Griffiths"}]}`
 */
function parseJsonCreditLine(rawLine: string, order: number, offset: number): (MusicLyricLine & { order: number }) | null {
  const trimmed = rawLine.trim()
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return null
  try {
    const parsed = JSON.parse(trimmed) as { t?: unknown; c?: unknown }
    if (typeof parsed.t !== 'number' || !Number.isFinite(parsed.t) || parsed.t < 0 || !Array.isArray(parsed.c)) return null
    const text = parsed.c
      .map(part => (part && typeof part === 'object' && typeof (part as { tx?: unknown }).tx === 'string' ? (part as { tx: string }).tx : ''))
      .join('')
      .replace(/\s+/g, ' ')
      .trim()
    if (!text) return null
    return {
      id: `lrc-json-${order}`,
      timeMs: Math.max(0, Math.round(parsed.t) + offset),
      text,
      credit: true,
      order
    }
  } catch {
    return null
  }
}

/**
 * 清理同步歌词中的空白时间戳：剔除短促的句末收尾标记与末尾空行，仅将长段空白保留为单条间奏提示。
 */
function normalizeSyncedLines(sortedLines: Array<MusicLyricLine & { order: number }>): MusicLyricLine[] {
  const hasVocalText = sortedLines.some(line => line.text.length > 0)
  if (!hasVocalText) {
    return sortedLines.map(({ order: _order, ...line }) => line)
  }

  const normalized: MusicLyricLine[] = []
  for (let index = 0; index < sortedLines.length; index++) {
    const { order: _order, ...current } = sortedLines[index]!
    if (current.text.length > 0) {
      normalized.push(current)
      continue
    }
    if (normalized.length === 0 || normalized[normalized.length - 1]?.interlude) continue

    let nextVocalTimeMs: number | null = null
    for (let cursor = index + 1; cursor < sortedLines.length; cursor++) {
      if (sortedLines[cursor]!.text.length > 0) {
        nextVocalTimeMs = sortedLines[cursor]!.timeMs
        break
      }
    }
    if (nextVocalTimeMs !== null && current.timeMs !== null && nextVocalTimeMs - current.timeMs >= INTERLUDE_MIN_DURATION_MS) {
      normalized.push({ ...current, interlude: true })
    }
  }
  return normalized
}

export function parseMusicLyrics(source: MusicLyricsSource, content = source.content ?? ''): ParsedMusicLyrics {
  const normalized = content.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  if (!normalized) return { mode: 'plain', lines: [] }
  if (source.format === 'plain') return { mode: 'plain', lines: plainLines(normalized) }

  const offsetMatch = normalized.match(/^\s*\[offset:([+-]?\d+)\]\s*$/im)
  const offset = (offsetMatch ? Number(offsetMatch[1]) : 0) + (source.offsetMs ?? 0)
  const lines: Array<MusicLyricLine & { order: number }> = []
  normalized.split('\n').forEach((rawLine, order) => {
    const jsonLine = parseJsonCreditLine(rawLine, order, offset)
    if (jsonLine) {
      lines.push(jsonLine)
      return
    }
    const timestamps = [...rawLine.matchAll(/\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g)]
    if (!timestamps.length) return
    const text = rawLine.replace(/\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g, '').trim()
    const credit = text.length > 0 && CREDIT_PREFIX_PATTERN.test(text)
    timestamps.forEach((match, index) => {
      const time = timestampMs(match[1]!, match[2]!, match[3])
      if (time === null) return
      lines.push({
        id: `lrc-${order}-${index}`,
        timeMs: Math.max(0, time + offset),
        text,
        ...(credit ? { credit: true } : {}),
        order
      })
    })
  })
  if (!lines.length) return { mode: 'plain', lines: plainLines(normalized) }
  lines.sort((first, second) => (first.timeMs! - second.timeMs!) || first.order - second.order)
  return { mode: 'synced', lines: normalizeSyncedLines(lines) }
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
