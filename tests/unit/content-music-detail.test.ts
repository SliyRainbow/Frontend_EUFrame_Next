import { describe, expect, it } from 'vitest'
import type { ContentArticleDetail, MediaSource } from '../../app/features/content/model/article'
import { mapContentArticleToMusicDetail } from '../../app/features/content/presentation/musicDetail'

const media = (id: string, url: string, mimeType: string, durationMs: number | null = null): MediaSource => ({
  id, url, mimeType, durationMs, byteSize: 100, width: null, height: null
})

function article(): ContentArticleDetail {
  return {
    id: '9007199254740997', authorId: '9007199254740998', type: 'MUSIC', status: 'PUBLISHED', visibility: 'PUBLIC',
    title: 'Structured Album', summary: 'Summary', bodyHtml: '<p>Article body</p>', rating: 'GENERAL',
    publishedAt: '2026-07-19T01:02:03Z', updatedAt: '2026-07-19T01:02:03Z', version: 1, tags: ['ost'], taxonomy: [],
    cover: media('cover', 'https://cdn.example/album.webp', 'image/webp'),
    author: { id: '9007199254740998', displayName: 'Composer', avatarUrl: 'https://cdn.example/avatar.webp' },
    stats: { views: 12000, likes: 8, comments: 3, favorites: 2 },
    content: {
      kind: 'MUSIC', albumTitle: 'Album', albumArtist: 'Artist', releaseDate: '2026-07-19', tracks: [
        {
          id: 'track-1', title: 'Opening', artist: 'Singer', discNumber: 1, trackNumber: 1, position: 0,
          source: media('audio-1', 'https://cdn.example/opening.flac', 'audio/flac', 185000), cover: null,
          lyrics: [
            { id: 'empty-default', languageTag: 'en', format: 'PLAIN', contentText: '   ', source: null, offsetMs: 0, defaultLyrics: true },
            { id: 'lrc', languageTag: 'zh-CN', format: 'LRC', contentText: '[00:00]开始', source: null, offsetMs: 120, defaultLyrics: false }
          ]
        },
        {
          id: 'track-2', title: 'Ending', artist: '', discNumber: 1, trackNumber: 2, position: 1,
          source: media('audio-2', 'https://cdn.example/ending.mp3', 'audio/mpeg', 65000),
          cover: media('track-cover', 'https://cdn.example/ending.webp', 'image/webp'),
          lyrics: [{ id: 'plain', languageTag: 'zh-CN', format: 'PLAIN', contentText: '纯文本歌词', source: null, offsetMs: 0, defaultLyrics: true }]
        }
      ]
    }
  }
}

describe('Content MUSIC presentation mapper', () => {
  it('maps structured tracks, per-track lyrics and article metadata', () => {
    const detail = mapContentArticleToMusicDetail(article())

    expect(detail.id).toBe('9007199254740997')
    expect(detail).toMatchObject({ title: 'Structured Album', artist: 'Artist', album: 'Album', releaseDate: '2026-07-19', publishedAt: '2026/07/19', views: '1.2万', summary: 'Summary', description: '<p>Article body</p>' })
    expect(detail.audioSources).toEqual([
      expect.objectContaining({ id: 'track-1', title: 'Opening', artist: 'Singer', duration: '03:05', sourceUrl: 'https://cdn.example/opening.flac' }),
      expect.objectContaining({ id: 'track-2', title: 'Ending', coverUrl: 'https://cdn.example/ending.webp', duration: '01:05', sourceUrl: 'https://cdn.example/ending.mp3' })
    ])
    expect(detail.lyricsByTrackId).toEqual({
      'track-1': { format: 'lrc', content: '[00:00]开始', offsetMs: 120 },
      'track-2': { format: 'plain', content: '纯文本歌词' }
    })
    expect(detail.lyrics).toEqual(detail.lyricsByTrackId['track-1'])
    expect(detail.actions.map(action => action.key)).toEqual(['like', 'favorite', 'comment', 'share', 'download'])
  })

  it('leaves an unknown track duration empty instead of 00:00', () => {
    const value = article()
    if (value.content.kind !== 'MUSIC') throw new Error('fixture')
    // 老站迁来的曲目没记时长
    value.content.tracks[1]!.source.durationMs = null

    expect(mapContentArticleToMusicDetail(value).audioSources.map(source => source.duration)).toEqual(['03:05', ''])
  })

  it('rejects a non-music article', () => {
    const value = article()
    value.type = 'VIDEO'
    expect(() => mapContentArticleToMusicDetail(value)).toThrow('内容不是音乐文章')
  })
})
