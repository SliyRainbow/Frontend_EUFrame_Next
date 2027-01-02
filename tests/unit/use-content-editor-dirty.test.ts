import { effectScope, nextTick } from 'vue'
import {
  cloneContentDraft,
  createContentDraft,
  createLiteratureChapter,
  type ContentDraft
} from '../../app/features/content/model/draft'
import {
  ContentDraftValidationError,
  useContentEditor
} from '../../app/composables/content/useContentEditor'
import { useBeforeUnloadGuard } from '../../app/composables/ui/useBeforeUnloadGuard'

function asLiteratureDraft(draft: ContentDraft): Extract<ContentDraft, { type: 'LITERATURE' }> {
  if (draft.type !== 'LITERATURE') throw new Error('Expected LITERATURE draft')
  return draft
}

function createLargeLiteratureDraft(chapterCount = 50): Extract<ContentDraft, { type: 'LITERATURE' }> {
  const draft = createContentDraft('LITERATURE', { firstChapterTitle: 'Chapter 1' })
  draft.id = '7001'
  draft.version = 1
  draft.title = 'Long Serial Novel'
  const body = '<p>Chapter body paragraph content for performance and dirty-check testing.</p>'
  draft.literature.chapters = Array.from({ length: chapterCount }, (_, index) => {
    const chapter = createLiteratureChapter(`Chapter ${index + 1}`)
    chapter.chapterId = String(index + 1)
    chapter.bodyHtml = body
    chapter.savedBodyHtml = body
    return chapter
  })
  return draft
}

