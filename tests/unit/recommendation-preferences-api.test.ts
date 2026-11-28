import { httpFailure } from '../fixtures/api-problem'
/**
 * 推荐的表态与解释：不感兴趣、选的兴趣、兴趣画像、卡片的「不感兴趣」选项、详情页相关推荐的传输契约。
 *
 * 钉住：三类「不感兴趣」各走自己的路径、写操作带 CSRF 头；id 一律按字符串收（项目约定超过 2^53 也不丢精度）；
 * 看不到的作品（content 为 null）不进模型；画像权重夹在 [0, 1]；相关推荐的条数有上下限，
 * 详情页只要能渲染成推荐卡片的类型；推荐接口把「是不是按他本人兴趣排的」带进列表。
 */
import { fetchRecommendations } from '../../app/features/recommendation/api/recommendations'
import {
  fetchDismissedArticles,
  fetchMutedAuthors,
  fetchMutedTags,
  markNotInterested,
  restoreAllDismissedArticles,
  undoNotInterested
} from '../../app/features/recommendation/api/not-interested'
import {
  fetchInterests,
  removeInterest,
  saveInterests,
  skipInterestOnboarding
} from '../../app/features/recommendation/api/interests'
import {
  fetchInterestProfile,
  fetchNotInterestedOptions
} from '../../app/features/recommendation/api/recommendation-explanation'
import { fetchRelatedContent, fetchRelatedRecommendations } from '../../app/features/recommendation/api/related-content'
import type { FetchOptions, Fetcher } from '../../app/services/http'

function recordingFetcher(data: unknown) {
  const calls: Array<{ url: string; options: FetchOptions }> = []
  const fetcher = vi.fn(async (url: string, options: FetchOptions = {}) => {
    calls.push({ url, options })
    return data === undefined ? undefined : { data }
  }) as unknown as Fetcher
  return { calls, fetcher }
}

function apiItem(id: string, type = 'VIDEO') {
  return {
    id,
    authorId: '7',
    type,
    title: `作品 ${id}`,
    summary: '',
    cover: null,
    author: { id: '7', displayName: '小明', avatarUrl: null },
    stats: { views: 1, likes: 0, comments: 0, favorites: 0 },
    publishedAt: '2026-09-20T08:00:00Z',
    tags: [],
    preview: null
  }
}

describe('recommendations api', () => {
  it('tells whether the page was ranked by the viewer\'s own interests', async () => {
    const personal = recordingFetcher({ items: [], nextCursor: null, hasMore: false, size: 20, seed: 5, personalized: true })
    await expect(fetchRecommendations({}, { fetcher: personal.fetcher })).resolves.toMatchObject({ personalized: true })

    const trending = recordingFetcher({ items: [], nextCursor: null, hasMore: false, size: 20, seed: null })
    await expect(fetchRecommendations({}, { fetcher: trending.fetcher })).resolves.toMatchObject({ personalized: false })
  })
})

describe('not-interested api', () => {
  it('marks and undoes each kind on its own path with CSRF-protected writes', async () => {
    const { calls, fetcher } = recordingFetcher(undefined)

    await markNotInterested({ kind: 'article', id: '42' }, { fetcher })
    await markNotInterested({ kind: 'author', id: '7', name: '小明' }, { fetcher })
    await undoNotInterested({ kind: 'tag', id: '9007199254740993', name: '暮光闪闪' }, { fetcher })

    expect(calls.map(call => [call.options.method, call.url])).toEqual([
      ['PUT', '/api/v1/recommendations/feedback/articles/42'],
      ['PUT', '/api/v1/recommendations/feedback/authors/7'],
      ['DELETE', '/api/v1/recommendations/feedback/tags/9007199254740993']
    ])
    expect(calls.every(call => call.options.headers?.['X-EUFrame-CSRF'] === '1')).toBe(true)
  })

  it('reports how many works came back after restoring them all', async () => {
    const { calls, fetcher } = recordingFetcher({ restored: 3 })

    await expect(restoreAllDismissedArticles({ fetcher })).resolves.toBe(3)
    expect(calls[0]).toMatchObject({ url: '/api/v1/recommendations/feedback/articles', options: { method: 'DELETE' } })
  })

  it('pages dismissed works from one and skips the ones the viewer can no longer see', async () => {
    const { calls, fetcher } = recordingFetcher({
      content: [
        { dismissedAt: '2026-09-25T01:00:00Z', content: apiItem('42') },
        { dismissedAt: '2026-09-24T01:00:00Z', content: null }
      ],
      number: 1,
      totalPages: 3,
      totalElements: 45,
      size: 20
    })

    const page = await fetchDismissedArticles({ page: 2, size: 20 }, { fetcher })

    expect(calls[0]).toMatchObject({ url: '/api/v1/recommendations/feedback/articles', options: { query: { page: 2, size: 20 } } })
    expect(page).toMatchObject({ page: 2, totalPages: 3, totalElements: 45 })
    expect(page.items).toHaveLength(1)
    expect(page.items[0]).toMatchObject({ dismissedAt: '2026-09-25T01:00:00Z', content: { id: '42', title: '作品 42' } })
  })

  it('reads muted creators and tags with their ids as exact strings', async () => {
    const authors = recordingFetcher([{ id: '9007199254740993', displayName: '  小红 ', avatarUrl: '', mutedAt: '2026-09-25T01:00:00Z' }])
    const tags = recordingFetcher([{ id: 12, name: '搞笑', mutedAt: '2026-09-25T01:00:00Z' }])

    await expect(fetchMutedAuthors({ fetcher: authors.fetcher })).resolves.toEqual([
      { id: '9007199254740993', name: '小红', avatarUrl: null, mutedAt: '2026-09-25T01:00:00Z' }
    ])
    await expect(fetchMutedTags({ fetcher: tags.fetcher })).resolves.toEqual([
      { id: '12', name: '搞笑', mutedAt: '2026-09-25T01:00:00Z' }
    ])
  })
})

