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
  it('game: one group per release with its files, cloud-drive links and notes, then cover', () => {
    const groups = buildDownloadManifest(article(
      { kind: 'GAME', developer: '', engine: '', releaseDate: null, releases: [
        { id: 'r1', versionName: '1.0', releaseDate: '2026-07-10T00:00:00Z', notes: ' 修复存档 ', position: 0, packages: [
          { id: 'p1', label: '本体', fileName: 'game-win64.zip', platform: 'WINDOWS', architecture: 'X64', position: 0, source: media('a1', 500) },
          { id: 'p2', label: '', fileName: '20240105145956227-patch.zip', platform: 'OTHER', architecture: 'ANY', position: 1, source: media('a2', 50) }
        ], links: [
          { id: 'l1', label: '百度网盘', platform: 'OTHER', host: 'pan.baidu.com', position: 0, url: null, extractionCode: null },
          { id: 'l2', label: '备用下载', platform: 'ANDROID', host: 'pan.quark.cn', position: 1, url: null, extractionCode: null }
        ] },
        // 老数据：平台记作「其他」、架构记作「不区分」，按文件名推断
        { id: 'r2', versionName: '', releaseDate: null, notes: '', position: 1, packages: [
          { id: 'p3', label: '', fileName: 'Game_MacOS_arm64.dmg', platform: 'OTHER', architecture: 'ANY', position: 0, source: media('a3') }
        ], links: [] },
        // 什么都没有的版本不列
        { id: 'r3', versionName: '0.9', releaseDate: null, notes: '', position: 2, packages: [], links: [] }
      ] },
      media('cov', 20)
    ))
    expect(groups.map(g => g.key)).toEqual(['release-r1', 'release-r2', 'cover'])

    const [first, second] = groups
    expect(first!.labelText).toBe('1.0 · 2026/07/10')
    expect(first!.notes).toBe('修复存档')
    // 版本号在组标题上，文件名去掉老站的上传时间前缀
    expect(first!.resources.map(resource => [resource.assetId, resource.labelText, resource.platform, resource.architecture])).toEqual([
      ['a1', '本体', 'WINDOWS', 'X64'],
      ['a2', 'patch.zip', 'OTHER', 'ANY']
    ])
    // 名称已是网盘名时给域名，自定义名称给网盘名
    expect(first!.links).toEqual([
      { id: 'l1', label: '百度网盘', destination: 'pan.baidu.com', platform: 'OTHER' },
      { id: 'l2', label: '备用下载', destination: '夸克网盘', platform: 'ANDROID' }
    ])

    expect(second!.labelText).toBeUndefined()
    expect(second!.links).toBeUndefined()
    expect(second!.resources[0]).toMatchObject({ labelText: 'Game_MacOS_arm64.dmg', platform: 'MACOS', architecture: 'ARM64' })
    expect(groups[2]!.resources[0]!.assetId).toBe('cov')
  })

  it('game: a release with only cloud-drive links still gets a download entry', () => {
    const groups = buildDownloadManifest(article({ kind: 'GAME', developer: '', engine: '', releaseDate: null, releases: [
      { id: 'r1', versionName: '', releaseDate: null, notes: '', position: 0, packages: [],
        links: [{ id: 'l1', label: '网盘', platform: 'OTHER', host: 'pan.baidu.com', position: 0, url: null, extractionCode: null }] }
    ] }))

    expect(groups).toEqual([{ key: 'release-r1', labelKey: 'download.groups.archive', resources: [], links: [
      { id: 'l1', label: '网盘', destination: '百度网盘', platform: 'OTHER' }
    ] }])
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

  it('literature: hides downloads when no chapters exist', () => {
    expect(buildDownloadManifest(article({ kind: 'LITERATURE', wordCount: 100, readingMinutes: 5, chapters: [] }, media('cov')))).toEqual([])
    expect(buildDownloadManifest(article({ kind: 'LITERATURE', wordCount: 100, readingMinutes: 5, chapters: [] }))).toEqual([])
  })

  it('literature: offers three real export formats before optional cover downloads', () => {
    const groups = buildDownloadManifest(article({ kind: 'LITERATURE', wordCount: 100, readingMinutes: 5,
      chapters: [{ id: '7', position: 0, title: '第一章', wordCount: 100, publishedAt: null }]
    }, media('cov')))
    expect(groups.map(group => group.key)).toEqual(['ebook', 'cover'])
    expect(groups[0]!.resources.map(resource => resource.ebook)).toEqual([
      { articleId: '1', format: 'EPUB' }, { articleId: '1', format: 'TXT' }, { articleId: '1', format: 'MOBI' }
    ])
    expect(groups[0]!.resources.every(resource => resource.assetId === undefined)).toBe(true)
  })
})
