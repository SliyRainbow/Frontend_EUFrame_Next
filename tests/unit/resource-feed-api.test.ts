import { fetchResourceFeed, type ResourceListDTO } from '../../app/services/content/resource-feed'

function resource(id: number): ResourceListDTO {
  return {
    id,
    authorId: 1,
    title: 'Video',
    coverUrl: null,
    summary: null,
    type: 'VIDEO',
    viewCount: 1,
    likeCount: 1,
    price: null,
    createdAt: '2026-05-01T18:00:00',
    authorNickname: '作者',
    authorAvatar: null,
    extraAttrs: {},
    tags: []
  }
}

describe('fetchResourceFeed', () => {
  it('requests backend cursor feed and unwraps Result data', async () => {
    const calls: Array<{ url: string; options: unknown }> = []
    const fetcher = vi.fn(async (url: string, options: unknown) => {
      calls.push({ url, options })
      return {
        code: 200,
        message: 'success',
        data: {
          items: [resource(1)],
          nextCursor: 'next-token',
          hasMore: true,
          size: 12
        }
      }
    })

    const page = await fetchResourceFeed({ type: 'video', sort: 'popular', cursor: 'cursor-token', size: 12 }, fetcher)

    expect(page.items).toHaveLength(1)
    expect(page.nextCursor).toBe('next-token')
    expect(page.hasMore).toBe(true)
    expect(calls[0]).toEqual({
      url: '/api/content/resources',
      options: {
        query: {
          type: 'video',
          sort: 'popular',
          cursor: 'cursor-token',
          size: 12
        }
      }
    })
  })

  it('throws when backend Result is not successful', async () => {
    const fetcher = vi.fn(async () => ({
      code: 500,
      message: 'boom',
      data: { items: [], nextCursor: null, hasMore: false, size: 20 }
    }))

    await expect(fetchResourceFeed({ type: 'video' }, fetcher)).rejects.toThrow('boom')
  })

  it('passes apiBase as fetch baseURL when provided', async () => {
    const fetcher = vi.fn(async () => ({
      code: 200,
      data: { items: [], nextCursor: null, hasMore: false, size: 20 }
    }))

    await fetchResourceFeed({ type: 'video' }, fetcher, 'http://localhost:8080')

    expect(fetcher).toHaveBeenCalledWith('/api/content/resources', {
      baseURL: 'http://localhost:8080',
      query: { type: 'video' }
    })
  })
})
