import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import LiteratureChaptersEditor from '../../app/components/content/editor/LiteratureChaptersEditor.vue'
import ContentDraftPreviewDialog from '../../app/components/content/editor/ContentDraftPreviewDialog.vue'
import * as literatureDraft from '../../app/features/content/model/literatureDraft'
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
} from '../../app/features/content/model/literatureDraft'
import {
  createContentDraft,
  type ContentDraftValidationIssue,
  type LiteratureContentDraft
} from '../../app/features/content/model/draft'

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
    const picture = { ...createLiteratureChapter('插图'), bodyHtml: '<p><img src="/api/v1/media/1/content"></p>' }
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

describe('LiteratureChaptersEditor word-count caching', () => {
  it('reuses cached word counts for unchanged chapters and recomputes only the edited chapter once', async () => {
    const ch1 = withLoadedBody(saved('1', '第一章', 2), '<p>一二</p>')
    const ch2 = withLoadedBody(saved('2', '第二章', 3), '<p>三四五</p>')
    const ch3 = withLoadedBody(saved('3', '第三章', 4), '<p>六七八九</p>')
    const wordCountSpy = vi.spyOn(literatureDraft, 'literatureChapterWordCount')

    try {
      const wrapper = mount(LiteratureChaptersEditor, {
        props: {
          articleId: '42',
          chapters: [ch1, ch2, ch3]
        },
        global: {
          stubs: {
            UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
            UMdSelect: { props: ['modelValue', 'options'], template: '<div />' },
            ModalDialog: { props: ['open'], template: '<div />' },
            LoadErrorState: { template: '<div />' },
            ClientOnly: { template: '<div><slot /></div>' },
            ContentRichTextEditor: {
              props: ['modelValue'],
              emits: ['update:modelValue'],
              template: '<textarea data-testid="chapter-body-stub" :value="modelValue" @input="$emit(\'update:modelValue\', $event.target.value)" />'
            }
          }
        }
      })

      // Initial render computes each chapter once (not duplicated across totalWords, TOC, and header)
      expect(wordCountSpy).toHaveBeenCalledTimes(3)
      expect(wrapper.get('[data-testid="literature-chapter-word-count"]').text()).toContain('2')
      wordCountSpy.mockClear()

      // Simulate typing into chapter 1: only ch1 gets a new bodyHtml string reference
      await wrapper.get('[data-testid="chapter-body-stub"]').setValue('<p>一二三四五六</p>')
      const updatedChapters = wrapper.emitted('update:chapters')?.at(-1)?.[0] as LiteratureChapterDraft[]
      expect(updatedChapters).toHaveLength(3)
      await wrapper.setProps({ chapters: updatedChapters })

      // Only the edited chapter was recomputed; unchanged chapters 2 and 3 reused cached counts
      expect(wordCountSpy).toHaveBeenCalledTimes(1)
      expect(wordCountSpy).toHaveBeenCalledWith(expect.objectContaining({ key: 'chapter:1', bodyHtml: '<p>一二三四五六</p>' }))
      expect(wrapper.get('[data-testid="literature-chapter-word-count"]').text()).toContain('6')
      expect(wrapper.text()).toContain('13')
      wrapper.unmount()
    } finally {
      wordCountSpy.mockRestore()
    }
  })
})

function literatureDraftWith(chapters: LiteratureChapterDraft[]): LiteratureContentDraft {
  return {
    ...createContentDraft('LITERATURE'),
    title: '长篇测试',
    literature: { chapters }
  }
}

const previewDialogStubs = {
  UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
  ModalDialog: {
    props: ['open', 'title'],
    template: '<div v-if="open" data-testid="editor-preview-dialog"><slot /><slot name="actions" /></div>'
  },
  ContentCoverBanner: { props: ['url', 'alt', 'variant'], template: '<img :src="url" :alt="alt" />' },
  RichTextContent: { props: ['html'], template: '<div data-testid="rich-text-stub">{{ html }}</div>' }
}

