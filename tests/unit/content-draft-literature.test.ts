import { describe, expect, it } from 'vitest'
import {
  LITERATURE_CHAPTER_MAX_BODY,
  LITERATURE_CHAPTER_MAX_TITLE,
  carryOverLiteratureState,
  createLiteratureChapter,
  createLiteratureContent,
  estimateLiteratureWordCount,
  literatureChapterWordCount,
  literatureSnapshot,
  serializeLiteratureContent,
  validateLiteratureContent,
  withLoadedBody,
  type LiteratureChapterDraft,
  type LiteratureContent
} from '../../app/features/content/model/content-draft-literature'
import type { ContentDraftValidationIssue } from '../../app/features/content/model/content-draft'

/** 已保存、正文还没加载的一章 */
function saved(chapterId: string, title: string, wordCount = 10): LiteratureChapterDraft {
  return {
    key: `chapter:${chapterId}`, chapterId, title, bodyHtml: null, savedBodyHtml: null, wordCount, publishedAt: '2026-09-01T00:00:00Z'
  }
}

function issuesOf(literature: LiteratureContent, mode: 'draft' | 'submit'): ContentDraftValidationIssue[] {
  const issues: ContentDraftValidationIssue[] = []
  validateLiteratureContent(literature, mode, issues)
  return issues
}

describe('novel chapters in the work draft', () => {
  it('starts a new novel with one empty chapter', () => {
    const content = createLiteratureContent('第一章')
    expect(content.chapters).toHaveLength(1)
    expect(content.chapters[0]).toMatchObject({ chapterId: '', title: '第一章', bodyHtml: '', publishedAt: null })
    expect(createLiteratureChapter('a').key).not.toBe(createLiteratureChapter('a').key)
  })

  it('needs chapter titles even for a draft, and bodies only when submitting', () => {
    const blank = { chapters: [{ ...createLiteratureChapter(''), bodyHtml: '<p>&nbsp; </p>' }] }
    expect(issuesOf(blank, 'draft')).toEqual([{ path: 'literature.chapters.0.title', code: 'required' }])
    expect(issuesOf({ chapters: [{ ...blank.chapters[0]!, title: '一' }] }, 'submit'))
      .toEqual([{ path: 'literature.chapters.0.bodyHtml', code: 'required' }])
    expect(issuesOf({ chapters: [] }, 'submit')).toEqual([{ path: 'literature.chapters', code: 'required' }])
  })

  it('counts an illustration as content, and leaves bodies it has not loaded to the server', () => {
    const picture = { ...createLiteratureChapter('插图'), bodyHtml: '<p><img src="/api/content/media-assets/1/content"></p>' }
    expect(issuesOf({ chapters: [picture, saved('7', '第二章', 0)] }, 'submit')).toEqual([])
  })

  it('mirrors the backend length limits', () => {
    const chapter = { ...createLiteratureChapter('x'.repeat(LITERATURE_CHAPTER_MAX_TITLE + 1)), bodyHtml: 'y'.repeat(LITERATURE_CHAPTER_MAX_BODY + 1) }
    expect(issuesOf({ chapters: [chapter] }, 'draft')).toEqual([
      { path: 'literature.chapters.0.title', code: 'too_long' }, { path: 'literature.chapters.0.bodyHtml', code: 'too_long' }
    ])
  })

  it('sends a body only for new chapters and chapters whose body changed', () => {
    const untouched = withLoadedBody(saved('1', '一'), '<p>原样</p>')
    const edited = { ...withLoadedBody(saved('2', '二'), '<p>旧</p>'), bodyHtml: '<p>新</p>' }
    const fresh = { ...createLiteratureChapter(' 三 '), bodyHtml: '<p>三</p>' }
    expect(serializeLiteratureContent({ chapters: [untouched, saved('4', '四'), edited, fresh] })).toEqual({
      chapters: [
        { chapterId: '1', title: '一' },
        { chapterId: '4', title: '四' },
        { chapterId: '2', title: '二', bodyHtml: '<p>新</p>' },
        { title: '三', bodyHtml: '<p>三</p>' }
      ]
    })
  })

  it('does not count opening a chapter as an edit', () => {
    const before = { chapters: [saved('1', '一')] }
    const opened = { chapters: [withLoadedBody(saved('1', '一'), '<p>正文</p>')] }
    expect(literatureSnapshot(opened)).toEqual(literatureSnapshot(before))
    expect(literatureSnapshot({ chapters: [{ ...opened.chapters[0]!, bodyHtml: '<p>改了</p>' }] })).not.toEqual(literatureSnapshot(before))
  })

  it('uses the server word count until the body is loaded', () => {
    expect(literatureChapterWordCount(saved('1', '一', 42))).toBe(42)
    expect(literatureChapterWordCount(withLoadedBody(saved('1', '一', 42), '<p>三个字</p>'))).toBe(3)
  })

  it('keeps the opened bodies and local keys after saving, as long as the table of contents still lines up', () => {
    const local = { ...createLiteratureChapter('新'), bodyHtml: '<p>新的一章</p>' }
    const opened = withLoadedBody(saved('1', '一'), '<p>一</p>')
    const latest = { chapters: [saved('1', '一'), saved('9', '新', 4)] }

    const carried = carryOverLiteratureState(latest, { chapters: [opened, local] })
    expect(carried.chapters.map(chapter => [chapter.key, chapter.chapterId, chapter.bodyHtml, chapter.savedBodyHtml])).toEqual([
      ['chapter:1', '1', '<p>一</p>', '<p>一</p>'],
      [local.key, '9', '<p>新的一章</p>', '<p>新的一章</p>']
    ])
    expect(carryOverLiteratureState(latest, { chapters: [opened] })).toBe(latest)
  })
})

describe('estimateLiteratureWordCount', () => {
  it('counts characters without whitespace, like the backend', () => {
    expect(estimateLiteratureWordCount('<p>你好， world</p><p>第二 段</p>')).toBe(11)
  })

  it('counts an entity as one character and a non-breaking space as whitespace', () => {
    expect(estimateLiteratureWordCount('<p>A&amp;B&nbsp;C&#39;</p>')).toBe(5)
  })

  it('counts a supplementary-plane character once', () => {
    expect(estimateLiteratureWordCount('<p>𠀋😀字</p>')).toBe(3)
  })

  it('does not count markup or illustrations', () => {
    expect(estimateLiteratureWordCount('<p><strong>粗</strong><img src="/a.png" alt="很长的替代文字"></p>')).toBe(1)
    expect(estimateLiteratureWordCount('')).toBe(0)
  })
})
