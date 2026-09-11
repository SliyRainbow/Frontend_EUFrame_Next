import { describe, expect, it } from 'vitest'
import { mapContentArticleToGameDetail, normalizeLegacyGameBody } from '../../app/features/content/presentation/content-game-detail'
import type { ContentArticleDetail } from '../../app/features/content/model/content-article'

function article(): ContentArticleDetail {
  return {
    id: '51', authorId: '7', type: 'GAME', status: 'PUBLISHED', visibility: 'PUBLIC', slug: 'game',
    title: 'A Great Game', summary: 'Adventure', bodyHtml: '<p>About the game</p>', rating: 'GENERAL',
    publishedAt: '2026-08-07T08:00:00Z', updatedAt: '2026-08-08T09:00:00Z', version: 3, tags: ['Adventure'], taxonomy: [],
    cover: { id: 'c', url: '/cover.jpg', mimeType: 'image/jpeg', byteSize: 10, durationMs: null, width: 1280, height: 720 },
    author: { id: '7', displayName: 'Publisher', avatarUrl: '/avatar.jpg' },
    stats: { views: 1200, likes: 36, comments: 8, favorites: 17 },
    content: {
      kind: 'GAME', developer: 'Studio', engine: 'Godot', releaseDate: '2026-08-01',
      packages: [
        { id: 'p1', platform: 'OTHER', architecture: 'ANY', versionName: '1.2', position: 0, source: { id: 's1', url: 'https://cdn.example.com/MyGame-Win64.zip', mimeType: 'application/zip', byteSize: 1048576, durationMs: null, width: null, height: null } },
        { id: 'p2', platform: 'ANDROID', architecture: 'ANY', versionName: '', position: 1, source: { id: 's2', url: 'https://cdn.example.com/game.apk', mimeType: 'application/vnd.android.package-archive', byteSize: 512, durationMs: null, width: null, height: null } }
      ]
    }
  }
}

describe('game detail presentation', () => {
  it('maps canonical game metadata and downloadable packages', () => {
    const result = mapContentArticleToGameDetail(article())
    expect(result).toMatchObject({
      id: '51', title: 'A Great Game', developer: 'Studio', engine: 'Godot', releaseDate: '2026/08/01',
      commentCount: 8, author: { id: '7', nickname: 'Publisher' }
    })
    expect(result.packages).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'p1', platform: 'WINDOWS', architecture: 'X64', versionName: '1.2', fileName: 'MyGame-Win64.zip' }),
      expect.objectContaining({ id: 'p2', platform: 'ANDROID', fileName: 'game.apk' })
    ]))
    expect(result.actions.map(action => action.key)).toEqual(['like', 'favorite', 'comment', 'share', 'download'])
  })

  it('does not expose a download action when no package exists', () => {
    const source = article()
    if (source.content.kind !== 'GAME') throw new Error('invalid fixture')
    const result = mapContentArticleToGameDetail({ ...source, content: { ...source.content, packages: [] } })
    expect(result.actions.map(action => action.key)).toEqual(['like', 'favorite', 'comment', 'share'])
  })

  it('rejects non-game content explicitly', () => {
    const source = article()
    expect(() => mapContentArticleToGameDetail({ ...source, type: 'VIDEO' } as ContentArticleDetail)).toThrow('内容不是游戏资源')
  })

  it('removes obsolete imported download blocks while keeping the game introduction', () => {
    const html = '<h2>下载</h2><p>[hidecontent type="vip1"]</p><p>old links</p><p>[/hidecontent]</p><h2>介绍</h2><p>Keep me</p>'
    expect(normalizeLegacyGameBody(html, true)).toBe('<h2>介绍</h2><p>Keep me</p>')
    expect(normalizeLegacyGameBody(html, false)).toContain('old links')
    expect(normalizeLegacyGameBody(html, false)).not.toContain('hidecontent')
  })
})
