import { describe, expect, it } from 'vitest'
import { mapContentArticleToLiteratureDetail } from '../../app/features/content/presentation/content-literature-detail'
import type { ContentArticleDetail, LiteratureChapterEntry } from '../../app/features/content/model/content-article'

function article(chapters: LiteratureChapterEntry[] = []): ContentArticleDetail {
  return {
    id: '91', authorId: '7', type: 'LITERATURE', status: 'PUBLISHED', visibility: 'PUBLIC', slug: 'story',
    title: 'The Long Read', summary: 'A quiet summary', bodyHtml: '<p>An introduction</p>', rating: 'GENERAL',
    publishedAt: '2026-08-07T08:00:00Z', updatedAt: '2026-08-08T09:00:00Z', version: 3, tags: ['Story'], taxonomy: [],
    cover: { id: 'c', url: '/cover.jpg', mimeType: 'image/jpeg', byteSize: 10, durationMs: null, width: 600, height: 800 },
    author: { id: '7', displayName: 'Writer', avatarUrl: '/avatar.jpg' },
    stats: { views: 1200, likes: 36, comments: 8, favorites: 17 },
    content: { kind: 'LITERATURE', wordCount: 12800, readingMinutes: 43, chapters }
  }
}

describe('literature detail presentation', () => {
  it('maps canonical article data into the reading view model', () => {
    const result = mapContentArticleToLiteratureDetail(article())
    expect(result).toMatchObject({
      id: '91', title: 'The Long Read', bodyHtml: '<p>An introduction</p>', coverUrl: '/cover.jpg', coverWidth: 600, coverHeight: 800,
      wordCount: 12800, readingMinutes: 43, commentCount: 8, author: { id: '7', nickname: 'Writer' },
      chapters: [], latestChapterAt: '', inlineChapter: null
    })
    expect(result.actions.map(action => action.key)).toEqual(['like', 'favorite', 'comment', 'share'])
  })

  it('keeps the table of contents in order and dates the latest chapter by time, not by string', () => {
    const result = mapContentArticleToLiteratureDetail(article([
      { id: '1', title: 'One', position: 0, wordCount: 3000, publishedAt: '2026-08-07T08:00:00.5Z' },
      { id: '2', title: 'Two', position: 1, wordCount: -1, publishedAt: '2026-08-09T08:00:00Z' },
      { id: '3', title: 'Three', position: 2, wordCount: 2000, publishedAt: '2026-08-08T08:00:00Z' }
    ]))
    expect(result.chapters.map(chapter => chapter.id)).toEqual(['1', '2', '3'])
    expect(result.chapters[1]!.wordCount).toBe(0)
    expect(result.latestChapterAt).toBe(result.chapters[1]!.publishedAt)
    expect(result.latestChapterAt).not.toBe('')
  })

  it('rejects non-literature content explicitly', () => {
    const source = article()
    expect(() => mapContentArticleToLiteratureDetail({ ...source, type: 'VIDEO' } as ContentArticleDetail)).toThrow('内容不是文学作品')
  })
})
