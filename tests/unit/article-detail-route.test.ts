import { describe, expect, it } from 'vitest'
import { resolveArticleDetailRoute } from '../../app/features/content/presentation/article-detail-route'

describe('content detail route resolver', () => {
  it('routes only implemented detail types', () => {
    expect(resolveArticleDetailRoute('VIDEO', 12)).toBe('/video/12')
    expect(resolveArticleDetailRoute('music', 'a b')).toBe('/music/a%20b')
    expect(resolveArticleDetailRoute('GAME', 9)).toBeNull()
    expect(resolveArticleDetailRoute('GALLERY', 9)).toBeNull()
    expect(resolveArticleDetailRoute('LITERATURE', 9)).toBeNull()
  })

  it('returns channel fallbacks without inventing detail pages', () => {
    expect(resolveArticleDetailRoute('GAME', 9, 'channel')).toBe('/games')
    expect(resolveArticleDetailRoute('GALLERY', 9, 'channel')).toBe('/gallery')
    expect(resolveArticleDetailRoute('LITERATURE', 9, 'channel')).toBe('/literature')
    expect(resolveArticleDetailRoute('POST', 9, 'channel')).toBe('/community')
    expect(resolveArticleDetailRoute('unknown', 9, 'channel')).toBeNull()
  })
})
