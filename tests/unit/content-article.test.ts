import { describe, expect, it } from 'vitest'
import { mapApiContentArticle, type ApiContentArticleDetail, type ApiMediaSource } from '../../app/features/content/api/content-article'

const archive = (id: number, url: string): ApiMediaSource => ({ id, url, mimeType: 'application/zip', byteSize: 10, durationMs: null, width: null, height: null })

const video = (id: number, url: string): ApiMediaSource => ({
  id, url, mimeType: 'video/mp4', byteSize: 100, durationMs: 1000, width: 1920, height: 1080
})

function base(content: ApiContentArticleDetail['content']): ApiContentArticleDetail {
  return {
    id: 1, authorId: 2, type: content.kind, status: 'PUBLISHED', visibility: 'PUBLIC', slug: 'article', title: 'Article',
    summary: null, bodyHtml: '<p>Body</p>', rating: 'GENERAL', publishedAt: '2026-07-18T12:00:00Z', updatedAt: '2026-07-18T12:00:00Z', version: 3,
    tags: ['tag'], cover: null, author: null, stats: { views: 1, likes: 2, comments: 3, favorites: 4 }, content
  }
}

describe('content article mapper', () => {
  it('keeps multiple video episodes ordered and subtitles scoped to their episode', () => {
    const detail = mapApiContentArticle(base({
      kind: 'VIDEO',
      episodes: [
        { id: 12, title: 'Episode 2', position: 1, preview: false, source: video(102, 'https://cdn.example/2.mp4'), poster: null, subtitles: [] },
        { id: 11, title: 'Episode 1', position: 0, preview: false, source: video(101, 'https://cdn.example/1.mp4'), poster: null, subtitles: [
          { id: 21, languageTag: 'zh-CN', label: null, format: 'VTT', defaultSubtitle: true, position: 0, source: { ...video(103, 'https://cdn.example/1.vtt'), mimeType: 'text/vtt' } }
        ] }
      ]
    }))

    expect(detail.content.kind).toBe('VIDEO')
    if (detail.content.kind !== 'VIDEO') throw new Error('unexpected content')
    expect(detail.content.episodes.map(episode => episode.id)).toEqual(['11', '12'])
    expect(detail.content.episodes[0]?.subtitles[0]).toMatchObject({ languageTag: 'zh-CN', label: 'zh-CN' })
  })

  it('keeps lyrics attached to the correct music track', () => {
    const detail = mapApiContentArticle(base({
      kind: 'MUSIC', albumTitle: 'Album', albumArtist: 'Artist', releaseDate: null,
      tracks: [
        { id: 31, title: 'Track 1', artist: null, discNumber: 1, trackNumber: 1, position: 0, source: { ...video(201, 'https://cdn.example/1.flac'), mimeType: 'audio/flac' }, cover: null,
          lyrics: [{ id: 41, languageTag: 'zh-CN', format: 'LRC', contentText: '[00:00]Lyrics', source: null, offsetMs: 0, defaultLyrics: true }] },
        { id: 32, title: 'Track 2', artist: null, discNumber: 1, trackNumber: 2, position: 1, source: { ...video(202, 'https://cdn.example/2.flac'), mimeType: 'audio/flac' }, cover: null, lyrics: [] }
      ]
    }))

    if (detail.content.kind !== 'MUSIC') throw new Error('unexpected content')
    expect(detail.content.tracks[0]?.lyrics).toHaveLength(1)
    expect(detail.content.tracks[1]?.lyrics).toHaveLength(0)
  })

  it('rejects mismatched article and typed content', () => {
    const payload = base({ kind: 'LITERATURE', wordCount: 10, readingMinutes: 1 })
    payload.type = 'VIDEO'
    expect(() => mapApiContentArticle(payload)).toThrow('文章类型与内容结构不一致')
  })

  it('rejects unsafe required media URLs', () => {
    expect(() => mapApiContentArticle(base({
      kind: 'VIDEO', episodes: [{ id: 1, title: 'Episode', position: 0, preview: false, source: video(1, 'javascript:alert(1)'), poster: null, subtitles: [] }]
    }))).toThrow('内容媒体地址无效')
  })

  it('complete views tolerate new children without ids and files that are no longer available', () => {
    const unavailable: ApiMediaSource = { id: 105, url: null, mimeType: null, byteSize: 0, durationMs: null, width: null, height: null }
    const payload = base({
      kind: 'VIDEO',
      episodes: [
        { id: 11, title: 'Episode 1', position: 0, preview: false, source: unavailable, poster: null, subtitles: [] },
        { id: null, title: 'New episode', position: 1, preview: false, source: video(106, 'https://cdn.example/new.mp4'), poster: null, subtitles: [] }
      ]
    } as unknown as ApiContentArticleDetail['content'])

    expect(() => mapApiContentArticle(payload)).toThrow('内容媒体地址无效')
    const detail = mapApiContentArticle(payload, { complete: true })

    if (detail.content.kind !== 'VIDEO') throw new Error('unexpected content')
    expect(detail.content.episodes.map(episode => [episode.id, episode.source.id, episode.source.url])).toEqual([
      ['11', '105', ''], ['', '106', 'https://cdn.example/new.mp4']
    ])
    expect(detail.content.episodes[0]!.source.mimeType).toBe('')
  })

  it('complete views keep chapter bodies held by a revision and game files that are unavailable', () => {
    const novel = mapApiContentArticle(base({
      kind: 'LITERATURE', wordCount: 3, readingMinutes: 1,
      chapters: [
        { id: 7, title: '第一章', position: 0, wordCount: 1, publishedAt: '2026-09-01T00:00:00Z' },
        { id: null, title: '第二章', position: 1, wordCount: 2, publishedAt: null, bodyHtml: '<p>新的一章</p>' }
      ]
    }), { complete: true })
    if (novel.content.kind !== 'LITERATURE') throw new Error('unexpected content')
    expect(novel.content.chapters).toEqual([
      { id: '7', title: '第一章', position: 0, wordCount: 1, publishedAt: '2026-09-01T00:00:00Z' },
      { id: '', title: '第二章', position: 1, wordCount: 2, publishedAt: null, bodyHtml: '<p>新的一章</p>' }
    ])

    const game = mapApiContentArticle(base({
      kind: 'GAME', developer: null, engine: null, releaseDate: null,
      releases: [{ id: 11, versionName: null, releaseDate: null, notes: null, position: 0, links: [], packages: [
        { id: 21, label: '本体', fileName: '', platform: 'WINDOWS', architecture: 'X64', position: 0, source: { ...archive(201, ''), url: null } }
      ] }]
    }), { complete: true })
    if (game.content.kind !== 'GAME') throw new Error('unexpected content')
    expect(game.content.releases[0]!.packages).toEqual([expect.objectContaining({ id: '21', source: expect.objectContaining({ id: '201', url: '' }) })])
  })

  it('maps game releases: orders releases and items, keeps upload names and skips files without a usable address', () => {
    const payload: ApiContentArticleDetail = {
      id: 1, authorId: 2, type: 'GAME', status: 'PUBLISHED', visibility: 'PUBLIC', slug: null, title: 'Game',
      summary: null, bodyHtml: '', rating: 'GENERAL', publishedAt: null, updatedAt: '2026-09-01T00:00:00Z', version: 1,
      tags: [], cover: null, author: null, stats: { views: 0, likes: 0, comments: 0, favorites: 0 },
      content: {
        kind: 'GAME', developer: null, engine: null, releaseDate: null,
        releases: [
          { id: 12, versionName: '2.0', releaseDate: null, notes: null, position: 1, packages: [], links: [] },
          {
            id: 11, versionName: null, releaseDate: '2026-08-01', notes: '首发', position: 0,
            packages: [
              { id: 22, label: null, fileName: 'bad.zip', platform: 'WINDOWS', architecture: 'X64', position: 1, source: archive(202, 'javascript:alert(1)') },
              { id: 21, label: '本体', fileName: 'Game-Win64.zip', platform: 'SWITCH', architecture: 'MIPS', position: 0, source: archive(201, '/api/content/media-assets/201/content') }
            ],
            links: [{ id: 31, label: '百度网盘', platform: 'ANDROID', host: 'pan.baidu.com', position: 0, url: null, extractionCode: null }]
          }
        ]
      }
    }

    const detail = mapApiContentArticle(payload)

    if (detail.content.kind !== 'GAME') throw new Error('unexpected content')
    expect(detail.content.releases.map(release => [release.id, release.versionName])).toEqual([['11', ''], ['12', '2.0']])
    expect(detail.content.releases[0]!.packages).toEqual([expect.objectContaining({
      id: '21', label: '本体', fileName: 'Game-Win64.zip', platform: 'OTHER', architecture: 'ANY'
    })])
    expect(detail.content.releases[0]!.links).toEqual([
      { id: '31', label: '百度网盘', platform: 'ANDROID', host: 'pan.baidu.com', position: 0, url: null, extractionCode: null }
    ])
  })
})
