import { httpFailure } from '../fixtures/api-problem'
/**
 * 推荐、浏览历史、隐私开关的传输契约。
 *
 * 钉住：推荐与历史的卡片走和内容频道同一个映射；推荐的种子只收安全整数（精度丢了就不是同一串了）；
 * 推荐理由按作品 id 挂到卡片上，认不出的理由不显示；点击上报是带 CSRF 头的 POST；
 * 点击上报和自动记下的浏览都是后台行为，请求上声明失败不提示（silent）；
 * 历史里作品已看不到（content 为 null）的条目不进模型；写操作带上 CSRF 头；
 * 隐私开关读不全时按服务端默认值（都开）理解，而不是悄悄当成关掉。
 */
import { fetchRecommendations, reportRecommendationExposure } from '../../app/features/recommendation/api/recommendations'
import {
  clearViewHistory,
  fetchViewHistory,
  recordArticleView,
  removeViewHistoryEntry
} from '../../app/features/recommendation/api/viewHistory'
import { fetchPrivacySetting, updatePrivacySetting } from '../../app/features/recommendation/api/privacySetting'
import type { FetchOptions, Fetcher } from '../../app/services/http'

function recordingFetcher(data: unknown) {
  const calls: Array<{ url: string; options: FetchOptions }> = []
  const fetcher = vi.fn(async (url: string, options: FetchOptions = {}) => {
    calls.push({ url, options })
    return data === undefined ? undefined : { data }
  }) as unknown as Fetcher
  return { calls, fetcher }
}

const apiItem = {
  id: 42,
  authorId: 7,
  type: 'VIDEO' as const,
  title: '新片',
  summary: '',
  cover: { id: 9, url: 'https://cdn.example/cover.jpg', width: 1920, height: 1080 },
  author: { id: 7, displayName: '小明', avatarUrl: null },
  stats: { views: 12, likes: 3, comments: 1, favorites: 2 },
  publishedAt: '2026-09-20T08:00:00Z',
  tags: ['测试'],
  preview: { kind: 'VIDEO' as const, durationMs: 1000 }
}

