import { fetchLiteratureExport } from '../../app/features/content/api/literature-export'
import { deleteMediaAsset, renameMediaAsset } from '../../app/features/content/api/content-media-assets'
import { ApiError, type Fetcher } from '../../app/services/http'

describe('literature exports and media mutations', () => {
  it('downloads UTF-8 bytes with cookies and preserves the server attachment filename', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response('中文正文', { headers: {
      'content-type': 'text/plain;charset=utf-8', 'content-disposition': "attachment; filename*=UTF-8''%E5%B0%8F%E8%AF%B4.txt"
    } }))
    const file = await fetchLiteratureExport('9007199254740993', 'TXT', { fetcher })
    expect(fetcher).toHaveBeenCalledWith('/api/content/articles/9007199254740993/export?format=TXT', expect.objectContaining({ credentials: 'include', cache: 'no-store' }))
    expect(file.filename).toBe('小说.txt')
    expect(await file.blob.text()).toBe('中文正文')
  })

  it('preserves access-denial codes and never turns a failed response into a book', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ code: 40331, message: '内容受限' }), { status: 403 }))
    await expect(fetchLiteratureExport('7', 'EPUB', { fetcher })).rejects.toMatchObject({ code: 40331, message: '内容受限' })
    const response = new Response('', { status: 503 })
    fetcher.mockResolvedValue(response)
    await expect(fetchLiteratureExport('7', 'MOBI', { fetcher })).rejects.toBeInstanceOf(ApiError)
  })

  it('media mutations use the shared CSRF and credential policy', async () => {
    const mock = vi.fn().mockResolvedValue({ code: 200, data: null })
    const fetcher: Fetcher = mock
    await renameMediaAsset('11', 'new.png', { fetcher })
    await deleteMediaAsset('11', { fetcher })
    expect(mock).toHaveBeenNthCalledWith(1, '/api/content/media-assets/11', expect.objectContaining({
      method: 'PATCH', body: { filename: 'new.png' }, credentials: 'include', headers: { 'X-EUFrame-CSRF': '1' }
    }))
    expect(mock).toHaveBeenNthCalledWith(2, '/api/content/media-assets/11', expect.objectContaining({
      method: 'DELETE', credentials: 'include', headers: { 'X-EUFrame-CSRF': '1' }
    }))
  })
})
