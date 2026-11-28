/**
 * 后台标签治理与兴趣引导选项的传输契约。
 *
 * 钉住：列表页码从 1 开始（Spring 的 number 从 0 开始）、空关键词不带；合并的请求体与结果；
 * 取消同义词与读同义词各走自己的路径；选项整份替换、顺序原样提交、id 按字符串。
 */
import {
  aliasContentTag,
  fetchAdminContentTags,
  fetchContentTagAliases,
  removeContentTagAlias
} from '../../app/features/content/api/content-tag-admin'
import { fetchInterestOptions, saveInterestOptions } from '../../app/features/recommendation/api/interest-option-admin'
import type { FetchOptions, Fetcher } from '../../app/services/http'

function recordingFetcher(data: unknown) {
  const calls: Array<{ url: string; options: FetchOptions }> = []
  const fetcher = vi.fn(async (url: string, options: FetchOptions = {}) => {
    calls.push({ url, options })
    return options.method === 'DELETE' ? undefined : { data }
  }) as unknown as Fetcher
  return { calls, fetcher }
}

describe('content tag admin api', () => {
  it('lists tags by page from one and leaves a blank keyword out', async () => {
    const { calls, fetcher } = recordingFetcher({
      content: [
        { id: '20', name: '暮光闪闪', usageCount: 288, canonical: null, aliasCount: 2 },
        { id: '21', name: '紫悦', usageCount: 0, canonical: { id: '20', name: '暮光闪闪' }, aliasCount: 0 }
      ],
      number: 0,
      totalPages: 4,
      totalElements: 70,
      size: 20
    })

    const page = await fetchAdminContentTags({ keyword: '  ', page: 1, size: 20 }, { fetcher })

    expect(calls[0]).toMatchObject({ url: '/api/v1/admin/content/tags', options: { query: { page: 1, size: 20 } } })
    expect(calls[0]!.options.query).not.toHaveProperty('keyword')
    expect(page).toMatchObject({ page: 1, totalPages: 4, totalElements: 70 })
    expect(page.items[1]).toEqual({ id: '21', name: '紫悦', usageCount: 0, canonical: { id: '20', name: '暮光闪闪' }, aliasCount: 0 })
  })

  it('merges a tag into its canonical tag and reports the moved works', async () => {
    const { calls, fetcher } = recordingFetcher({
      alias: { id: '21', name: '紫悦' }, canonical: { id: '20', name: '暮光闪闪' }, movedArticles: 178
    })

    await expect(aliasContentTag('21', '20', { fetcher })).resolves.toEqual({
      alias: { id: '21', name: '紫悦' }, canonical: { id: '20', name: '暮光闪闪' }, movedArticles: 178
    })
    expect(calls[0]).toMatchObject({
      url: '/api/v1/admin/content/tags/21/alias',
      options: { method: 'PUT', body: { canonicalTagId: '20' }, headers: { 'X-EUFrame-CSRF': '1' } }
    })
  })

  it('reads and removes synonyms on their own paths', async () => {
    const { calls, fetcher } = recordingFetcher([{ id: '21', name: '紫悦' }])

    await expect(fetchContentTagAliases('20', { fetcher })).resolves.toEqual([{ id: '21', name: '紫悦' }])
    await removeContentTagAlias('21', { fetcher })

    expect(calls.map(call => [call.options.method ?? 'GET', call.url])).toEqual([
      ['GET', '/api/v1/admin/content/tags/20/aliases'],
      ['DELETE', '/api/v1/admin/content/tags/21/alias']
    ])
  })
})

describe('interest option admin api', () => {
  it('replaces the whole list in the given order', async () => {
    const { calls, fetcher } = recordingFetcher([{ tagId: '30', name: '搞笑' }, { tagId: '20', name: '暮光闪闪' }])

    await expect(saveInterestOptions(['30', 20], { fetcher })).resolves.toEqual([
      { id: '30', name: '搞笑' }, { id: '20', name: '暮光闪闪' }
    ])
    await fetchInterestOptions({ fetcher })

    expect(calls[0]).toMatchObject({
      url: '/api/v1/admin/recommendation/interests',
      options: { method: 'PUT', body: { tagIds: ['30', '20'] } }
    })
    expect(calls[1]!.options.method).toBeUndefined()
  })
})
