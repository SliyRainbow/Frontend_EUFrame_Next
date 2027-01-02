import { defineComponent, h } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import { useAuthSession } from '../../app/composables/auth/useAuthSession'
import { useDocumentationEditor } from '../../app/composables/content/useDocumentationEditor'
import type { DocumentDetail } from '../../app/features/content/model/documentation'

const api = vi.hoisted(() => ({ fetchDocumentCategories: vi.fn(), fetchDocumentForEdit: vi.fn(), saveDocument: vi.fn() }))
vi.mock('../../app/features/content/api/documentation', () => api)

describe('documentation editor request scope', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    vi.clearAllMocks()
    api.fetchDocumentCategories.mockResolvedValue([{ id: '1', title: 'Category' }])
    useAuthSession().currentUser.value = { id: '42', role: 'EDITOR', username: 'editor', nickname: 'Editor', email: '', avatarUrl: '', avatarGradient: '' }
  })

  it('discards a draft read that finishes after the editor signs out', async () => {
    let resolve!: (value: DocumentDetail) => void
    api.fetchDocumentForEdit.mockReturnValue(new Promise<DocumentDetail>((done) => { resolve = done }))
    let editor!: ReturnType<typeof useDocumentationEditor>
    mount(defineComponent({ setup() { editor = useDocumentationEditor('1'); return () => h('div') } }))
    useAuthSession().invalidateSession()
    await flushPromises()
    resolve({ id: '1', categoryId: '1', categoryTitle: '', slug: 'private', title: 'Private draft', summary: '', bodyHtml: '<p>Private</p>', status: 'DRAFT', position: 0, version: 0, updatedAt: '', publishedAt: null })
    await flushPromises()
    expect(editor.form.title).toBe('')
    expect(editor.ready.value).toBe(false)
    expect(editor.dirty.value).toBe(false)
    await editor.save()
    expect(api.saveDocument).not.toHaveBeenCalled()
  })

  it('tracks dirty state via shallow field comparison without calling JSON.stringify', async () => {
    const initial: DocumentDetail = {
      id: '1',
      categoryId: '1',
      categoryTitle: 'Category',
      slug: 'getting-started',
      title: 'Getting Started',
      summary: 'Intro',
      bodyHtml: '<p>Initial body</p>',
      status: 'DRAFT',
      position: 1,
      version: 2,
      updatedAt: '2026-01-01T00:00:00Z',
      publishedAt: null
    }
    api.fetchDocumentForEdit.mockResolvedValue(initial)
    api.saveDocument.mockImplementation(async (_id, payload) => ({ ...initial, ...payload, version: initial.version + 1 }))

    const stringifySpy = vi.spyOn(JSON, 'stringify')
    let editor!: ReturnType<typeof useDocumentationEditor>
    mount(defineComponent({ setup() { editor = useDocumentationEditor('1'); return () => h('div') } }))

    expect(editor.ready.value).toBe(false)
    expect(editor.dirty.value).toBe(false)

    await flushPromises()
    expect(editor.ready.value).toBe(true)
    expect(editor.dirty.value).toBe(false)
    expect(stringifySpy).not.toHaveBeenCalled()

    const edits: Array<() => void> = [
      () => { editor.form.categoryId = '2' },
      () => { editor.form.title = 'Updated Title' },
      () => { editor.form.slug = 'updated-slug' },
      () => { editor.form.summary = 'Updated summary' },
      () => { editor.form.status = 'PUBLISHED' },
      () => { editor.form.position = 9 },
      () => { editor.form.version = 3 },
      () => { editor.form.bodyHtml = '<p>Edited body</p>' }
    ]
    const reverts: Array<() => void> = [
      () => { editor.form.categoryId = initial.categoryId },
      () => { editor.form.title = initial.title },
      () => { editor.form.slug = initial.slug },
      () => { editor.form.summary = initial.summary },
      () => { editor.form.status = initial.status },
      () => { editor.form.position = initial.position },
      () => { editor.form.version = initial.version },
      () => { editor.form.bodyHtml = initial.bodyHtml }
    ]

    for (let i = 0; i < edits.length; i++) {
      edits[i]!()
      expect(editor.dirty.value).toBe(true)
      reverts[i]!()
      expect(editor.dirty.value).toBe(false)
    }

    editor.form.title = 'Saved Title'
    editor.form.bodyHtml = '<p>Saved body</p>'
    expect(editor.dirty.value).toBe(true)
    await editor.save()
    expect(editor.dirty.value).toBe(false)
    expect(stringifySpy).not.toHaveBeenCalled()
    stringifySpy.mockRestore()
  })

  it('initializes a clean baseline for new documents and stays clean until edited', async () => {
    const stringifySpy = vi.spyOn(JSON, 'stringify')
    let editor!: ReturnType<typeof useDocumentationEditor>
    mount(defineComponent({ setup() { editor = useDocumentationEditor('new'); return () => h('div') } }))

    expect(editor.dirty.value).toBe(false)
    await flushPromises()
    expect(editor.ready.value).toBe(true)
    expect(editor.form.categoryId).toBe('1')
    expect(editor.dirty.value).toBe(false)

    editor.form.bodyHtml = '<p>New draft</p>'
    expect(editor.dirty.value).toBe(true)
    editor.form.bodyHtml = ''
    expect(editor.dirty.value).toBe(false)
    expect(stringifySpy).not.toHaveBeenCalled()
    stringifySpy.mockRestore()
  })
})
