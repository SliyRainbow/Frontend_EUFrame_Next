import { httpFailure } from '../fixtures/api-problem'
import {
  fetchSearchResult,
  fetchSuggestions,
  fetchTrendingTerms,
  normalizeSearchTags,
  type SearchFetcher,
  type SearchPage
} from '../../app/features/discovery/api/search'
import { mapContentSummaryToFeedItem, type ContentSummary } from '../../app/features/content/model/summary'
import { mapContentToMusicTrack } from '../../app/features/content/presentation/feedMappers'

function content(id: number | string, type: ContentSummary['type'] = 'VIDEO'): ContentSummary {
  return {
    id: String(id),
    authorId: '7',
    authorNickname: `作者 ${id}`,
    authorAvatar: `/avatars/${id}.png`,
    title: `示例 ${type} ${id}`,
    summary: '简介',
    coverUrl: `/covers/${type.toLowerCase()}-${id}.jpg`,
    type,
    rating: 'GENERAL',
    tags: ['标签'],
    viewCount: 100 + Number(id),
    likeCount: Number(id),
    createdAt: '2026-05-01T12:00:00',
    updatedAt: '2026-05-02T08:00:00'
  }
}

describe('search service', () => {
  it('preserves preview metadata and keeps empty music credits readable', () => {
    const music: ContentSummary = {
      ...content(9, 'MUSIC'), coverWidth: 640, coverHeight: 480,
      preview: { kind: 'MUSIC', artist: ' ', album: '', durationMs: 185000 },
      publishedAt: '2026-11-05T00:00:00Z', commentCount: 12, favoriteCount: 3
    }
    const card = mapContentSummaryToFeedItem(music)
    expect(card).toMatchObject({ coverWidth: 640, coverHeight: 480, commentCount: 12, favoriteCount: 3, createdAt: music.publishedAt })
    expect(mapContentToMusicTrack(card)).toMatchObject({ artist: '未知音乐人', album: '单曲', duration: '03:05' })
  })
  describe('fetchSuggestions', () => {
    it('returns empty list when keyword is blank without calling backend', async () => {
      const fetcher = vi.fn()
      await expect(fetchSuggestions('   ', { fetcher })).resolves.toEqual([])
      expect(fetcher).not.toHaveBeenCalled()
    })

    it('requests /api/v1/search/suggest with trimmed keyword and unwraps Result', async () => {
      const calls: Array<{ url: string; options: unknown }> = []
      const fetcher = vi.fn(async (url: string, options: unknown) => {
        calls.push({ url, options })
        return { data: ['一', '二'] }
      })

      const items = await fetchSuggestions('  hello  ', { fetcher: fetcher as unknown as SearchFetcher, apiBase: 'http://localhost:8080' })

      expect(items).toEqual(['一', '二'])
      expect(calls[0]).toEqual({
        url: '/api/v1/search/suggest',
        options: { retry: false, baseURL: 'http://localhost:8080', credentials: 'include', query: { keyword: 'hello' } }
      })
    })

    it('throws when backend Result is not successful', async () => {
      const fetcher = vi.fn(async () => (Promise.reject(httpFailure(500, "api.unavailable", 'boom'))))
      await expect(fetchSuggestions('hi', { fetcher: fetcher as unknown as SearchFetcher })).rejects.toThrow('boom')
    })
  })

  describe('fetchTrendingTerms', () => {
    it('requests /api/v1/search/trending with bounded limit and normalizes tagId and blank items', async () => {
      const calls: Array<{ url: string; options: unknown }> = []
      const fetcher = vi.fn(async (url: string, options: unknown) => {
        calls.push({ url, options })
        return {
          data: [
            { term: ' 动画 ', tagId: '9007199254740993', count: 12, score: 8.5 },
            { term: '   ', tagId: '1', count: 5, score: 4.0 },
            { term: '音乐', tagId: null, count: 7, score: 6.1 }
          ]
        }
      })

      const items = await fetchTrendingTerms(25, {
        fetcher: fetcher as unknown as SearchFetcher,
        apiBase: 'http://localhost:8080'
      })

      expect(items).toEqual([
        { term: '动画', tagId: '9007199254740993', count: 12, score: 8.5 },
        { term: '音乐', tagId: null, count: 7, score: 6.1 }
      ])
      expect(calls[0]).toEqual({
        url: '/api/v1/search/trending',
        options: { retry: false, baseURL: 'http://localhost:8080', credentials: 'include', query: { limit: 10 } }
      })
    })

    it('clamps low limits to 1 and rejects when backend fails', async () => {
      const fetcher = vi.fn(async () => ({ data: [] }))
      await fetchTrendingTerms(0, { fetcher: fetcher as unknown as SearchFetcher })
      expect(fetcher).toHaveBeenCalledWith('/api/v1/search/trending', {
        retry: false,
        credentials: 'include',
        query: { limit: 1 }
      })

      const failingFetcher = vi.fn(async () => Promise.reject(httpFailure(503, 'api.unavailable', 'down')))
      await expect(fetchTrendingTerms(10, { fetcher: failingFetcher as unknown as SearchFetcher })).rejects.toThrow('down')
    })
  })

  describe('fetchSearchResult', () => {
    it('forwards keyword/type/page/size and unwraps Page payload', async () => {
      const fetcher = vi.fn(async () => ({ data: {
          content: [content(1)],
          totalElements: 30,
          totalPages: 2,
          number: 1,
          size: 20,
          first: false,
          last: true
        } as SearchPage<ContentSummary> }))

      const page = await fetchSearchResult<ContentSummary>(
        { keyword: 'star', type: 'VIDEO', page: 2, size: 20 },
        { fetcher: fetcher as unknown as SearchFetcher }
      )

      expect(page.totalElements).toBe(30)
      expect(page.content).toHaveLength(1)
      expect(fetcher).toHaveBeenCalledWith('/api/v1/search/result', {
        retry: false,
        credentials: 'include',
        query: { keyword: 'star', type: 'VIDEO', page: 2, size: 20 }
      })
    })

    it('loads a mixed article page in backend order without dropping type-specific metadata', async () => {
      const items: ContentSummary[] = [
        { ...content('9007199254740993', 'GAME'), preview: { kind: 'GAME', engine: 'Unity' } },
        { ...content('9007199254740992', 'MUSIC'), preview: { kind: 'MUSIC', artist: 'Artist', album: 'Album', durationMs: 185000 } },
        content(7, 'VIDEO')
      ]
      const fetcher = vi.fn(async () => ({ data: {
        content: items, totalElements: 23, totalPages: 2, number: 1, size: 20, first: false, last: true
      } }))
      const page = await fetchSearchResult<ContentSummary>(
        { keyword: ' mixed ', type: 'ALL', page: 2 }, { fetcher: fetcher as unknown as SearchFetcher }
      )
      expect(fetcher).toHaveBeenCalledWith('/api/v1/search/result', {
        retry: false,
        credentials: 'include', query: { keyword: 'mixed', type: 'ALL', page: 2, size: 20 }
      })
      expect(page.content).toEqual(items)
      expect(page.totalElements).toBe(23)
    })

    it('returns empty page when keyword is blank without backend call', async () => {
      const fetcher = vi.fn()
      const page = await fetchSearchResult({ keyword: '   ', type: 'USER' }, { fetcher })
      expect(page.content).toEqual([])
      expect(page.totalElements).toBe(0)
      expect(fetcher).not.toHaveBeenCalled()
    })

    it('serializes sort, publishedWithin, tags, and excludeTags while normalizing limits', async () => {
      const fetcher = vi.fn(async () => ({ data: {
        content: [content(1, 'LITERATURE')], totalElements: 1, totalPages: 1, number: 0, size: 20, first: true, last: true
      } }))

      await fetchSearchResult<ContentSummary>({
        keyword: '',
        tags: [' Fluttershy ', 'Twilight', 'fluttershy', 'x'.repeat(61)],
        excludeTags: ['ship-a', 'SHIP-A', 'ship-b'],
        sort: 'POPULAR',
        publishedWithin: 'MONTH',
        type: 'LITERATURE',
        page: 1,
        size: 20
      }, { fetcher: fetcher as unknown as SearchFetcher })

      expect(fetcher).toHaveBeenCalledWith('/api/v1/search/result', {
        retry: false,
        credentials: 'include',
        query: {
          tags: 'Fluttershy,Twilight',
          excludeTags: 'ship-a,ship-b',
          sort: 'POPULAR',
          publishedWithin: 'MONTH',
          type: 'LITERATURE',
          page: 1,
          size: 20
        }
      })
    })

    it('keeps legacy tag parameter backward-compatible and merges it when tags array is also provided', async () => {
      const fetcher = vi.fn(async () => ({ data: {
        content: [], totalElements: 0, totalPages: 0, number: 0, size: 20, first: true, last: true
      } }))

      await fetchSearchResult({ keyword: '', tag: 'legacy-tag', type: 'ALL' }, { fetcher: fetcher as unknown as SearchFetcher })
      expect(fetcher).toHaveBeenLastCalledWith('/api/v1/search/result', {
        retry: false,
        credentials: 'include',
        query: { tag: 'legacy-tag', type: 'ALL', page: 1, size: 20 }
      })

      await fetchSearchResult({ keyword: '', tag: 'legacy-tag', tags: ['second-tag'], type: 'ALL' }, { fetcher: fetcher as unknown as SearchFetcher })
      expect(fetcher).toHaveBeenLastCalledWith('/api/v1/search/result', {
        retry: false,
        credentials: 'include',
        query: { tags: 'legacy-tag,second-tag', type: 'ALL', page: 1, size: 20 }
      })
    })

    it('returns empty page when only excludeTags are set without keyword or included tags', async () => {
      const fetcher = vi.fn()
      const page = await fetchSearchResult({ keyword: ' ', excludeTags: ['spoiler'], type: 'ALL' }, { fetcher })
      expect(page.content).toEqual([])
      expect(fetcher).not.toHaveBeenCalled()
    })

    it('caps normalized tag lists at 10 items and drops entries longer than 60 chars', () => {
      const input = Array.from({ length: 14 }, (_, idx) => `tag-${idx + 1}`)
      input.splice(2, 0, 'a'.repeat(61), 'TAG-1')
      expect(normalizeSearchTags(input)).toEqual([
        'tag-1', 'tag-2', 'tag-3', 'tag-4', 'tag-5',
        'tag-6', 'tag-7', 'tag-8', 'tag-9', 'tag-10'
      ])
    })
  })

  describe('mapContentSummaryToFeedItem', () => {
    it('preserves the author directory projection for content cards', () => {
      const dto = mapContentSummaryToFeedItem(content(99))
      expect(dto.id).toBe('99')
      expect(dto.title).toContain('示例')
      expect(dto.authorNickname).toBe('作者 99')
      expect(dto.authorAvatar).toBe('/avatars/99.png')
      expect(dto.preview).toBeNull()
      expect(dto.commentCount).toBe(0)
      expect(dto.favoriteCount).toBe(0)
      expect(dto.tags).toEqual(['标签'])
    })

    it('drops unsafe image protocols at the API-to-card boundary', () => {
      const dto = mapContentSummaryToFeedItem({
        ...content('9007199254740993'),
        coverUrl: 'javascript:alert(1)',
        authorAvatar: 'data:text/html,alert(1)'
      })

      expect(dto.coverUrl).toBe('')
      expect(dto.authorAvatar).toBe('')
    })
  })
})