describe('interests api', () => {
  const overview = {
    options: [{ tagId: '20', name: '暮光闪闪', selected: true }, { tagId: '30', name: '搞笑', selected: false }],
    declared: [{ id: '20', name: '暮光闪闪' }],
    onboardingPending: true
  }

  it('maps the overview and saves the whole selection as strings', async () => {
    const { calls, fetcher } = recordingFetcher(overview)

    await expect(fetchInterests({ fetcher })).resolves.toEqual({
      options: [{ id: '20', name: '暮光闪闪', selected: true }, { id: '30', name: '搞笑', selected: false }],
      declared: [{ id: '20', name: '暮光闪闪' }],
      onboardingPending: true
    })
    await saveInterests(['20', 30], { fetcher })

    expect(calls[1]).toMatchObject({
      url: '/api/v1/recommendations/interests',
      options: { method: 'PUT', body: { tagIds: ['20', '30'] }, headers: { 'X-EUFrame-CSRF': '1' } }
    })
  })

  it('skips the onboarding and removes one interest on their own paths', async () => {
    const { calls, fetcher } = recordingFetcher(undefined)

    await skipInterestOnboarding({ fetcher })
    await removeInterest('20', { fetcher })

    expect(calls.map(call => [call.options.method, call.url])).toEqual([
      ['PUT', '/api/v1/recommendations/interests/onboarding'],
      ['DELETE', '/api/v1/recommendations/interests/20']
    ])
  })
})

describe('recommendation explanation api', () => {
  it('keeps profile weights within zero and one and knows where each interest comes from', async () => {
    const { fetcher } = recordingFetcher({
      personalized: true,
      tags: [
        { id: '3', name: '治愈', weight: 1, declared: false, inferred: true },
        { id: '2', name: '暮光', weight: 1.7, declared: true, inferred: false },
        { id: '4', name: '冷门', weight: -1, declared: false, inferred: true }
      ]
    })

    const profile = await fetchInterestProfile({ fetcher })

    expect(profile.personalized).toBe(true)
    expect(profile.tags.map(tag => [tag.id, tag.weight, tag.declared, tag.inferred])).toEqual([
      ['3', 1, false, true],
      ['2', 1, true, false],
      ['4', 0, false, true]
    ])
  })

  it('reads a switched-off profile as not personalized', async () => {
    const { fetcher } = recordingFetcher({ personalized: false, tags: [] })
    await expect(fetchInterestProfile({ fetcher })).resolves.toEqual({ personalized: false, tags: [] })
  })

  it('maps the card options and leaves the author out when it is the viewer', async () => {
    const other = recordingFetcher({ articleId: '42', author: { id: '7', displayName: '小明' }, tags: [{ id: '20', name: '暮光闪闪' }] })
    const own = recordingFetcher({ articleId: '43', author: null, tags: [] })

    await expect(fetchNotInterestedOptions('42', { fetcher: other.fetcher })).resolves.toEqual({
      articleId: '42', author: { id: '7', name: '小明' }, tags: [{ id: '20', name: '暮光闪闪' }]
    })
    await expect(fetchNotInterestedOptions('43', { fetcher: own.fetcher })).resolves.toEqual({ articleId: '43', author: null, tags: [] })
    expect(other.calls[0]!.url).toBe('/api/v1/recommendations/targets/42')
  })

  it('declares the card options prefetch silent: missing options never show a notice', async () => {
    const fetcher = vi.fn(async () => (Promise.reject(httpFailure(404, "api.not_found")))) as unknown as Fetcher

    await expect(fetchNotInterestedOptions('42', { fetcher })).rejects.toMatchObject({ status: 404, silent: true })
  })
})

describe('related content api', () => {
  it('keeps the size within bounds and maps the shared cards', async () => {
    const { calls, fetcher } = recordingFetcher([apiItem('5')])

    const items = await fetchRelatedContent('42', { size: 99 }, { fetcher })
    await fetchRelatedContent('42', { size: 0 }, { fetcher })

    expect(calls[0]).toMatchObject({ url: '/api/v1/recommendations/related/42', options: { query: { size: 20 } } })
    expect(calls[1]!.options.query).toEqual({ size: 1 })
    expect(items[0]).toMatchObject({ id: '5', title: '作品 5' })
  })

  it('gives detail pages eight cards and drops types they cannot show', async () => {
    const { calls, fetcher } = recordingFetcher([apiItem('5', 'MUSIC'), apiItem('6', 'FORUM'), apiItem('7', 'GALLERY')])

    const items = await fetchRelatedRecommendations('42', { fetcher })

    expect(calls[0]!.options.query).toEqual({ size: 8 })
    expect(items.map(item => [item.id, item.type])).toEqual([['5', 'MUSIC'], ['7', 'GALLERY']])
  })
})
