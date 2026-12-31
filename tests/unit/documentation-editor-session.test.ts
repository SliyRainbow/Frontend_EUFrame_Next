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
    await editor.save()
    expect(api.saveDocument).not.toHaveBeenCalled()
  })
})
