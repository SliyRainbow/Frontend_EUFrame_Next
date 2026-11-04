import { describe, expect, it } from 'vitest'
import { mapContentArticleToGalleryDetail, normalizeLegacyGalleryBody } from '../../app/features/content/presentation/content-gallery-detail'
import type { ContentArticleDetail } from '../../app/features/content/model/content-article'

function article(): ContentArticleDetail {
  return {
    id: '64', authorId: '8', type: 'GALLERY', status: 'PUBLISHED', visibility: 'PUBLIC', slug: 'gallery',
    title: 'A Gallery', summary: 'A collection', bodyHtml: '<p>About</p>', rating: 'GENERAL',
    publishedAt: '2026-08-07T08:00:00Z', updatedAt: '2026-08-08T09:00:00Z', version: 2, tags: ['Illustration'], taxonomy: [],
    cover: { id: 'cover', url: '/cover.jpg', mimeType: 'image/jpeg', byteSize: 10, durationMs: null, width: 1200, height: 800 },
    author: { id: '8', displayName: 'Artist', avatarUrl: '/avatar.jpg' },
    stats: { views: 321, likes: 45, comments: 6, favorites: 12 },
    content: {
      kind: 'GALLERY', layoutStyle: 'MASONRY', images: [
        { id: 'i1', position: 0, title: 'First', caption: 'Caption', altText: '', source: { id: 's1', url: '/one.jpg', mimeType: 'image/jpeg', byteSize: 20, durationMs: null, width: 900, height: 1200 }, thumbnail: null },
        { id: 'i2', position: 1, title: '', caption: '', altText: 'Second image', source: { id: 's2', url: '/two.jpg', mimeType: 'image/jpeg', byteSize: 20, durationMs: null, width: null, height: null }, thumbnail: { id: 't2', url: '/two-thumb.jpg', mimeType: 'image/jpeg', byteSize: 5, durationMs: null, width: 300, height: 300 } }
      ]
    }
  }
}

describe('gallery detail presentation', () => {
  it('maps ordered gallery images and display metadata', () => {
    const result = mapContentArticleToGalleryDetail(article())
    expect(result).toMatchObject({ id: '64', title: 'A Gallery', layoutStyle: 'MASONRY', commentCount: 6, author: { nickname: 'Artist' } })
    expect(result.images).toEqual([
      expect.objectContaining({ id: 'i1', sourceUrl: '/one.jpg', thumbnailUrl: '/one.jpg', altText: 'First' }),
      expect.objectContaining({ id: 'i2', sourceUrl: '/two.jpg', thumbnailUrl: '/two-thumb.jpg', altText: 'Second image' })
    ])
    expect(result.actions.map(action => action.key)).toEqual(['like', 'favorite', 'comment', 'share', 'download'])
  })

  it('uses the cover as a browsable fallback for legacy galleries without structured images', () => {
    const source = article()
    if (source.content.kind !== 'GALLERY') throw new Error('invalid fixture')
    const result = mapContentArticleToGalleryDetail({ ...source, content: { ...source.content, images: [] } })
    expect(result.images).toEqual([expect.objectContaining({ id: 'cover:cover', sourceUrl: '/cover.jpg', altText: 'A Gallery' })])
  })

  it('rejects non-gallery content explicitly', () => {
    expect(() => mapContentArticleToGalleryDetail({ ...article(), type: 'VIDEO' } as ContentArticleDetail)).toThrow('内容不是图集作品')
  })

  it('removes duplicated imported images only when structured images are available', () => {
    const html = '<p>Introduction</p><p><img src="/one.jpg" alt="One"></p><p>&nbsp;</p>'
    expect(normalizeLegacyGalleryBody(html, true)).toBe('<p>Introduction</p>')
    expect(normalizeLegacyGalleryBody(html, false)).toBe(html)
  })

  it('always drops legacy hidden-content shortcode markers from the description', () => {
    const html = '<p>注：请酌情观看</p>[hidecontent type="vip1" desc="隐藏内容：会员可查看"]<p>补充说明</p>[/hidecontent]'

    expect(normalizeLegacyGalleryBody(html, false)).toBe('<p>注：请酌情观看</p><p>补充说明</p>')
  })
})
