import { effectScope, nextTick } from 'vue'
import {
  SEARCH_TAB_TYPE_MAP,
  useSearchResults,
  useSearchSuggestions,
  useSearchTrending
} from '../../app/composables/search/useSearch'
import type { fetchSearchOverview, SearchOverviewCounts, SearchPage, SearchTopicItem, SearchUser, SearchResultRequest, TrendingTerm } from '../../app/features/discovery/api/search'
import type { ContentSummary } from '../../app/features/content/model/summary'

function makeContentPage(items: ContentSummary[]): SearchPage<ContentSummary> {
  return {
    content: items,
    totalElements: items.length,
    totalPages: 1,
    number: 0,
    size: items.length,
    first: true,
    last: true
  }
}

function makeTopicPage(items: SearchTopicItem[]): SearchPage<SearchTopicItem> {
  return {
    content: items,
    totalElements: items.length,
    totalPages: 1,
    number: 0,
    size: items.length,
    first: true,
    last: true
  }
}

function makeUserPage(items: SearchUser[]): SearchPage<SearchUser> {
  return {
    content: items,
    totalElements: items.length,
    totalPages: 1,
    number: 0,
    size: items.length,
    first: true,
    last: true
  }
}

describe('useSearchSuggestions', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('debounces consecutive run calls and only fires the last one', async () => {
    const fetchSuggestionsImpl = vi.fn(async () => ['rain', 'rainbow'])
    const { suggestions, run } = useSearchSuggestions({ debounceMs: 200, fetchSuggestionsImpl })

    run('r')
    run('ra')
    run('rai')
    expect(fetchSuggestionsImpl).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(199)
    expect(fetchSuggestionsImpl).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(2)
    await vi.runAllTicks()
    await Promise.resolve()
    await Promise.resolve()

    expect(fetchSuggestionsImpl).toHaveBeenCalledTimes(1)
    expect(fetchSuggestionsImpl).toHaveBeenCalledWith('rai', expect.anything())
    expect(suggestions.value).toEqual(['rain', 'rainbow'])
  })

  it('clears suggestions when keyword goes empty without firing the backend', () => {
    const fetchSuggestionsImpl = vi.fn(async () => [])
    const { suggestions, run } = useSearchSuggestions({ debounceMs: 200, fetchSuggestionsImpl })

    run('rai')
    run('   ')

    expect(fetchSuggestionsImpl).not.toHaveBeenCalled()
    expect(suggestions.value).toEqual([])
  })

  it('discards in-flight responses when a newer request arrives', async () => {
    let resolveFirst: ((value: string[]) => void) | null = null
    const fetchSuggestionsImpl = vi.fn((keyword: string) => {
      if (keyword === 'old') {
        return new Promise<string[]>((resolve) => {
          resolveFirst = resolve
        })
      }
      return Promise.resolve(['new-1'])
    })

    const { suggestions, run } = useSearchSuggestions({ debounceMs: 100, fetchSuggestionsImpl })

    run('old')
    await vi.advanceTimersByTimeAsync(101)

    run('new')
    await vi.advanceTimersByTimeAsync(101)
    await Promise.resolve()
    await Promise.resolve()
    expect(suggestions.value).toEqual(['new-1'])

    resolveFirst?.(['old-late-1'])
    await Promise.resolve()
    await Promise.resolve()
    expect(suggestions.value).toEqual(['new-1'])
  })

  it('invalidates the old response before the next debounce fires', async () => {
    let finish!: (items: string[]) => void
    const fetchSuggestionsImpl = vi.fn(() => new Promise<string[]>((resolve) => { finish = resolve }))
    const search = useSearchSuggestions({ debounceMs: 200, fetchSuggestionsImpl })
    search.run('old')
    await vi.advanceTimersByTimeAsync(200)
    search.run('new')
    finish(['obsolete'])
    await Promise.resolve()
    await Promise.resolve()
    expect(search.suggestions.value).toEqual([])
    expect(fetchSuggestionsImpl).toHaveBeenCalledTimes(1)
    search.reset()
  })
})

