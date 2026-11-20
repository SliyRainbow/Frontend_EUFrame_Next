import { effectScope, nextTick, ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { resetNuxtAppMock, setMockRoute } from '#imports'
import { useContentDiscoveryFeed } from '../../app/composables/content/useContentDiscoveryFeed'
import { useContentFeedInvalidation } from '../../app/composables/content/useContentFeed'
import { fetchRecommendations } from '../../app/features/recommendation/api/recommendations'
import { fetchContentFeed } from '../../app/features/content/api/content-feed'
import type { ContentType } from '../../app/features/content/api/content-taxonomy'
import type { ContentFeedItem } from '../../app/features/content/model/content-feed'

const auth = vi.hoisted(() => ({ sessionKey: null as ReturnType<typeof ref<string>> | null }))
vi.mock('../../app/composables/auth/useAuthSession', () => ({ useAuthSession: () => auth }))
vi.mock('../../app/composables/content/useContentCategory', () => ({ useContentCategory: () => ({}) }))
vi.mock('../../app/composables/content/useFeedRevalidation', () => ({ useFeedRevalidation: vi.fn() }))
vi.mock('../../app/features/recommendation/api/recommendations', () => ({ fetchRecommendations: vi.fn() }))
vi.mock('../../app/features/content/api/content-feed', () => ({ fetchContentFeed: vi.fn() }))

function page(id: number, type: ContentType = 'VIDEO', nextCursor: string | null = null) {
  const item: ContentFeedItem = { id, type, authorId: '2', title: `Work ${id}`, coverUrl: null,
    summary: null, viewCount: 0, likeCount: 0, commentCount: 0, favoriteCount: 0,
    createdAt: null, authorNickname: '', authorAvatar: null, tags: [] }
  return { items: [item], nextCursor, hasMore: Boolean(nextCursor), size: 20 }
}

describe('section discovery feeds', () => {
  let scope: ReturnType<typeof effectScope>
  beforeEach(() => {
    resetNuxtAppMock()
    auth.sessionKey = ref('member-1')
    vi.mocked(fetchRecommendations).mockReset().mockResolvedValue(page(1))
    vi.mocked(fetchContentFeed).mockReset().mockResolvedValue(page(2))
    scope = effectScope()
  })
  afterEach(() => scope.stop())

  it.each<ContentType>(['VIDEO', 'MUSIC', 'GAME', 'LITERATURE', 'GALLERY'])('sends %s and its category to the recommendation endpoint', async (type) => {
    setMockRoute({ query: { category: 'example' } })
    vi.mocked(fetchRecommendations).mockResolvedValue(page(1, type))
    const feed = scope.run(() => useContentDiscoveryFeed(type, 20))!
    await flushPromises()
    await feed.ensureLoaded()
    expect(fetchRecommendations).toHaveBeenCalledWith(expect.objectContaining({ type: type.toLowerCase(), category: 'example' }), expect.any(Object))
    expect(fetchContentFeed).not.toHaveBeenCalled()
    expect(feed.items.value.map(item => item.type)).toEqual([type])
  })

  it('isolates recommendation cursors from latest and popular, then restores the recommendation page', async () => {
    vi.mocked(fetchRecommendations).mockResolvedValueOnce(page(1, 'VIDEO', 'recommended-next')).mockResolvedValueOnce(page(3))
    const feed = scope.run(() => useContentDiscoveryFeed('VIDEO', 20))!
    await flushPromises()
    await feed.ensureLoaded()
    await feed.loadMore()
    setMockRoute({ query: { sort: 'latest' } })
    await flushPromises()
    expect(feed.items.value.map(item => item.id)).toEqual([2])
    expect(fetchContentFeed).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'video', sort: 'latest' }), expect.any(Object))
    setMockRoute({ query: { sort: 'trending' } })
    await flushPromises()
    expect(fetchContentFeed).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'video', sort: 'trending' }), expect.any(Object))
    setMockRoute({ query: {} })
    await flushPromises()
    expect(feed.items.value.map(item => item.id)).toEqual([1, 3])
    expect(fetchRecommendations).toHaveBeenCalledTimes(2)
    expect(vi.mocked(fetchContentFeed).mock.calls.every(([request]) => !request.cursor)).toBe(true)
  })

  it('drops pending results from the previous category and resets its cursor', async () => {
    let finish!: (value: ReturnType<typeof page>) => void
    vi.mocked(fetchRecommendations).mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
      .mockResolvedValueOnce(page(9))
    setMockRoute({ query: { category: 'first' } })
    const feed = scope.run(() => useContentDiscoveryFeed('VIDEO', 20))!
    await nextTick()
    expect(fetchRecommendations).toHaveBeenCalledTimes(1)
    setMockRoute({ query: { category: 'second' } })
    await flushPromises()
    finish(page(1, 'VIDEO', 'old-cursor'))
    await flushPromises()
    expect(feed.items.value.map(item => item.id)).toEqual([9])
    expect(feed.nextCursor.value).toBeNull()
    expect(fetchRecommendations).toHaveBeenLastCalledWith(expect.objectContaining({ category: 'second', cursor: undefined }), expect.any(Object))
  })

  it('reloads only the visible scope after the viewer changes', async () => {
    const feed = scope.run(() => useContentDiscoveryFeed('VIDEO', 20))!
    await flushPromises()
    await feed.ensureLoaded()
    useContentFeedInvalidation()()
    vi.mocked(fetchRecommendations).mockResolvedValueOnce(page(8))
    auth.sessionKey!.value = 'member-2'
    await flushPromises()
    expect(feed.items.value.map(item => item.id)).toEqual([8])
    expect(fetchContentFeed).not.toHaveBeenCalled()
  })

  it('uses the full requested batch for the active order without preloading another source', async () => {
    setMockRoute({ query: { sort: 'latest' } })
    const feed = scope.run(() => useContentDiscoveryFeed('VIDEO', 26))!
    await flushPromises()
    expect(fetchRecommendations).not.toHaveBeenCalled()
    expect(fetchContentFeed).toHaveBeenCalledWith(expect.objectContaining({ type: 'video', size: 26 }), expect.any(Object))
    expect(feed.items.value.map(item => item.id)).toEqual([2])
    setMockRoute({ query: {} })
    await flushPromises()
    expect(feed.items.value.map(item => item.id)).toEqual([1])
    expect(fetchRecommendations).toHaveBeenCalledWith(expect.objectContaining({ type: 'video', size: 26 }), expect.any(Object))
    expect(fetchRecommendations).toHaveBeenCalledTimes(1)
  })

  it('replaces the selected recommendation batch without loading an ordered feed', async () => {
    vi.mocked(fetchRecommendations).mockResolvedValueOnce(page(1)).mockResolvedValueOnce(page(9))
    const feed = scope.run(() => useContentDiscoveryFeed('VIDEO', 20))!
    await flushPromises()
    expect(fetchRecommendations).toHaveBeenCalledTimes(1)
    await feed.reshuffle()
    expect(feed.items.value.map(item => item.id)).toEqual([9])
    expect(fetchRecommendations).toHaveBeenLastCalledWith(expect.objectContaining({ seed: expect.any(Number) }), expect.any(Object))
    expect(fetchContentFeed).not.toHaveBeenCalled()
  })

  it('keeps a visible recommendation showcase independent of the ordered exploration list', async () => {
    setMockRoute({ query: { sort: 'latest' } })
    const active = ref(true)
    const feed = scope.run(() => useContentDiscoveryFeed('VIDEO', 26, { recommendationsActive: active }))!
    await flushPromises()
    expect(feed.items.value.map(item => item.id)).toEqual([2])
    expect(feed.recommendations.items.value.map(item => item.id)).toEqual([1])
    expect(fetchRecommendations).toHaveBeenCalledTimes(1)
    vi.mocked(fetchContentFeed).mockResolvedValueOnce(page(8))
    await feed.softRefresh()
    expect(feed.items.value.map(item => item.id)).toEqual([8])
    expect(feed.recommendations.items.value.map(item => item.id)).toEqual([1])
    expect(fetchRecommendations).toHaveBeenCalledTimes(1)
    active.value = false
    setMockRoute({ query: { category: 'example', sort: 'latest' } })
    await flushPromises()
    expect(fetchRecommendations).toHaveBeenCalledTimes(1)
  })
})
