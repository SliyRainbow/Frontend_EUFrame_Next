import { describe, expect, it } from 'vitest'
import { mapContentArticleToGameDetail } from '../../app/features/content/presentation/gameDetail'
import type { ContentArticleDetail, GameRelease } from '../../app/features/content/model/article'

function release(overrides: Partial<GameRelease> = {}): GameRelease {
  return { id: 'r1', versionName: '1.2', releaseDate: '2026-08-05', notes: '修复存档', position: 0, packages: [], links: [], ...overrides }
}

function article(releases: GameRelease[]): ContentArticleDetail {
  return {
    id: '51', authorId: '7', type: 'GAME', status: 'PUBLISHED', visibility: 'PUBLIC',
    title: 'A Great Game', summary: 'Adventure', bodyHtml: '<p>About the game</p>', rating: 'GENERAL',
    publishedAt: '2026-08-07T08:00:00Z', updatedAt: '2026-08-08T09:00:00Z', version: 3, tags: ['Adventure'], taxonomy: [],
    cover: { id: 'c', url: '/cover.jpg', mimeType: 'image/jpeg', byteSize: 10, durationMs: null, width: 1280, height: 720 },
    author: { id: '7', displayName: 'Publisher', avatarUrl: '/avatar.jpg' },
    stats: { views: 1200, likes: 36, comments: 8, favorites: 17 },
    content: { kind: 'GAME', developer: 'Studio', engine: 'Godot', releaseDate: '2026-08-01', releases }
  }
}

const packages: GameRelease['packages'] = [
  { id: 'p1', label: '', fileName: '20240105145956227-MyGame-Win64.zip', platform: 'OTHER', architecture: 'ANY', position: 0, source: { id: 's1', url: '/api/v1/media/s1/content', mimeType: 'application/zip', byteSize: 1048576, durationMs: null, width: null, height: null } },
  { id: 'p2', label: '安卓版', fileName: 'game.apk', platform: 'ANDROID', architecture: 'ARM64', position: 1, source: { id: 's2', url: 'https://cdn.example.com/objects/7f3a', mimeType: 'application/vnd.android.package-archive', byteSize: 512, durationMs: null, width: null, height: null } }
]

const link: GameRelease['links'][number] = { id: 'l1', label: '百度网盘', platform: 'WINDOWS', host: 'pan.baidu.com', position: 0, url: null, extractionCode: null }