describe('useSearchResults', () => {
  it('separates content, topic and user pages depending on type', async () => {
    const fetchResultImpl = vi.fn(async (req: SearchResultRequest) => {
      if (req.type === 'USER') return makeUserPage([{ id: '1', nickname: 'a', username: 'a', avatar: null, bio: null, level: 1 }]) as never
      if (req.type === 'TOPIC') return makeTopicPage([{
        id: '1',
        boardSlug: 'general',
        boardName: '聊天灌水',
        title: 'sample topic',
        excerpt: 'sample excerpt',
        authorId: '1',
        authorNickname: null,
        authorAvatar: null,
        viewCount: 1,
        replyCount: 1,

        lastReplyAt: '2026-05-02T12:00:00',
        createdAt: '2026-05-01T12:00:00'
      }]) as never
      return makeContentPage([{
        id: '1',
        authorId: '1',
        authorNickname: null,
        authorAvatar: null,
        title: 'sample',
        summary: null,
        coverUrl: null,
        type: req.type === 'ALL' ? 'VIDEO' : req.type,
        rating: 'GENERAL',
        tags: [],
        viewCount: 1,
        likeCount: 1,
        createdAt: '2026-05-01T12:00:00',
        updatedAt: '2026-05-02T12:00:00'
      }]) as never
    })

    const search = useSearchResults({
      fetchResultImpl: fetchResultImpl as never
    })

    await search.loadByType({ keyword: 'rain', type: 'VIDEO', page: 1, size: 20 })
    expect(search.contentPage.value?.content).toHaveLength(1)
    expect(search.topicPage.value).toBeNull()
    expect(search.userPage.value).toBeNull()

    await search.loadByType({ keyword: 'rain', type: 'TOPIC', page: 1, size: 20 })
    expect(search.topicPage.value?.content).toHaveLength(1)
    expect(search.contentPage.value).toBeNull()
    expect(search.userPage.value).toBeNull()

    await search.loadByType({ keyword: 'rain', type: 'USER', page: 1, size: 20 })
    expect(search.userPage.value?.content).toHaveLength(1)
    expect(search.contentPage.value).toBeNull()
    expect(search.topicPage.value).toBeNull()
  })

  it('SEARCH_TAB_TYPE_MAP exposes uppercase backend types', () => {
    expect(SEARCH_TAB_TYPE_MAP.all).toBe('ALL')
    expect(SEARCH_TAB_TYPE_MAP.video).toBe('VIDEO')
    expect(SEARCH_TAB_TYPE_MAP.music).toBe('MUSIC')
    expect(SEARCH_TAB_TYPE_MAP.gallery).toBe('GALLERY')
    expect(SEARCH_TAB_TYPE_MAP.topic).toBe('TOPIC')
    expect(SEARCH_TAB_TYPE_MAP.user).toBe('USER')
    expect(SEARCH_TAB_TYPE_MAP.game).toBe('GAME')
  })

  it('shares request ownership across mixed and category results, including pending and empty state', async () => {
    let finishMixed!: (value: SearchPage<ContentSummary>) => void
    let finishMusic!: (value: SearchPage<ContentSummary>) => void
    const fetchResultImpl = vi.fn((request: SearchResultRequest) => new Promise<SearchPage<ContentSummary>>((resolve) => {
      if (request.type === 'ALL') finishMixed = resolve
      else finishMusic = resolve
    }))
    const search = useSearchResults({ fetchResultImpl: fetchResultImpl as never })
    const old = search.loadByType({ keyword: 'previous', type: 'ALL' })
    const current = search.loadByType({ keyword: 'new', type: 'MUSIC' })
    finishMixed(makeContentPage([{ id: 'old-video', type: 'VIDEO' } as ContentSummary]))
    await old
    expect(search.pending.value).toBe(true)
    expect(search.loaded.value).toBe(false)
    expect(search.contentPage.value).toBeNull()
    finishMusic(makeContentPage([]))
    await current
    expect(search.loaded.value).toBe(true)
    expect(search.pending.value).toBe(false)
    expect(search.contentPage.value?.content).toEqual([])
  })

  it('clears the previous category synchronously and cancels requests on disposal', async () => {
    let finish!: (value: SearchPage<ContentSummary>) => void
    const fetcher = vi.fn(() => new Promise<SearchPage<ContentSummary>>((resolve) => { finish = resolve }))
    const scope = effectScope()
    const search = scope.run(() => useSearchResults({ fetchResultImpl: fetcher as never }))!
    search.contentPage.value = makeContentPage([{ id: 'old-video', type: 'VIDEO' } as ContentSummary])
    const pending = search.loadByType({ keyword: 'new', type: 'MUSIC' })
    expect(search.contentPage.value).toBeNull()
    const options = fetcher.mock.calls[0] as unknown as [unknown, { signal: AbortSignal }]
    scope.stop()
    expect(options[1].signal.aborted).toBe(true)
    finish(makeContentPage([]))
    await pending
    expect(search.loaded.value).toBe(false)
    expect(search.contentPage.value).toBeNull()
  })

  it('keeps keyword counts while paginating or switching categories', async () => {
    const counts: SearchOverviewCounts = {
      videoCount: 3, musicCount: 2, galleryCount: 0, literatureCount: 0, gameCount: 0, topicCount: 1, userCount: 0
    }
    let finishOverview!: (value: SearchOverviewCounts) => void
    const fetchOverviewImpl = vi.fn<typeof fetchSearchOverview>()
      .mockImplementation(() => new Promise((resolve) => { finishOverview = resolve }))
    const fetchResultImpl = vi.fn(async () => makeContentPage([]))
    const search = useSearchResults({ fetchOverviewImpl, fetchResultImpl: fetchResultImpl as never })

    const pendingOverview = search.loadOverview('rain')
    await search.loadByType({ keyword: 'rain', type: 'ALL', page: 2 })
    expect(fetchOverviewImpl.mock.calls[0]?.[1]?.signal?.aborted).toBe(false)
    finishOverview(counts)
    await pendingOverview
    expect(search.overview.value).toEqual(counts)

    await search.loadByType({ keyword: 'rain', type: 'MUSIC' })
    expect(search.overview.value).toEqual(counts)
    expect(fetchOverviewImpl).toHaveBeenCalledTimes(1)

    const obsoleteOverview = search.loadOverview('another keyword')
    await search.loadOverview('')
    expect(fetchOverviewImpl.mock.calls[1]?.[1]?.signal?.aborted).toBe(true)
    finishOverview(counts)
    await obsoleteOverview
    expect(search.overview.value).toBeNull()
  })

  it('loads mixed results and clears all pages on reset', async () => {
    const mixed = makeContentPage([
      { id: '1', type: 'VIDEO' } as ContentSummary,
      { id: '2', type: 'MUSIC' } as ContentSummary
    ])
    const fetchResultImpl = vi.fn(async () => mixed)
    const search = useSearchResults({ fetchResultImpl: fetchResultImpl as never })
    await search.loadByType({ keyword: 'rain', type: 'ALL' })
    expect(search.contentPage.value).toEqual(mixed)
    expect(search.topicPage.value).toBeNull()
    expect(search.userPage.value).toBeNull()

    search.reset()
    await nextTick()
    expect(search.contentPage.value).toBeNull()
    expect(search.userPage.value).toBeNull()
    expect(search.loaded.value).toBe(false)
  })
})

