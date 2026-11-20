import { fetchEditorRecommendation, saveEditorRecommendation } from '../../app/features/content/api/editor-recommendation'
import type { Fetcher } from '../../app/services/http'

it('reads and saves editor-owned copy with a string article id and explicit version', async () => {
  const fetcher = vi.fn().mockResolvedValue({ code: 200, data: { articleId: '9007199254740993', text: '编辑推荐', version: 4 } })
  expect(await fetchEditorRecommendation('9007199254740993', { fetcher: fetcher as Fetcher })).toEqual({ articleId: '9007199254740993', text: '编辑推荐', version: 4 })
  await saveEditorRecommendation('9007199254740993', { text: '', version: 4 }, { fetcher: fetcher as Fetcher })
  expect(fetcher).toHaveBeenLastCalledWith('/api/admin/content/9007199254740993/editor-recommendation', expect.objectContaining({ method: 'PUT', body: { text: '', version: 4 } }))
})
