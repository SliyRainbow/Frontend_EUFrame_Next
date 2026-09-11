import { buildDownloadManifest } from '../../app/features/content/presentation/content-download-manifest'
import type { ArticleTypedContent, ContentArticleDetail, MediaSource } from '../../app/features/content/model/content-article'

function media(id: string, byteSize = 100): MediaSource {
  return { id, url: `https://cdn.test/${id}`, mimeType: 'application/octet-stream', byteSize, durationMs: null, width: null, height: null }
}

function article(content: ArticleTypedContent, cover: MediaSource | null = null): ContentArticleDetail {
  return {
    id: '1', authorId: '9', type: content.kind, status: 'PUBLISHED', visibility: 'PUBLIC', slug: null,
    title: 'T', summary: '', bodyHtml: '', rating: 'GENERAL', publishedAt: null, updatedAt: '2026-01-01',
    version: 1, tags: [], taxonomy: [], cover, author: null,
    stats: { views: 0, likes: 0, comments: 0, favorites: 0 }, content
  }
}

describe('buildDownloadManifest', () => {
  it('game: archives first (platform · version label) then cover', () => {
    const groups = buildDownloadManifest(article(
      { kind: 'GAME', developer: '', engine: '', releaseDate: null, packages: [
        { id: 'p1', platform: 'WINDOWS', architecture: 'X64', versionName: '1.0', position: 0, source: media('a1', 500) }
      ] },
      media('cov', 20)
    ))
    expect(groups.map(g => g.key)).toEqual(['archive', 'cover'])
    expect(groups[0]!.resources[0]!.assetId).toBe('a1')
    expect(groups[0]!.resources[0]!.labelText).toBe('WINDOWS · v1.0')
    expect(groups[1]!.resources[0]!.assetId).toBe('cov')
  })

  it('video: video files first, then cover, subtitle, poster; episode titles become labels', () => {
    const groups = buildDownloadManifest(article({
      kind: 'VIDEO', episodes: [
        { id: 'e1', title: '第一集', position: 1, preview: false, source: media('v1', 900), poster: media('po1', 30),
          subtitles: [{ id: 's1', languageTag: 'zh', label: '中文', format: 'VTT', defaultSubtitle: true, source: media('sub1', 5) }] }
      ]
    }, media('cov')))
    expect(groups.map(g => g.key)).toEqual(['video', 'subtitle', 'poster', 'cover'])
    expect(groups[0]!.resources[0]!.labelText).toBe('第一集')
    expect(groups.find(g => g.key === 'subtitle')!.resources[0]!.labelText).toBe('中文')
  })

  it('music: audio first, then cover and only lyrics that have a file source', () => {
    const groups = buildDownloadManifest(article({
      kind: 'MUSIC', albumTitle: 'A', albumArtist: 'X', releaseDate: null, tracks: [
        { id: 't1', title: 'Song', artist: 'X', discNumber: 1, trackNumber: 1, position: 1, source: media('au1', 4000), cover: null,
          lyrics: [
            { id: 'l1', languageTag: 'zh', format: 'LRC', contentText: null, source: media('ly1', 8), offsetMs: 0, defaultLyrics: true },
            { id: 'l2', languageTag: 'en', format: 'PLAIN', contentText: 'inline only', source: null, offsetMs: 0, defaultLyrics: false }
          ] }
      ]
    }))
    expect(groups.map(g => g.key)).toEqual(['audio', 'lyrics'])
    expect(groups[0]!.resources[0]!.labelText).toBe('Song')
    const lyrics = groups.find(g => g.key === 'lyrics')!
    expect(lyrics.resources).toHaveLength(1)
    expect(lyrics.resources[0]!.assetId).toBe('ly1')
  })

  it('gallery: each image, then cover', () => {
    const groups = buildDownloadManifest(article({
      kind: 'GALLERY', layoutStyle: 'GRID', images: [
        { id: 'i1', position: 1, title: '插画', caption: '', altText: '', source: media('img1', 300), thumbnail: null }
      ]
    }, media('cov')))
    expect(groups.map(g => g.key)).toEqual(['image', 'cover'])
    expect(groups[0]!.resources[0]!.labelText).toBe('插画')
  })

  it('literature: nothing downloadable in P0 (novel export is backend P1)', () => {
    expect(buildDownloadManifest(article({ kind: 'LITERATURE', wordCount: 100, readingMinutes: 5 }, media('cov')))).toEqual([])
    expect(buildDownloadManifest(article({ kind: 'LITERATURE', wordCount: 100, readingMinutes: 5 }))).toEqual([])
  })
})
