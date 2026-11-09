import { fetchDocument, fetchDocuments, saveDocument } from '../../app/features/content/api/documentation'
import type { Fetcher } from '../../app/services/http'

const id = '9007199254740993'
const document = { id, categoryId: '9007199254740995', title: 'Guide', slug: 'guide', summary: '', bodyHtml: '<p>Guide</p>', status: 'PUBLISHED', position: 0, version: 1 }

describe('documentation API', () => {
  it('preserves exact document and category identities in detail and catalog reads', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce({ code: 200, data: document }).mockResolvedValueOnce({ code: 200, data: { content: [document], totalPages: 1, number: 0 } }) as unknown as Fetcher
    expect(await fetchDocument('guide', { fetcher })).toMatchObject({ id, categoryId: document.categoryId })
    expect((await fetchDocuments({}, { fetcher })).content[0]?.id).toBe(id)
  })

  it('sends the optimistic version and status through the shared HTTP contract', async () => {
    const fetcher = vi.fn().mockResolvedValue({ code: 200, data: document })
    await saveDocument(id, { ...document, status: 'PUBLISHED' }, { fetcher })
    expect(fetcher).toHaveBeenCalledWith(`/api/admin/content/documents/${id}`, expect.objectContaining({ method: 'PUT', body: expect.objectContaining({ version: 1, categoryId: document.categoryId, status: 'PUBLISHED' }) }))
  })
})
