import { describe, expect, it, vi } from 'vitest'
import { fetchMusicLyrics, findCurrentLyricIndex, parseMusicLyrics, resetMusicLyricsCache, safeLyricsUrl } from '../../app/utils/music-lyrics'

describe('music lyrics utilities', () => {
  beforeEach(() => resetMusicLyricsCache())

  it('preserves plain text lines as text', () => {
    const parsed = parseMusicLyrics({ format: 'plain', content: 'first\n<script>alert(1)</script>' })
    expect(parsed.mode).toBe('plain')
    expect(parsed.lines.map(line => line.text)).toEqual(['first', '<script>alert(1)</script>'])
  })

  it('parses LRC timestamps, multiple tags, metadata and offset', () => {
    const parsed = parseMusicLyrics({ format: 'lrc', content: '[ar:Artist]\n[offset:+500]\n[00:01][00:02.50]Line A\n[01:03.125]Line B' })
    expect(parsed.mode).toBe('synced')
    expect(parsed.lines.map(line => [line.timeMs, line.text])).toEqual([[1500, 'Line A'], [3000, 'Line A'], [63625, 'Line B']])
  })

  it('falls back to plain text when LRC has no valid timed lines', () => {
    const parsed = parseMusicLyrics({ format: 'lrc', content: '[ar:Artist]\nJust a line' })
    expect(parsed.mode).toBe('plain')
    expect(parsed.lines.some(line => line.text === 'Just a line')).toBe(true)
  })

  it('finds the active timed line with boundary handling', () => {
    const lines = parseMusicLyrics({ format: 'lrc', content: '[00:01]A\n[00:03]B\n[00:05]C' }).lines
    expect(findCurrentLyricIndex(lines, 500)).toBe(-1)
    expect(findCurrentLyricIndex(lines, 1000)).toBe(0)
    expect(findCurrentLyricIndex(lines, 4999)).toBe(1)
    expect(findCurrentLyricIndex(lines, 9000)).toBe(2)
  })

  it('accepts same-origin or HTTPS URLs and rejects unsafe schemes', () => {
    expect(safeLyricsUrl('/lyrics/a.lrc', 'https://app.example/music/1')).toBe('https://app.example/lyrics/a.lrc')
    expect(safeLyricsUrl('https://cdn.example/a.lrc', 'https://app.example/')).toBe('https://cdn.example/a.lrc')
    expect(safeLyricsUrl('javascript:alert(1)', 'https://app.example/')).toBe('')
    expect(safeLyricsUrl('http://cdn.example/a.lrc', 'https://app.example/')).toBe('')
  })

  it('loads UTF-8 lyric text and caches successful requests', async () => {
    const fetcher = vi.fn(async () => new Response('\uFEFF[00:01]Line', { status: 200 }))
    await expect(fetchMusicLyrics('/lyrics/a.lrc', { fetcher: fetcher as typeof fetch, locationHref: 'https://app.example/' })).resolves.toBe('[00:01]Line')
    await fetchMusicLyrics('/lyrics/a.lrc', { fetcher: fetcher as typeof fetch, locationHref: 'https://app.example/' })
    expect(fetcher).toHaveBeenCalledTimes(1)
    // 站内的歌词要鉴权，旧站上传的还会跳到媒体网关：带上 cookie
    expect(fetcher).toHaveBeenCalledWith('https://app.example/lyrics/a.lrc', expect.objectContaining({ credentials: 'include' }))
  })

  it('does not send the site cookies to lyrics hosted elsewhere', async () => {
    const fetcher = vi.fn(async () => new Response('[00:01]Line', { status: 200 }))
    await fetchMusicLyrics('https://cdn.example/elsewhere.lrc', { fetcher: fetcher as typeof fetch, locationHref: 'https://app.example/' })
    expect(fetcher).toHaveBeenCalledWith('https://cdn.example/elsewhere.lrc', expect.objectContaining({ credentials: 'omit' }))
  })

  it('evicts the oldest entries so the module-level cache cannot grow without bound', async () => {
    const fetcher = vi.fn(async () => new Response('[00:01]Line', { status: 200 }))
    const load = (name: string) => fetchMusicLyrics(`/lyrics/${name}.lrc`, { fetcher: fetcher as typeof fetch, locationHref: 'https://app.example/' })

    // 上限 32：灌入 33 首后，最早的一首必须已被淘汰。
    for (let index = 0; index < 33; index += 1) await load(`track-${index}`)
    expect(fetcher).toHaveBeenCalledTimes(33)

    // 最新一首仍命中缓存，不产生新请求。
    await load('track-32')
    expect(fetcher).toHaveBeenCalledTimes(33)

    // 最早一首已被淘汰，需要重新请求。
    await load('track-0')
    expect(fetcher).toHaveBeenCalledTimes(34)
  })
})
