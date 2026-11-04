import {
  fetchSearchOverview,
  fetchSearchResult,
  fetchSuggestions,
  mapSearchContentToFeedItem,
  type SearchOverview,
  type SearchPage,
  type SearchContentItem,
  type SearchUser,
  type SearchFetcher
} from '../../app/services/search/search'

function content(id: number | string, type: SearchContentItem['type'] = 'VIDEO'): SearchContentItem {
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

function user(id: number | string): SearchUser {
  return {
    id: String(id),
    nickname: `用户 ${id}`,
    username: `user_${id}`,
    avatar: null,
    bio: 'hi',
    level: 3
  }
}

describe('search service', () => {
  describe('fetchSuggestions', () => {
    it('returns empty list when keyword is blank without calling backend', async () => {
      const fetcher = vi.fn()
      await expect(fetchSuggestions('   ', { fetcher })).resolves.toEqual([])
      expect(fetcher).not.toHaveBeenCalled()
    })

    it('requests /api/search/suggest with trimmed keyword and unwraps Result', async () => {
      const calls: Array<{ url: string; options: unknown }> = []
      const fetcher = vi.fn(async (url: string, options: unknown) => {
        calls.push({ url, options })
        return { code: 200, message: 'ok', data: ['一', '二'] }
      })

      const items = await fetchSuggestions('  hello  ', { fetcher: fetcher as unknown as SearchFetcher, apiBase: 'http://localhost:8080' })

      expect(items).toEqual(['一', '二'])
      expect(calls[0]).toEqual({
        url: '/api/search/suggest',
        options: { baseURL: 'http://localhost:8080', query: { keyword: 'hello' } }
      })
    })

    it('throws when backend Result is not successful', async () => {
      const fetcher = vi.fn(async () => ({ code: 500, message: 'boom', data: [] }))
      await expect(fetchSuggestions('hi', { fetcher: fetcher as unknown as SearchFetcher })).rejects.toThrow('boom')
    })
  })

  describe('fetchSearchOverview', () => {
    it('returns an empty overview when keyword is blank without backend call', async () => {
      const fetcher = vi.fn()
      const overview = await fetchSearchOverview('', { fetcher })
      expect(overview.videos).toEqual([])
      expect(overview.userCount).toBe(0)
      expect(fetcher).not.toHaveBeenCalled()
    })

    it('normalizes nullable fields from backend response', async () => {
      const fetcher = vi.fn(async () => ({
        code: 200,
        data: {
          videos: [content(1)],
          musics: null,
          galleries: undefined,
          users: [user(2)],
          videoCount: 12,
          musicCount: null,
          galleryCount: undefined,
          userCount: 1
        } as unknown as SearchOverview
      }))

      const overview = await fetchSearchOverview('rain', { fetcher: fetcher as unknown as SearchFetcher })

      expect(overview.videos).toHaveLength(1)
      expect(overview.musics).toEqual([])
      expect(overview.galleries).toEqual([])
      expect(overview.users[0]?.nickname).toBe('用户 2')
      expect(overview.videoCount).toBe(12)
      expect(overview.musicCount).toBe(0)
      expect(overview.galleryCount).toBe(0)
      expect(fetcher).toHaveBeenCalledWith('/api/search/overview', { query: { keyword: 'rain' } })
    })

    it('maps the novel group, and treats a backend without it as empty', async () => {
      const withNovels = vi.fn(async () => ({ code: 200, data: { literatures: [content(5)], literatureCount: 7 } as unknown as SearchOverview }))
      const overview = await fetchSearchOverview('rain', { fetcher: withNovels as unknown as SearchFetcher })
      expect(overview.literatures.map(item => item.id)).toEqual(['5'])
      expect(overview.literatureCount).toBe(7)

      const older = vi.fn(async () => ({ code: 200, data: { videos: [] } as unknown as SearchOverview }))
      const fallback = await fetchSearchOverview('rain', { fetcher: older as unknown as SearchFetcher })
      expect(fallback.literatures).toEqual([])
      expect(fallback.literatureCount).toBe(0)
    })
  })

  describe('fetchSearchResult', () => {
    it('forwards keyword/type/page/size and unwraps Page payload', async () => {
      const fetcher = vi.fn(async () => ({
        code: 200,
        data: {
          content: [content(1)],
          totalElements: 30,
          totalPages: 2,
          number: 1,
          size: 20,
          first: false,
          last: true
        } as SearchPage<SearchContentItem>
      }))

      const page = await fetchSearchResult<SearchContentItem>(
        { keyword: 'star', type: 'VIDEO', page: 2, size: 20 },
        { fetcher: fetcher as unknown as SearchFetcher }
      )

      expect(page.totalElements).toBe(30)
      expect(page.content).toHaveLength(1)
      expect(fetcher).toHaveBeenCalledWith('/api/search/result', {
        query: { keyword: 'star', type: 'VIDEO', page: 2, size: 20 }
      })
    })

    it('returns empty page when keyword is blank without backend call', async () => {
      const fetcher = vi.fn()
      const page = await fetchSearchResult({ keyword: '   ', type: 'USER' }, { fetcher })
      expect(page.content).toEqual([])
      expect(page.totalElements).toBe(0)
      expect(fetcher).not.toHaveBeenCalled()
    })
  })

  describe('mapSearchContentToFeedItem', () => {
    it('preserves the author directory projection for content cards', () => {
      const dto = mapSearchContentToFeedItem(content(99))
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
      const dto = mapSearchContentToFeedItem({
        ...content('9007199254740993'),
        coverUrl: 'javascript:alert(1)',
        authorAvatar: 'data:text/html,alert(1)'
      })

      expect(dto.coverUrl).toBe('')
      expect(dto.authorAvatar).toBe('')
    })
  })
})
