import { describe, expect, it } from 'vitest'
import { mapContentArticleToGameDetail, normalizeLegacyGameBody } from '../../app/features/content/presentation/content-game-detail'
import type { ContentArticleDetail, GameRelease } from '../../app/features/content/model/content-article'

function release(overrides: Partial<GameRelease> = {}): GameRelease {
  return { id: 'r1', versionName: '1.2', releaseDate: '2026-08-05', notes: '修复存档', position: 0, packages: [], links: [], ...overrides }
}

function article(releases: GameRelease[]): ContentArticleDetail {
  return {
    id: '51', authorId: '7', type: 'GAME', status: 'PUBLISHED', visibility: 'PUBLIC', slug: 'game',
    title: 'A Great Game', summary: 'Adventure', bodyHtml: '<p>About the game</p>', rating: 'GENERAL',
    publishedAt: '2026-08-07T08:00:00Z', updatedAt: '2026-08-08T09:00:00Z', version: 3, tags: ['Adventure'], taxonomy: [],
    cover: { id: 'c', url: '/cover.jpg', mimeType: 'image/jpeg', byteSize: 10, durationMs: null, width: 1280, height: 720 },
    author: { id: '7', displayName: 'Publisher', avatarUrl: '/avatar.jpg' },
    stats: { views: 1200, likes: 36, comments: 8, favorites: 17 },
    content: { kind: 'GAME', developer: 'Studio', engine: 'Godot', releaseDate: '2026-08-01', releases }
  }
}

const packages: GameRelease['packages'] = [
  { id: 'p1', label: '', fileName: '20240105145956227-MyGame-Win64.zip', platform: 'OTHER', architecture: 'ANY', position: 0, source: { id: 's1', url: '/api/content/media-assets/s1/content', mimeType: 'application/zip', byteSize: 1048576, durationMs: null, width: null, height: null } },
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
      expect.objectContaining({ id: 'p1', assetId: 's1', label: '', platform: 'WINDOWS', architecture: 'X64', fileName: 'MyGame-Win64.zip', byteSize: 1048576 }),
      expect.objectContaining({ id: 'p2', assetId: 's2', label: '安卓版', platform: 'ANDROID', architecture: 'ARM64', fileName: 'game.apk' })
    ])
    expect(result.actions.map(action => action.key)).toEqual(['like', 'favorite', 'comment', 'share', 'download'])
  })

  it('guesses only from the file name, never from the storage address', () => {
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

  it('removes obsolete imported download blocks while keeping the game introduction', () => {
    const html = '<h2>下载</h2><p>[hidecontent type="vip1"]</p><p>old links</p><p>[/hidecontent]</p><h2>介绍</h2><p>Keep me</p>'
    expect(normalizeLegacyGameBody(html, true)).toBe('<h2>介绍</h2><p>Keep me</p>')
    expect(normalizeLegacyGameBody(html, false)).toContain('old links')
    expect(normalizeLegacyGameBody(html, false)).not.toContain('hidecontent')
  })

  it('keeps the imported download block when the game has no downloads of its own', () => {
    const detail = mapContentArticleToGameDetail({ ...article([release()]), bodyHtml: '<h2>下载</h2><p>old links</p>' })
    expect(detail.bodyHtml).toContain('old links')
  })
})