describe('ContentDraftPreviewDialog word-count caching', () => {
  it('computes each chapter once on open, zero times on tab switches, and only the edited chapter on update', async () => {
    const ch1 = withLoadedBody(saved('1', '第一章', 2), '<p>一二</p>')
    const ch2 = withLoadedBody(saved('2', '第二章', 3), '<p>三四五</p>')
    const ch3 = withLoadedBody(saved('3', '第三章', 4), '<p>六七八九</p>')
    const wordCountSpy = vi.spyOn(literatureDraft, 'literatureChapterWordCount')

    try {
      const wrapper = mount(ContentDraftPreviewDialog, {
        props: {
          open: false,
          draft: literatureDraftWith([ch1, ch2, ch3])
        },
        global: { stubs: previewDialogStubs }
      })

      // While closed, ModalDialog guards the slot with v-if="open" so word counts stay lazy
      expect(wordCountSpy).toHaveBeenCalledTimes(0)

      // Opening the preview computes each chapter exactly once
      await wrapper.setProps({ open: true })
      expect(wordCountSpy).toHaveBeenCalledTimes(3)
      expect(wrapper.get('[data-testid="editor-preview-literature-summary"]').text()).toContain('9')
      wordCountSpy.mockClear()

      // Switching chapter tabs triggers zero word-count recomputations
      await wrapper.get('[data-testid="editor-preview-chapter-1"]').trigger('click')
      await wrapper.get('[data-testid="editor-preview-chapter-2"]').trigger('click')
      await wrapper.get('[data-testid="editor-preview-chapter-0"]').trigger('click')
      expect(wordCountSpy).toHaveBeenCalledTimes(0)

      // Editing a single chapter recomputes only that chapter
      const editedCh2 = { ...ch2, bodyHtml: '<p>三四五六七</p>' }
      await wrapper.setProps({ draft: literatureDraftWith([ch1, editedCh2, ch3]) })
      expect(wordCountSpy).toHaveBeenCalledTimes(1)
      expect(wordCountSpy).toHaveBeenCalledWith(expect.objectContaining({ key: 'chapter:2', bodyHtml: '<p>三四五六七</p>' }))
      expect(wrapper.get('[data-testid="editor-preview-literature-summary"]').text()).toContain('11')
      wordCountSpy.mockClear()

      // Removing a chapter prunes its cache entry without recomputing remaining chapters
      await wrapper.setProps({ draft: literatureDraftWith([ch1, editedCh2]) })
      expect(wordCountSpy).toHaveBeenCalledTimes(0)
      expect(wrapper.get('[data-testid="editor-preview-literature-summary"]').text()).toContain('7')

      wrapper.unmount()
    } finally {
      wordCountSpy.mockRestore()
    }
  })

  it('invalidates unloaded chapters when server wordCount changes or bodyHtml loads', async () => {
    const unloaded = saved('10', '未加载章', 120)
    const loaded = withLoadedBody(saved('11', '已加载章', 5), '<p>一二三四五</p>')
    const wordCountSpy = vi.spyOn(literatureDraft, 'literatureChapterWordCount')

    try {
      const wrapper = mount(ContentDraftPreviewDialog, {
        props: {
          open: true,
          draft: literatureDraftWith([unloaded, loaded])
        },
        global: { stubs: previewDialogStubs }
      })

      expect(wordCountSpy).toHaveBeenCalledTimes(2)
      expect(wrapper.get('[data-testid="editor-preview-literature-summary"]').text()).toContain('125')
      wordCountSpy.mockClear()

      // Server wordCount update on unloaded chapter invalidates only that chapter
      const updatedServerCount = { ...unloaded, wordCount: 250 }
      await wrapper.setProps({ draft: literatureDraftWith([updatedServerCount, loaded]) })
      expect(wordCountSpy).toHaveBeenCalledTimes(1)
      expect(wordCountSpy).toHaveBeenCalledWith(expect.objectContaining({ key: 'chapter:10', wordCount: 250 }))
      expect(wrapper.get('[data-testid="editor-preview-literature-summary"]').text()).toContain('255')
      wordCountSpy.mockClear()

      // Loading bodyHtml invalidates only that chapter
      const nowLoaded = withLoadedBody(updatedServerCount, '<p>十个字的正文内容测试</p>')
      await wrapper.setProps({ draft: literatureDraftWith([nowLoaded, loaded]) })
      expect(wordCountSpy).toHaveBeenCalledTimes(1)
      expect(wordCountSpy).toHaveBeenCalledWith(expect.objectContaining({ key: 'chapter:10', bodyHtml: '<p>十个字的正文内容测试</p>' }))
      expect(wrapper.get('[data-testid="editor-preview-literature-summary"]').text()).toContain('15')

      wrapper.unmount()
    } finally {
      wordCountSpy.mockRestore()
    }
  })

  it('avoids rescanning a 200-chapter loaded draft across open and ten tab switches', async () => {
    const chapterBody = `<p>${'文学预览正文测试内容'.repeat(200)}</p>`
    const chapters = Array.from({ length: 200 }, (_, index) => (
      withLoadedBody(saved(String(index + 1), `第 ${index + 1} 章`, 2000), chapterBody)
    ))
    const wordCountSpy = vi.spyOn(literatureDraft, 'literatureChapterWordCount')

    try {
      const wrapper = mount(ContentDraftPreviewDialog, {
        props: {
          open: true,
          draft: literatureDraftWith(chapters)
        },
        global: { stubs: previewDialogStubs }
      })

      expect(wordCountSpy).toHaveBeenCalledTimes(200)
      wordCountSpy.mockClear()

      for (let tab = 1; tab <= 10; tab += 1) {
        await wrapper.get(`[data-testid="editor-preview-chapter-${tab}"]`).trigger('click')
      }

      expect(wordCountSpy).toHaveBeenCalledTimes(0)
      wrapper.unmount()
    } finally {
      wordCountSpy.mockRestore()
    }
  })
})