describe('recommendations api', () => {
  it('requests the selected section and category and refuses mixed-section results', async () => {
    const { calls, fetcher } = recordingFetcher({ items: [apiItem], hasMore: false });
    await expect(fetchRecommendations({ type: 'video', category: 'animations' }, { fetcher })).resolves.toMatchObject({
      items: [{ type: 'VIDEO' }]
    })
    expect(calls[0]?.options.query).toMatchObject({ type: 'video', category: 'animations' })
    await expect(fetchRecommendations({ type: 'literature' }, { fetcher })).rejects.toThrow('content type')
  })

  it('pages through the feed with the shared card mapper and keeps the session seed', async () => {
    const { calls, fetcher } = recordingFetcher({
      items: [apiItem], nextCursor: 'r1|5|20', hasMore: true, size: 20, seed: 5, personalized: true
    })

    const page = await fetchRecommendations({ size: 20, seed: 5 }, { apiBase: 'https://api.example', fetcher })

    expect(calls[0]).toMatchObject({
      url: '/api/v1/recommendations',
      options: { baseURL: 'https://api.example', query: { size: 20, seed: 5 } }
    })
    expect(page).toMatchObject({ nextCursor: 'r1|5|20', hasMore: true, size: 20, seed: 5 })
    expect(page.items[0]).toMatchObject({ id: '42', title: '新片', authorNickname: '小明', coverUrl: 'https://cdn.example/cover.jpg' })
  })

  it('hangs each reason on its card and leaves out the ones it does not know', async () => {
    const { fetcher } = recordingFetcher({
      items: [apiItem, { ...apiItem, id: 43 }, { ...apiItem, id: 44 }],
      nextCursor: null, hasMore: false, size: 20, seed: 5, personalized: true,
      reasons: [
        { articleId: '42', channel: 'SIMILAR', subject: '第一话' },
        { articleId: '43', channel: 'FOLLOWING', subject: null },
        { articleId: '44', channel: 'SOMETHING_NEW', subject: 'x' }
      ]
    })

    const page = await fetchRecommendations({}, { fetcher })

    expect(page.items[0]!.recommendationReason).toEqual({ channel: 'SIMILAR', subject: '第一话' })
    expect(page.items[1]!.recommendationReason).toEqual({ channel: 'FOLLOWING', subject: null })
    expect(page.items[2]).not.toHaveProperty('recommendationReason')
  })

  it('reports a click on a recommended card with a CSRF-protected POST', async () => {
    const { calls, fetcher } = recordingFetcher(undefined)

    await reportRecommendationExposure({ batchId: '11111111-1111-4111-8111-111111111111' }, ['42'], true,
      { apiBase: 'https://api.example', fetcher })

    expect(calls[0]).toMatchObject({
      url: '/api/v1/recommendations/exposures',
      options: {
        baseURL: 'https://api.example',
        method: 'POST',
        body: { batchId: '11111111-1111-4111-8111-111111111111', articleIds: ['42'], clicked: true },
        headers: { 'X-EUFrame-CSRF': '1' }
      }
    })
  })

  it('carries the recommendation batch and scope into visible impression reports', async () => {
    const tracking = { batchId: '11111111-1111-4111-8111-111111111111', type: 'video', category: 'animations' }
    const api = recordingFetcher({ items: [apiItem], batchId: tracking.batchId, personalized: true, seed: 5,
      reasons: [{ articleId: 42, channel: 'DISCOVERY', subject: null }] })
    const page = await fetchRecommendations({ type: 'video', category: 'animations' }, { fetcher: api.fetcher })
    expect(page.batchId).toBe(tracking.batchId)
    expect(page.items[0]?.recommendationTracking).toEqual(tracking)
    const post = recordingFetcher(undefined)
    await reportRecommendationExposure(tracking, ['42'], false, { fetcher: post.fetcher })
    expect(post.calls[0]).toMatchObject({ url: '/api/v1/recommendations/exposures', options: {
      method: 'POST', body: { ...tracking, articleIds: ['42'], clicked: false }, headers: { 'X-EUFrame-CSRF': '1' }
    } })
  })

  it('declares the click report silent: a failed report never shows a notice', async () => {
    const fetcher = vi.fn(async () => (Promise.reject(httpFailure(503, "api.unavailable")))) as unknown as Fetcher

    await expect(reportRecommendationExposure({ batchId: '11111111-1111-4111-8111-111111111111' }, ['42'], true, { fetcher })).rejects.toMatchObject({ status: 503, silent: true })
  })

  it('drops a seed that cannot survive a round trip as a JavaScript number', async () => {
    const { fetcher } = recordingFetcher({ items: [], nextCursor: null, hasMore: false, size: 20, seed: 2 ** 60, personalized: true })
    await expect(fetchRecommendations({}, { fetcher })).resolves.toMatchObject({ seed: null })

    const trending = recordingFetcher({ items: [], nextCursor: null, hasMore: false, size: 20, seed: null, personalized: false })
    await expect(fetchRecommendations({}, { fetcher: trending.fetcher })).resolves.toMatchObject({ seed: null })
  })
})

