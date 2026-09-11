import { describe, expect, it } from 'vitest'
import { mapContentArticleToLiteratureDetail } from '../../app/features/content/presentation/content-literature-detail'
import type { ContentArticleDetail } from '../../app/features/content/model/content-article'

function article(): ContentArticleDetail {
  return {
    id: '91', authorId: '7', type: 'LITERATURE', status: 'PUBLISHED', visibility: 'PUBLIC', slug: 'story',
    title: 'The Long Read', summary: 'A quiet summary', bodyHtml: '<p>Chapter one</p>', rating: 'GENERAL',
    publishedAt: '2026-08-07T08:00:00Z', updatedAt: '2026-08-08T09:00:00Z', version: 3, tags: ['Story'], taxonomy: [],
    cover: { id: 'c', url: '/cover.jpg', mimeType: 'image/jpeg', byteSize: 10, durationMs: null, width: 600, height: 800 },
    author: { id: '7', displayName: 'Writer', avatarUrl: '/avatar.jpg' },
    stats: { views: 1200, likes: 36, comments: 8, favorites: 17 },
    content: { kind: 'LITERATURE', wordCount: 12800, readingMinutes: 43 }
  }
}

describe('literature detail presentation', () => {
  it('maps canonical article data into the reading view model', () => {
    const result = mapContentArticleToLiteratureDetail(article())
    expect(result).toMatchObject({
      id: '91', title: 'The Long Read', bodyHtml: '<p>Chapter one</p>', coverUrl: '/cover.jpg',
      wordCount: 12800, readingMinutes: 43, commentCount: 8, author: { id: '7', nickname: 'Writer' }
    })
    expect(result.actions.map(action => action.key)).toEqual(['like', 'favorite', 'comment', 'share'])
  })

  it('rejects non-literature content explicitly', () => {
    const source = article()
    expect(() => mapContentArticleToLiteratureDetail({ ...source, type: 'VIDEO' } as ContentArticleDetail)).toThrow('内容不是文学作品')
  })
})
