import { nextTick } from 'vue'
import {
  SEARCH_TAB_TYPE_MAP,
  useSearchResults,
  useSearchSuggestions
} from '../../app/composables/content/useSearch'
import type {
  SearchOverview,
  SearchPage,
  SearchContentItem,
  SearchTopicItem,
  SearchUser,
  SearchResultRequest
} from '../../app/services/search/search'

function makeOverview(): SearchOverview {
  return {
    videos: [],
    musics: [],
    literatures: [],
    galleries: [],
    topics: [],
    users: [],
    videoCount: 0,
    musicCount: 0,
    literatureCount: 0,
    galleryCount: 0,
    topicCount: 0,
    userCount: 0
  }
}

function makeContentPage(items: SearchContentItem[]): SearchPage<SearchContentItem> {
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
})

describe('useSearchResults', () => {
  it('loads overview and stores result on the overview ref', async () => {
    const overview = makeOverview()
    overview.videos = [{
      id: '1',
      authorId: '1',
      authorNickname: null,
      authorAvatar: null,
      title: 'sample',
      summary: null,
      coverUrl: null,
      type: 'VIDEO',
      rating: 'GENERAL',
      tags: [],
      viewCount: 1,
      likeCount: 1,
      createdAt: '2026-05-01T12:00:00',
      updatedAt: '2026-05-02T12:00:00'
    }]
    overview.videoCount = 12

    const fetchOverviewImpl = vi.fn(async () => overview)
    const fetchResultImpl = vi.fn()
    const search = useSearchResults({ fetchOverviewImpl, fetchResultImpl })

    await search.loadOverview('rain')

    expect(search.overview.value.videos).toHaveLength(1)
    expect(search.overview.value.videoCount).toBe(12)
    expect(search.pending.value).toBe(false)
  })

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
        type: req.type,
        rating: 'GENERAL',
        tags: [],
        viewCount: 1,
        likeCount: 1,
        createdAt: '2026-05-01T12:00:00',
        updatedAt: '2026-05-02T12:00:00'
      }]) as never
    })

    const search = useSearchResults({
      fetchOverviewImpl: vi.fn(async () => makeOverview()),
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
    expect(SEARCH_TAB_TYPE_MAP.video).toBe('VIDEO')
    expect(SEARCH_TAB_TYPE_MAP.music).toBe('MUSIC')
    expect(SEARCH_TAB_TYPE_MAP.gallery).toBe('GALLERY')
    expect(SEARCH_TAB_TYPE_MAP.topic).toBe('TOPIC')
    expect(SEARCH_TAB_TYPE_MAP.user).toBe('USER')
  })

  it('reset clears all pages and the overview', async () => {
    const overview = makeOverview()
    overview.videoCount = 9
    const search = useSearchResults({
      fetchOverviewImpl: vi.fn(async () => overview),
      fetchResultImpl: vi.fn(async () => makeContentPage([])) as never
    })

    await search.loadOverview('rain')
    expect(search.overview.value.videoCount).toBe(9)

    search.reset()
    await nextTick()

    expect(search.overview.value.videoCount).toBe(0)
    expect(search.contentPage.value).toBeNull()
    expect(search.userPage.value).toBeNull()
  })
})
