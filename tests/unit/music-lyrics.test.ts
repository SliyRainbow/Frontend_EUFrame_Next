import { describe, expect, it, vi } from 'vitest'
import { findCurrentLyricIndex, parseMusicLyrics } from '../../app/features/content/model/musicLyrics'
import { fetchMusicLyrics } from '../../app/features/media/api/files'
import { safeMediaTextUrl } from '../../app/utils/mediaFile'

describe('music lyrics utilities', () => {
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

  it('parses NetEase JSON credit headers and strips short phrase-end blanks while keeping long interludes', () => {
    const content = [
      '{"t":0,"c":[{"tx":"作词: "},{"tx":"AJ Griffiths"}]}',
      '{"t":1000,"c":[{"tx":"作曲: "},{"tx":"AJ Griffiths"}]}',
      '[00:12.546]Hello world',
      '[00:23.468]',
      '[00:56.124]There is a virus in the afterglow',
      '[01:27.874]',
      '[01:28.125]I am just a program',
      '[05:38.000]'
    ].join('\n')
    const parsed = parseMusicLyrics({ format: 'lrc', content })
    expect(parsed.mode).toBe('synced')
    expect(parsed.lines.map(line => ({
      timeMs: line.timeMs,
      text: line.text,
      credit: Boolean(line.credit),
      interlude: Boolean(line.interlude)
    }))).toEqual([
      { timeMs: 0, text: '作词: AJ Griffiths', credit: true, interlude: false },
      { timeMs: 1000, text: '作曲: AJ Griffiths', credit: true, interlude: false },
      { timeMs: 12546, text: 'Hello world', credit: false, interlude: false },
      { timeMs: 23468, text: '', credit: false, interlude: true },
      { timeMs: 56124, text: 'There is a virus in the afterglow', credit: false, interlude: false },
      { timeMs: 88125, text: 'I am just a program', credit: false, interlude: false }
    ])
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
    expect(safeMediaTextUrl('/lyrics/a.lrc', 'https://app.example/music/1')).toBe('https://app.example/lyrics/a.lrc')
    expect(safeMediaTextUrl('https://cdn.example/a.lrc', 'https://app.example/')).toBe('https://cdn.example/a.lrc')
    expect(safeMediaTextUrl('javascript:alert(1)', 'https://app.example/')).toBe('')
    expect(safeMediaTextUrl('http://cdn.example/a.lrc', 'https://app.example/')).toBe('')
  })

  it('loads UTF-8 lyric text and revalidates each request, including no-store responses', async () => {
    const fetcher = vi.fn(async () => new Response('\uFEFF[00:01]Line', { status: 200 }))
    await expect(fetchMusicLyrics('/lyrics/a.lrc', { fetcher: fetcher as typeof fetch, locationHref: 'https://app.example/' })).resolves.toBe('[00:01]Line')
    await fetchMusicLyrics('/lyrics/a.lrc', { fetcher: fetcher as typeof fetch, locationHref: 'https://app.example/' })
    expect(fetcher).toHaveBeenCalledTimes(2)
    // 站内的歌词要鉴权，旧站上传的还会跳到媒体网关：带上 cookie
    expect(fetcher).toHaveBeenCalledWith('https://app.example/lyrics/a.lrc', expect.objectContaining({ credentials: 'include' }))
  })

  it('does not send the site cookies to lyrics hosted elsewhere', async () => {
    const fetcher = vi.fn(async () => new Response('[00:01]Line', { status: 200 }))
    await fetchMusicLyrics('https://cdn.example/elsewhere.lrc', { fetcher: fetcher as typeof fetch, locationHref: 'https://app.example/' })
    expect(fetcher).toHaveBeenCalledWith('https://cdn.example/elsewhere.lrc', expect.objectContaining({ credentials: 'omit' }))
  })

  it('does not reuse lyrics from a previous request or authorization context', async () => {
    const allowed = vi.fn(async () => new Response('private', { headers: { 'cache-control': 'no-store' } }))
    const forbidden = vi.fn(async () => new Response(null, { status: 403 }))
    const url = 'https://app.example/lyrics/private.lrc'
    await expect(fetchMusicLyrics(url, { fetcher: allowed })).resolves.toBe('private')
    await expect(fetchMusicLyrics(url, { fetcher: forbidden })).rejects.toMatchObject({ reason: 'unavailable' })
    expect(forbidden).toHaveBeenCalledOnce()
  })
})