describe('view history api', () => {
  it('records a view with a CSRF-protected PUT and reports whether it was kept', async () => {
    const { calls, fetcher } = recordingFetcher({ recorded: false })

    await expect(recordArticleView('42', { fetcher })).resolves.toBe(false)

    expect(calls[0]).toMatchObject({
      url: '/api/v1/me/history/42',
      options: { method: 'PUT', headers: { 'X-EUFrame-CSRF': '1' }, credentials: 'include' }
    })
  })

  it('declares the automatic view report silent', async () => {
    const fetcher = vi.fn(async () => (Promise.reject(httpFailure(503, "api.unavailable")))) as unknown as Fetcher

    await expect(recordArticleView('42', { fetcher })).rejects.toMatchObject({ status: 503, silent: true })
  })

  it('maps entries through the shared card mapper and skips works that can no longer be shown', async () => {
    const { calls, fetcher } = recordingFetcher({
      entries: [
        { viewedAt: '2026-09-24T12:00:00Z', content: apiItem },
        { viewedAt: '2026-09-24T11:00:00Z', content: null }
      ],
      nextCursor: 'h1|1|42',
      hasMore: true
    })

    const page = await fetchViewHistory({ cursor: 'h1|2|43', size: 20 }, { fetcher })

    expect(calls[0]?.options.query).toEqual({ cursor: 'h1|2|43', size: 20 })
    expect(page.entries).toHaveLength(1)
    expect(page.entries[0]).toMatchObject({ viewedAt: '2026-09-24T12:00:00Z', content: { id: '42', title: '新片' } })
    expect(page).toMatchObject({ nextCursor: 'h1|1|42', hasMore: true, hasStoredEntries: true })
  })

  it('serializes optional type and trimmed/capped keyword query params and omits ALL or blank values', async () => {
    const filtered = recordingFetcher({ entries: [], nextCursor: null, hasMore: false, hasStoredEntries: true })
    await fetchViewHistory({
      cursor: 'h1|5|9',
      size: 20,
      type: 'VIDEO',
      keyword: `  ${'a'.repeat(120)}  `
    }, { fetcher: filtered.fetcher })
    expect(filtered.calls[0]?.options.query).toEqual({
      cursor: 'h1|5|9',
      size: 20,
      type: 'VIDEO',
      keyword: 'a'.repeat(100)
    })

    const unfiltered = recordingFetcher({ entries: [], nextCursor: null, hasMore: false, hasStoredEntries: false })
    await fetchViewHistory({ size: 20, type: 'ALL', keyword: '   ' }, { fetcher: unfiltered.fetcher })
    expect(unfiltered.calls[0]?.options.query).toEqual({ size: 20 })
    expect(unfiltered.calls[0]?.options.query).not.toHaveProperty('type')
    expect(unfiltered.calls[0]?.options.query).not.toHaveProperty('keyword')
  })

  it('removes one entry or clears everything with CSRF-protected DELETEs', async () => {
    const one = recordingFetcher(undefined)
    await removeViewHistoryEntry('42', { fetcher: one.fetcher })
    expect(one.calls[0]).toMatchObject({ url: '/api/v1/me/history/42', options: { method: 'DELETE', headers: { 'X-EUFrame-CSRF': '1' } } })

    const all = recordingFetcher({ removed: 17 })
    await expect(clearViewHistory({ fetcher: all.fetcher })).resolves.toBe(17)
    expect(all.calls[0]).toMatchObject({ url: '/api/v1/me/history', options: { method: 'DELETE' } })
  })

  it('encodes the id so it cannot change the request path', async () => {
    const { calls, fetcher } = recordingFetcher({ recorded: true })
    await recordArticleView('../admin', { fetcher })
    expect(calls[0]?.url).toBe('/api/v1/me/history/..%2Fadmin')
  })
})

describe('privacy setting api', () => {
  it('reads a partial setting as the server defaults, never as switched off', async () => {
    const { fetcher } = recordingFetcher({ historyEnabled: false })
    await expect(fetchPrivacySetting({ fetcher })).resolves.toEqual({ historyEnabled: false, personalizedEnabled: true })
  })

  it('replaces both switches in one CSRF-protected PUT', async () => {
    const { calls, fetcher } = recordingFetcher({ historyEnabled: true, personalizedEnabled: false })

    const saved = await updatePrivacySetting({ historyEnabled: true, personalizedEnabled: false }, { fetcher })

    expect(saved).toEqual({ historyEnabled: true, personalizedEnabled: false })
    expect(calls[0]).toMatchObject({
      url: '/api/v1/recommendations/privacy',
      options: { method: 'PUT', headers: { 'X-EUFrame-CSRF': '1' }, body: { historyEnabled: true, personalizedEnabled: false } }
    })
  })
})