describe('useContentEditor debounced dirty checks', () => {
  beforeEach(() => {
    window.localStorage.clear()
  })

  afterEach(() => {
    vi.useRealTimers()
    window.localStorage.clear()
  })

  it('debounces dirty transitions during rapid edits on a 50-chapter draft and cancels timers when reverted to baseline', async () => {
    vi.useFakeTimers()
    const initial = createLargeLiteratureDraft(50)
    const originalBody = initial.literature.chapters[49]!.bodyHtml
    const updateArticle = vi.fn(async () => ({ articleId: '7001', version: 2, replayed: false }))
    const fetchArticle = vi.fn(async () => structuredClone(initial))

    const editor = useContentEditor({
      initialDraft: initial,
      dirtyCheckDelayMs: 250,
      localBackupDelayMs: 500,
      autosaveDelayMs: 2000,
      storageScope: 'dirty-test',
      updateArticle,
      fetchArticle
    })

    expect(editor.dirty.value).toBe(false)
    expect(editor.hasPendingDirtyCheck.value).toBe(false)

    // Rapid burst of keystrokes: dirty remains debounced while hasPendingDirtyCheck tracks pending reconciliation
    for (let i = 0; i < 10; i++) {
      asLiteratureDraft(editor.draft.value).literature.chapters[49]!.bodyHtml = `<p>Draft edit ${i}</p>`
      await nextTick()
      await vi.advanceTimersByTimeAsync(50)
    }
    expect(editor.hasPendingDirtyCheck.value).toBe(true)
    expect(editor.dirty.value).toBe(false)

    // After the 250ms debounce window elapses, dirty reconciles to true
    await vi.advanceTimersByTimeAsync(200)
    expect(editor.hasPendingDirtyCheck.value).toBe(false)
    expect(editor.dirty.value).toBe(true)

    // Reverting back to baseline before backup/autosave fires reconciles back to clean and cancels both timers
    asLiteratureDraft(editor.draft.value).literature.chapters[49]!.bodyHtml = originalBody
    await nextTick()
    expect(editor.hasPendingDirtyCheck.value).toBe(true)

    await vi.advanceTimersByTimeAsync(250)
    expect(editor.hasPendingDirtyCheck.value).toBe(false)
    expect(editor.dirty.value).toBe(false)

    await vi.advanceTimersByTimeAsync(3000)
    expect(window.localStorage.getItem('euframe:creator-draft:v1:dirty-test:article:7001')).toBeNull()
    expect(updateArticle).not.toHaveBeenCalled()
  })

  it('schedules local backup and background autosave after debounced dirty reconciliation on a 50-chapter draft', async () => {
    vi.useFakeTimers()
    const initial = createLargeLiteratureDraft(50)
    const updateArticle = vi.fn(async () => ({ articleId: '7001', version: 2, replayed: false }))
    const fetchArticle = vi.fn(async () => {
      const next = structuredClone(initial)
      next.version = 2
      next.literature.chapters[49]!.bodyHtml = '<p>Chapter 50 updated</p>'
      next.literature.chapters[49]!.savedBodyHtml = '<p>Chapter 50 updated</p>'
      return next
    })

    const editor = useContentEditor({
      initialDraft: initial,
      dirtyCheckDelayMs: 250,
      localBackupDelayMs: 500,
      autosaveDelayMs: 1500,
      storageScope: 'autosave-test',
      updateArticle,
      fetchArticle
    })

    asLiteratureDraft(editor.draft.value).literature.chapters[49]!.bodyHtml = '<p>Chapter 50 updated</p>'
    await nextTick()

    // At 250ms: dirty reconciled, no local backup yet
    await vi.advanceTimersByTimeAsync(250)
    expect(editor.dirty.value).toBe(true)
    expect(window.localStorage.getItem('euframe:creator-draft:v1:autosave-test:article:7001')).toBeNull()
    expect(updateArticle).not.toHaveBeenCalled()

    // At 500ms: local backup written
    await vi.advanceTimersByTimeAsync(250)
    expect(window.localStorage.getItem('euframe:creator-draft:v1:autosave-test:article:7001')).toContain('Chapter 50 updated')
    expect(updateArticle).not.toHaveBeenCalled()

    // At 1500ms: background autosave runs and clears dirty + local backup
    await vi.advanceTimersByTimeAsync(1000)
    expect(updateArticle).toHaveBeenCalledTimes(1)
    expect(editor.dirty.value).toBe(false)
    expect(editor.autosaveState.value).toBe('saved')
    expect(window.localStorage.getItem('euframe:creator-draft:v1:autosave-test:article:7001')).toBeNull()

    // Next edit transitions autosaveState from 'saved' back to 'idle' once reconciled
    editor.draft.value.title = 'Long Serial Novel (Edited)'
    await nextTick()
    await vi.advanceTimersByTimeAsync(250)
    expect(editor.dirty.value).toBe(true)
    expect(editor.autosaveState.value).toBe('idle')
  })

  it('clears validation errors inside the single draft watcher and re-arms cleanly on subsequent failures', async () => {
    const initial = createLargeLiteratureDraft(50)
    initial.title = ''
    const editor = useContentEditor({
      initialDraft: initial,
      autosave: false,
      storageScope: 'validation-test',
      updateArticle: vi.fn()
    })

    await expect(editor.save()).rejects.toBeInstanceOf(ContentDraftValidationError)
    expect(editor.validationIssues.value.length).toBeGreaterThan(0)
    expect(editor.error.value).toBeInstanceOf(ContentDraftValidationError)

    // Editing any field clears validation issues on nextTick without waiting for dirty debounce
    asLiteratureDraft(editor.draft.value).literature.chapters[49]!.title = 'Chapter 50 Revised'
    await nextTick()
    expect(editor.validationIssues.value).toEqual([])
    expect(editor.error.value).toBeNull()

    // Mutating and immediately saving with invalid state must preserve new validation issues
    editor.draft.value.title = '   '
    await expect(editor.save()).rejects.toBeInstanceOf(ContentDraftValidationError)
    expect(editor.validationIssues.value.length).toBeGreaterThan(0)
    expect(editor.error.value).toBeInstanceOf(ContentDraftValidationError)

    editor.draft.value.title = 'Valid Title'
    await nextTick()
    expect(editor.validationIssues.value).toEqual([])
    expect(editor.error.value).toBeNull()
  })

  it('flushes dirty state synchronously before save, submit, flushLocalBackup, and beforeunload on a 50-chapter draft', async () => {
    vi.useFakeTimers()
    const initial = createLargeLiteratureDraft(50)
    let savedVersion = 1
    const updateArticle = vi.fn(async () => {
      savedVersion += 1
      return { articleId: '7001', version: savedVersion, replayed: false }
    })
    const fetchArticle = vi.fn(async () => {
      const next = cloneContentDraft(editor.draft.value)
      next.version = savedVersion
      return next
    })

    const scope = effectScope()
    let editor!: ReturnType<typeof useContentEditor>
    scope.run(() => {
      editor = useContentEditor({
        initialDraft: initial,
        dirtyCheckDelayMs: 250,
        localBackupDelayMs: 500,
        autosave: false,
        storageScope: 'flush-test',
        updateArticle,
        fetchArticle
      })
      useBeforeUnloadGuard(
        () => editor.dirty.value || editor.hasPendingDirtyCheck.value,
        editor.flushDirtyCheck
      )
    })

    try {
      // 1. Immediate beforeunload within the 250ms debounce window prevents unload when truly dirty
      asLiteratureDraft(editor.draft.value).literature.chapters[49]!.bodyHtml = '<p>Unsaved edit</p>'
      await nextTick()
      expect(editor.dirty.value).toBe(false)
      expect(editor.hasPendingDirtyCheck.value).toBe(true)

      const dirtyUnload = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(dirtyUnload)
      expect(dirtyUnload.defaultPrevented).toBe(true)
      expect(editor.dirty.value).toBe(true)
      expect(editor.hasPendingDirtyCheck.value).toBe(false)

      // 2. Immediate beforeunload when reverted back to baseline within 250ms does NOT prevent unload
      asLiteratureDraft(editor.draft.value).literature.chapters[49]!.bodyHtml = initial.literature.chapters[49]!.bodyHtml
      await nextTick()
      expect(editor.hasPendingDirtyCheck.value).toBe(true)

      const cleanUnload = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(cleanUnload)
      expect(cleanUnload.defaultPrevented).toBe(false)
      expect(editor.dirty.value).toBe(false)
      expect(editor.hasPendingDirtyCheck.value).toBe(false)

      // 3. Immediate flushLocalBackup (pagehide) before debounce persists backup synchronously
      asLiteratureDraft(editor.draft.value).literature.chapters[49]!.bodyHtml = '<p>Before pagehide</p>'
      editor.flushLocalBackup()
      expect(editor.dirty.value).toBe(true)
      expect(window.localStorage.getItem('euframe:creator-draft:v1:flush-test:article:7001')).toContain('Before pagehide')

      // 4. Immediate save before debounce flushes dirty state and completes cleanly
      editor.draft.value.title = 'Saved Immediately'
      await editor.save()
      expect(updateArticle).toHaveBeenCalledTimes(1)
      expect(editor.dirty.value).toBe(false)
      expect(editor.hasPendingDirtyCheck.value).toBe(false)

      // 5. Immediate submit (publish) before debounce flushes dirty state and completes cleanly
      editor.draft.value.title = 'Published Immediately'
      await editor.submit()
      expect(updateArticle).toHaveBeenCalledTimes(2)
      expect(editor.dirty.value).toBe(false)
      expect(editor.hasPendingDirtyCheck.value).toBe(false)
    } finally {
      scope.stop()
    }
  })
})