describe('useSearchTrending', () => {
  it('loads trending terms and degrades gracefully to empty list when the request fails', async () => {
    const sample: TrendingTerm[] = [
      { term: '动画', tagId: '101', count: 15, score: 9.5 },
      { term: '音乐', tagId: '102', count: 9, score: 6.2 }
    ]
    const fetchTrendingImpl = vi.fn(async () => sample)
    const trending = useSearchTrending({ fetchTrendingImpl })

    await trending.load(8)
    expect(fetchTrendingImpl).toHaveBeenCalledWith(8, expect.objectContaining({ signal: expect.any(AbortSignal) }))
    expect(trending.terms.value).toEqual(sample)
    expect(trending.loaded.value).toBe(true)
    expect(trending.error.value).toBeNull()

    fetchTrendingImpl.mockRejectedValueOnce(new Error('network error'))
    await trending.load()
    expect(trending.terms.value).toEqual([])
    expect(trending.error.value).toBeInstanceOf(Error)
    expect(trending.pending.value).toBe(false)
  })

  it('aborts in-flight trending request on scope disposal', async () => {
    let finish!: (value: TrendingTerm[]) => void
    const fetchTrendingImpl = vi.fn(() => new Promise<TrendingTerm[]>((resolve) => { finish = resolve }))
    const scope = effectScope()
    const trending = scope.run(() => useSearchTrending({ fetchTrendingImpl }))!

    const pending = trending.load()
    const options = fetchTrendingImpl.mock.calls[0] as unknown as [number, { signal: AbortSignal }]
    scope.stop()
    expect(options[1].signal.aborted).toBe(true)

    finish([{ term: 'late', tagId: '1', count: 1, score: 1 }])
    await pending
    expect(trending.terms.value).toEqual([])
  })
})
