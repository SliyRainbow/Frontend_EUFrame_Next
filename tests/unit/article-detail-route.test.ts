import { describe, expect, it } from 'vitest'
import { resolveArticleDetailRoute, resolveCreatorWorkRoute } from '../../app/features/content/presentation/article-detail-route'

describe('content detail route resolver', () => {
  it('routes only implemented detail types', () => {
    expect(resolveArticleDetailRoute('VIDEO', 12)).toBe('/video/12')
    expect(resolveArticleDetailRoute('music', 'a b')).toBe('/music/a%20b')
    expect(resolveArticleDetailRoute('GAME', 9)).toBe('/games/9')
    expect(resolveArticleDetailRoute('GALLERY', 9)).toBe('/gallery/9')
    expect(resolveArticleDetailRoute('LITERATURE', 9)).toBe('/literature/9')
  })

  it('returns channel fallbacks without inventing detail pages', () => {
    expect(resolveArticleDetailRoute('GAME', 9, 'channel')).toBe('/games/9')
    expect(resolveArticleDetailRoute('GALLERY', 9, 'channel')).toBe('/gallery/9')
    expect(resolveArticleDetailRoute('LITERATURE', 9, 'channel')).toBe('/literature/9')
    expect(resolveArticleDetailRoute('POST', 9, 'channel')).toBe('/community')
    expect(resolveArticleDetailRoute('unknown', 9, 'channel')).toBeNull()
  })

  it('keeps creator work status routing explicit', () => {
    expect(resolveCreatorWorkRoute({ id: 1, type: 'VIDEO', status: 'PUBLISHED' })).toBe('/video/1')
    expect(resolveCreatorWorkRoute({ id: 2, type: 'MUSIC', status: 'PUBLISHED' })).toBe('/music/2')
    expect(resolveCreatorWorkRoute({ id: 8, type: 'LITERATURE', status: 'PUBLISHED' })).toBe('/literature/8')
    expect(resolveCreatorWorkRoute({ id: 3, type: 'VIDEO', status: 'DRAFT' })).toBe('/creator/3')
    expect(resolveCreatorWorkRoute({ id: 4, type: 'MUSIC', status: 'REJECTED' })).toBe('/creator/4')
    expect(resolveCreatorWorkRoute({ id: 5, type: 'VIDEO', status: 'IN_REVIEW' })).toBeNull()
    expect(resolveCreatorWorkRoute({ id: 6, type: 'MUSIC', status: 'ARCHIVED' })).toBeNull()
    expect(resolveCreatorWorkRoute({ id: 7, type: 'GAME', status: 'PUBLISHED' })).toBe('/games/7')
    expect(resolveCreatorWorkRoute({ id: 9, type: 'GALLERY', status: 'PUBLISHED' })).toBe('/gallery/9')
  })
})
