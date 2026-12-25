/**
 * 后台标签治理、同义词挖掘与检索引擎同步接口的传输契约。
 */
import {
  addContentTagAliasByName,
  aliasContentTag,
  excludeContentTagCandidatePair,
  fetchAdminContentTags,
  fetchContentSearchEngineStatus,
  fetchContentTagAliases,
  fetchContentTagCandidates,
  removeContentTagAlias,
  synchronizeContentSearchIndex
} from '../../app/features/content/api/tagAdmin'
import { fetchInterestOptions, saveInterestOptions } from '../../app/features/recommendation/api/interestOptionAdmin'
import type { FetchOptions, Fetcher } from '../../app/services/http'

function recordingFetcher(data: unknown) {
  const calls: Array<{ url: string, options: FetchOptions }> = []
  const fetcher = vi.fn(async (url: string, options: FetchOptions = {}) => {
    calls.push({ url, options })
    return options.method === 'DELETE' || data === undefined ? undefined : { data }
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

  it('merges a tag into its canonical tag and supports adding a synonym directly by name', async () => {
    const { calls, fetcher } = recordingFetcher({
      alias: { id: '21', name: '紫悦' }, canonical: { id: '20', name: '暮光闪闪' }, movedArticles: 178
    })

    await expect(aliasContentTag('21', '20', { fetcher })).resolves.toEqual({
      alias: { id: '21', name: '紫悦' }, canonical: { id: '20', name: '暮光闪闪' }, movedArticles: 178
    })
    await expect(addContentTagAliasByName('20', '  紫悦  ', { fetcher })).resolves.toEqual({
      alias: { id: '21', name: '紫悦' }, canonical: { id: '20', name: '暮光闪闪' }, movedArticles: 178
    })
    expect(calls[0]).toMatchObject({
      url: '/api/v1/admin/content/tags/21/alias',
      options: { method: 'PUT', body: { canonicalTagId: '20' }, headers: { 'X-EUFrame-CSRF': '1' } }
    })
    expect(calls[1]).toMatchObject({
      url: '/api/v1/admin/content/tags/20/aliases',
      options: { method: 'POST', body: { aliasName: '紫悦' }, headers: { 'X-EUFrame-CSRF': '1' } }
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

  it('fetches algorithmic synonym candidates, records pair exclusions, and syncs search engine index', async () => {
    const candidateCall = recordingFetcher([{
      alias: { id: '21', name: '紫悦', usageCount: 15, canonical: null, aliasCount: 0 },
      canonical: { id: '20', name: '暮光闪闪', usageCount: 288, canonical: null, aliasCount: 1 },
      reasonCode: 'DOMAIN_LEXICON',
      confidencePercent: 94,
      sharedArticles: 3
    }])
    const candidates = await fetchContentTagCandidates(12, { fetcher: candidateCall.fetcher })
    expect(candidates).toHaveLength(1)
    expect(candidates[0]).toMatchObject({ reasonCode: 'DOMAIN_LEXICON', confidencePercent: 94, sharedArticles: 3 })
    expect(candidateCall.calls[0]).toMatchObject({
      url: '/api/v1/admin/content/tags/candidates',
      options: { query: { limit: 12 } }
    })

    const exclusionCall = recordingFetcher(undefined)
    await excludeContentTagCandidatePair('21', '20', { fetcher: exclusionCall.fetcher })
    expect(exclusionCall.calls[0]).toMatchObject({
      url: '/api/v1/admin/content/tags/exclusions',
      options: { method: 'PUT', body: { firstTagId: '21', secondTagId: '20' } }
    })

    const searchCall = recordingFetcher({
      activeEngine: 'MEILISEARCH',
      meilisearchConfigured: true,
      meilisearchHealthy: true,
      indexReady: true,
      indexedDocuments: 1420,
      activeSynonymGroups: 18,
      lastSyncedAt: '2026-12-14T08:00:00Z'
    })
    const status = await fetchContentSearchEngineStatus({ fetcher: searchCall.fetcher })
    expect(status.activeEngine).toBe('MEILISEARCH')
    expect(status.activeSynonymGroups).toBe(18)
    await synchronizeContentSearchIndex(true, { fetcher: searchCall.fetcher })
    expect(searchCall.calls[1]).toMatchObject({
      url: '/api/v1/admin/content/search/reindex',
      options: { method: 'POST', query: { full: true } }
    })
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
