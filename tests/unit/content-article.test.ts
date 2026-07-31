import { describe, expect, it } from 'vitest'
import { mapApiContentArticle, type ApiContentArticleDetail, type ApiMediaSource } from '../../app/features/content/api/content-article'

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
})