describe('game detail presentation', () => {
  it('maps game metadata and groups downloads by release', () => {
    const result = mapContentArticleToGameDetail(article([release({ packages, links: [link] })]))
    expect(result).toMatchObject({
      id: '51', title: 'A Great Game', developer: 'Studio', engine: 'Godot', releaseDate: '2026/08/01',
      commentCount: 8, author: { id: '7', nickname: 'Publisher' }
    })
    expect(result.releases).toEqual([expect.objectContaining({
      id: 'r1', versionName: '1.2', releaseDate: '2026/08/05', notes: '修复存档',
      links: [{ id: 'l1', label: '百度网盘', platform: 'WINDOWS', host: 'pan.baidu.com' }]
    })])
    expect(result.releases[0]!.packages).toEqual([
      expect.objectContaining({ id: 'p1', assetId: 's1', label: '', platform: 'OTHER', architecture: 'ANY', fileName: '20240105145956227-MyGame-Win64.zip', byteSize: 1048576 }),
      expect.objectContaining({ id: 'p2', assetId: 's2', label: '安卓版', platform: 'ANDROID', architecture: 'ARM64', fileName: 'game.apk' })
    ])
    expect(result.actions.map(action => action.key)).toEqual(['like', 'favorite', 'comment', 'share', 'download'])
  })

  it('preserves unspecified platform and architecture for files hosted on a platform-named domain', () => {
    const stored = [{ ...packages[0]!, fileName: '主程序.zip', source: { ...packages[0]!.source, url: 'https://game.blob.core.windows.net/win64/x.zip' } }]
    const [item] = mapContentArticleToGameDetail(article([release({ packages: stored })])).releases[0]!.packages
    expect(item).toMatchObject({ platform: 'OTHER', architecture: 'ANY' })
  })

  it('keeps what the author chose instead of guessing from the file name', () => {
    const chosen = [{ ...packages[0]!, platform: 'LINUX' as const, architecture: 'ARM' as const }]
    const [item] = mapContentArticleToGameDetail(article([release({ packages: chosen })])).releases[0]!.packages
    expect(item).toMatchObject({ platform: 'LINUX', architecture: 'ARM' })
  })

  it('hides releases without downloads and still offers the download action when only links exist', () => {
    const result = mapContentArticleToGameDetail(article([
      release({ id: 'empty', versionName: '0.9' }),
      release({ id: 'links', versionName: '', links: [link] })
    ]))
    expect(result.releases.map(item => item.id)).toEqual(['links'])
    // 下载只在操作栏的弹窗里：网盘链接也在那里获取，所以只有链接的游戏同样要有下载按钮
    expect(result.actions.map(action => action.key)).toEqual(['like', 'favorite', 'comment', 'share', 'download'])
    // 封面照旧作为附属项排在最后：主资源是网盘链接，不算「只给一张封面」
    expect(result.downloadGroups?.map(group => [group.key, group.resources.length, group.links?.length])).toEqual([
      ['release-links', 0, 1],
      ['cover', 1, undefined]
    ])
  })

  it('does not expose a download action when no resource exists', () => {
    const result = mapContentArticleToGameDetail(article([]))
    expect(result.releases).toEqual([])
    expect(result.actions.map(action => action.key)).toEqual(['like', 'favorite', 'comment', 'share'])
  })

  it('rejects non-game content explicitly', () => {
    const source = article([])
    expect(() => mapContentArticleToGameDetail({ ...source, type: 'VIDEO' } as ContentArticleDetail)).toThrow('内容不是游戏资源')
  })

  it('passes native instructions and disclosures through unchanged', () => {
    const bodyHtml = '<details><summary>Installation</summary><div data-details-body=""><p>Instructions</p></div></details>'
    expect(mapContentArticleToGameDetail({ ...article([release({ packages })]), bodyHtml }).bodyHtml).toBe(bodyHtml)
  })

  it('orders showcase trailers first, followed by the authored cover and deduplicated screenshots', () => {
    const source = article([release({ packages })])
    if (source.content.kind !== 'GAME') throw new Error('Unexpected fixture')
    source.content.media = [
      { position: 2, label: 'Trailer', source: { id: 'm2', url: '/api/v1/media/302/content', mimeType: 'video/mp4', byteSize: 100, durationMs: 20000, width: 1920, height: 1080 } },
      { position: 0, label: 'Screenshot', source: { id: 'm1', url: '/api/v1/media/301/content', mimeType: 'image/png', byteSize: 10, durationMs: null, width: 1920, height: 1080 } }
    ]
    const detail = mapContentArticleToGameDetail(source)
    expect(detail.coverUrl).toBe('/cover.jpg')
    expect(detail.media.map(item => [item.kind, item.assetId, item.label, item.isCover ?? false])).toEqual([
      ['video', 'm2', 'Trailer', false],
      ['image', 'c', '', true],
      ['image', 'm1', 'Screenshot', false]
    ])
    expect(detail.media[0]?.posterUrl).toBe('/cover.jpg')

    // 若宣传截图已包含主封面同源资产，则原地保留、不重复追加第二张封面
    source.content.media.unshift({
      position: -1,
      label: '主视觉',
      source: { id: 'c', url: '/cover.jpg', mimeType: 'image/jpeg', byteSize: 10, durationMs: null, width: 1280, height: 720 }
    })
    const deduplicated = mapContentArticleToGameDetail(source)
    expect(deduplicated.media.map(item => [item.kind, item.assetId, item.isCover ?? false])).toEqual([
      ['video', 'm2', false],
      ['image', 'c', true],
      ['image', 'm1', false]
    ])
  })

  it('shows only the cover without promotional media and leaves the body illustrations in place', () => {
    // 正文配图常跟着文字说明，不抽进图集
    const source = article([])
    source.bodyHtml = '<p>开始界面</p><p><img src="/api/v1/media/301/content" alt="Visible"></p><p>可以自己捏马</p>'
    const result = mapContentArticleToGameDetail(source)
    expect(result.coverUrl).toBe('/cover.jpg')
    expect(result.bodyHtml).toBe(source.bodyHtml)
  })

  it('does not turn promotional media into a cover when the authored cover is absent', () => {
    const source = article([])
    if (source.content.kind !== 'GAME') throw new Error('Unexpected fixture')
    source.content.media = [{ position: 0, label: '', source: { id: '301', url: '/shot.png', mimeType: 'image/png', byteSize: 10, durationMs: null, width: null, height: null } }]
    expect(mapContentArticleToGameDetail({ ...source, cover: null }).coverUrl).toBe('')
  })

  it('preserves the author’s image section even when promotional assets use the same images', () => {
    const source = article([])
    if (source.content.kind !== 'GAME') throw new Error('Unexpected fixture')
    source.content.media = [301, 302].map((id, position) => ({ position, label: '', source: { id: String(id), url: `/api/v1/media/${id}/content`, mimeType: 'image/png', byteSize: 10, durationMs: null, width: 1920, height: 1080 } }))
    source.bodyHtml = '<h2>介绍</h2><p>一款冒险游戏</p><p><img src="/api/v1/media/303/content" alt="插图"></p>'
      + '<h2>图片</h2><p><img src="/api/v1/media/301/content"></p><p><img src="/api/v1/media/302/content"></p>'
    const result = mapContentArticleToGameDetail(source)
    expect(result.coverUrl).toBe('/cover.jpg')
    expect(result.bodyHtml).toBe(source.bodyHtml)
  })

  it('preserves a cover repeated in the author’s text', () => {
    const source = article([])
    source.cover = { ...source.cover!, id: '301', url: '/api/v1/media/301/content' }
    source.bodyHtml = '<p><img src="/api/v1/media/301/content"></p><p>正文</p><p><img src="/api/v1/media/306/content"></p>'
    const result = mapContentArticleToGameDetail(source)
    expect(result.coverUrl).toBe('/api/v1/media/301/content')
    expect(result.bodyHtml).toBe(source.bodyHtml)
  })

  it('does not expose an unsafe cover URL', () => {
    const source = article([])
    source.cover = { ...source.cover!, url: 'javascript:alert(1)' }
    expect(mapContentArticleToGameDetail(source).coverUrl).toBe('')
  })
})
