import {
  fetchBackendVideoDetail,
  fetchVideoComments,
  fetchVideoDanmaku,
  fetchVideoDetail,
  fetchVideoStats,
  mapBackendToVideoDetail,
  type BackendComment,
  type BackendDanmakuDTO,
  type BackendResourceDetailDTO,
  type VideoDetailFetcher
} from '../../app/services/content/video-detail'

function detailPayload(overrides: Partial<BackendResourceDetailDTO['resource']> = {}): BackendResourceDetailDTO {
  return {
    resource: {
      id: 42,
      authorId: 7,
      title: '后端真实视频',
      content: '<p>内容</p>',
      summary: '简介内容',
      coverUrl: 'https://cdn.local/cover.jpg',
      type: 'VIDEO',
      rating: 'E',
      topicId: null,
      tags: ['标签A', '标签B'],
      extraAttrs: { duration: '12:34' },
      price: 0,
      status: 1,
      viewCount: 23456,
      likeCount: 99,
      createdAt: '2026-05-10T08:30:00',
      updatedAt: '2026-05-10T08:30:00',
      ...overrides
    },
    files: [
      {
        id: 1,
        resourceId: 42,
        fileName: '第 1 集',
        fileUrl: 'https://cdn.local/episode-1.mp4',
        fileSize: 12345,
        fileType: 'video/mp4',
        sortOrder: 1,
        createdAt: '2026-05-10T08:30:00'
      },
      {
        id: 2,
        resourceId: 42,
        fileName: '第 2 集',
        fileUrl: 'https://cdn.local/episode-2.mp4',
        fileSize: 12345,
        fileType: 'video/mp4',
        sortOrder: 2,
        createdAt: '2026-05-10T08:30:00'
      }
    ],
    author: {
      id: 7,
      nickname: '后端创作者',
      username: 'creator007',
      avatar: 'https://cdn.local/avatar.png',
      isFollowing: true
    },
    liked: false,
    collected: false,
    commentCount: 2,
    favoriteCount: 5
  }
}

describe('mapBackendToVideoDetail', () => {
  it('maps a real ResourceDetailDTO payload into the front-end VideoDetailDTO', () => {
    const danmaku = [
      { text: '前排打卡', time: 1.5, color: '#ff66cc', mode: 0 as const },
      { text: '顶部', time: 2.0, color: '#FFFFFF', mode: 1 as const }
    ]
    const detail = mapBackendToVideoDetail(detailPayload(), { danmaku })

    expect(detail.id).toBe('42')
    expect(detail.title).toBe('后端真实视频')
    expect(detail.publishedAt).toBe('2026/05/10')
    expect(detail.views).toBe('2.3万')
    expect(detail.likes).toBe('99')
    expect(detail.description).toBe('<p>内容</p>')
    expect(detail.tags).toEqual(['标签A', '标签B'])
    expect(detail.player.sourceUrl).toBe('https://cdn.local/episode-1.mp4')
    expect(detail.player.posterUrl).toBe('https://cdn.local/cover.jpg')
    expect(detail.player.duration).toBe('12:34')
    expect(detail.player.danmakuCount).toBe(2)
    expect(detail.author.nickname).toBe('后端创作者')
    expect(detail.author.followed).toBe(true)
    expect(detail.episodes).toHaveLength(2)
    expect(detail.episodes[0]).toMatchObject({ id: '1', title: '第 1 集', active: true, sourceUrl: 'https://cdn.local/episode-1.mp4' })
    expect(detail.danmaku).toEqual(danmaku)
    expect(detail.actions[0]).toMatchObject({ key: 'like', count: '99' })
    expect(detail.actions[1]).toMatchObject({ key: 'favorite', count: '5' })
    expect(detail.actions[2]).toMatchObject({ key: 'comment', count: '2' })
  })

  it('falls back gracefully when summary/content/tags are empty', () => {
    const payload = detailPayload({ summary: '', content: '<p>内容</p>', tags: [] })
    const detail = mapBackendToVideoDetail(payload)

    expect(detail.description).toBe('<p>内容</p>')
    expect(detail.tags).toEqual(['VIDEO'])
    expect(detail.danmaku).toEqual([])
    expect(detail.comments).toEqual([])
  })

  it('omits episode list when only a single video file is attached', () => {
    const payload = detailPayload()
    payload.files = [payload.files![0]!]

    const detail = mapBackendToVideoDetail(payload)

    expect(detail.episodes).toEqual([])
    expect(detail.player.sourceUrl).toBe('https://cdn.local/episode-1.mp4')
  })

  it('uses the author username when nickname is missing', () => {
    const payload = detailPayload()
    payload.author = { id: 7, nickname: '   ', username: 'creator007', avatar: null, isFollowing: false }

    const detail = mapBackendToVideoDetail(payload)

    expect(detail.author.nickname).toBe('creator007')
    expect(detail.author.avatarUrl).toBe('')
    expect(detail.author.followed).toBe(false)
  })
})

describe('fetchBackendVideoDetail', () => {
  it('hits /api/content/resources/{id} and unwraps Result.data', async () => {
    const calls: Array<{ url: string; options: unknown }> = []
    const fetcher = vi.fn(async (url: string, options: unknown) => {
      calls.push({ url, options })
      return { code: 200, data: detailPayload() }
    }) as unknown as VideoDetailFetcher

    const detail = await fetchBackendVideoDetail('42', { fetcher, apiBase: 'http://localhost:8080' })

    expect(detail.resource.id).toBe(42)
    expect(calls[0]).toEqual({
      url: '/api/content/resources/42',
      options: { baseURL: 'http://localhost:8080', credentials: 'include' }
    })
  })

  it('forwards the auth token as a Bearer Authorization header', async () => {
    const fetcher = vi.fn(async () => ({ code: 200, data: detailPayload() })) as unknown as VideoDetailFetcher

    await fetchBackendVideoDetail('42', { fetcher, authToken: 'secret-token' })

    expect(fetcher).toHaveBeenCalledWith('/api/content/resources/42', {
      headers: { Authorization: 'Bearer secret-token' },
      credentials: 'include'
    })
  })

  it('encodes ids that contain path-unsafe characters', async () => {
    const fetcher = vi.fn(async () => ({ code: 200, data: detailPayload() })) as unknown as VideoDetailFetcher

    await fetchBackendVideoDetail('foo/bar', { fetcher })

    const [url] = (fetcher as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, unknown]
    expect(url).toBe('/api/content/resources/foo%2Fbar')
  })

  it('throws when backend Result returns a non-200 code', async () => {
    const fetcher = vi.fn(async () => ({ code: 404, message: '目标资源不存在', data: null })) as unknown as VideoDetailFetcher

    await expect(fetchBackendVideoDetail('999', { fetcher })).rejects.toThrow('目标资源不存在')
  })
})

describe('fetchVideoDanmaku', () => {
  it('hits /api/content/resources/{id}/danmaku and normalises records into VideoDanmakuDTO', async () => {
    const fetcher = vi.fn(async () => ({
      code: 200,
      data: [
        { text: '滚动', time: 1, color: 'ff0000', mode: 0, userId: 1, resourceId: 42 },
        { text: '顶部', time: 3, color: '#00ff00', mode: 1, userId: 1, resourceId: 42 },
        { text: '底部', time: 7, color: null, mode: 9, userId: 1, resourceId: 42 }
      ] satisfies BackendDanmakuDTO[]
    })) as unknown as VideoDetailFetcher

    const danmaku = await fetchVideoDanmaku('42', { fetcher })

    expect(danmaku).toEqual([
      { text: '滚动', time: 1, color: '#ff0000', mode: 0 },
      { text: '顶部', time: 3, color: '#00ff00', mode: 1 },
      { text: '底部', time: 7, color: '#FFFFFF', mode: 0 }
    ])
    const [url] = (fetcher as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, unknown]
    expect(url).toBe('/api/content/resources/42/danmaku')
  })

  it('returns an empty list when payload data is null', async () => {
    const fetcher = vi.fn(async () => ({ code: 200, data: null })) as unknown as VideoDetailFetcher

    await expect(fetchVideoDanmaku('42', { fetcher })).resolves.toEqual([])
  })
})

describe('fetchVideoComments', () => {
  it('hits /api/content/resources/{id}/comments and normalises records into VideoCommentDTO', async () => {
    const fetcher = vi.fn(async () => ({
      code: 200,
      data: [
        {
          id: 1,
          resourceId: 42,
          userId: 7,
          content: '很棒的视频',
          likeCount: 12,
          createTime: '2026-05-10T08:30:00',
          parentId: null,
          replyToUserId: null,
          user: { id: 7, nickname: '路人甲', username: 'guest7', avatar: 'https://cdn.local/u7.png' }
        }
      ] satisfies BackendComment[]
    })) as unknown as VideoDetailFetcher

    const comments = await fetchVideoComments('42', { fetcher, authToken: 'secret' })

    expect(comments).toHaveLength(1)
    expect(comments[0]).toMatchObject({
      id: '1',
      author: '路人甲',
      avatarUrl: 'https://cdn.local/u7.png',
      content: '很棒的视频',
      likes: 12
    })
    expect(comments[0]!.postedAt.startsWith('2026-05-10')).toBe(true)
    expect(fetcher).toHaveBeenCalledWith('/api/content/resources/42/comments', {
      headers: { Authorization: 'Bearer secret' },
      credentials: 'include'
    })
  })
})

describe('fetchVideoDetail (aggregated)', () => {  it('combines detail + danmaku + comments into a single VideoDetailDTO', async () => {
    const fetcher = vi.fn(async (url: string) => {
      if (url === '/api/content/resources/42') {
        return { code: 200, data: detailPayload() }
      }
      if (url === '/api/content/resources/42/danmaku') {
        return {
          code: 200,
          data: [{ text: '热评', time: 5, color: '#ffff00', mode: 0, userId: 1, resourceId: 42 }]
        }
      }
      if (url === '/api/content/resources/42/comments') {
        return {
          code: 200,
          data: [{
            id: 1,
            resourceId: 42,
            userId: 7,
            content: '好',
            likeCount: 0,
            createTime: '2026-05-10T08:30:00',
            parentId: null,
            replyToUserId: null,
            user: { id: 7, nickname: '路人', username: null, avatar: null }
          }]
        }
      }
      throw new Error(`Unexpected URL: ${url}`)
    }) as unknown as VideoDetailFetcher

    const detail = await fetchVideoDetail('42', { fetcher })

    expect(detail.id).toBe('42')
    expect(detail.player.danmakuCount).toBe(1)
    expect(detail.danmaku).toHaveLength(1)
    expect(detail.comments).toHaveLength(1)
    expect(detail.comments[0]!.author).toBe('路人')
  })

  it('still returns the detail when danmaku and comments fail', async () => {
    const fetcher = vi.fn(async (url: string) => {
      if (url === '/api/content/resources/42') {
        return { code: 200, data: detailPayload() }
      }
      return { code: 500, message: 'boom', data: null }
    }) as unknown as VideoDetailFetcher

    const detail = await fetchVideoDetail('42', { fetcher })

    expect(detail.title).toBe('后端真实视频')
    expect(detail.danmaku).toEqual([])
    expect(detail.comments).toEqual([])
  })
})

describe('fetchVideoStats', () => {
  it('hits /api/content/resources/{id}/stats and returns a watching number', async () => {
    const fetcher = vi.fn(async () => ({ code: 200, data: { watching: 12 } })) as unknown as VideoDetailFetcher

    const result = await fetchVideoStats('42', { fetcher, apiBase: 'http://localhost:8080' })

    expect(result).toEqual({ watching: 12 })
    expect(fetcher).toHaveBeenCalledWith('/api/content/resources/42/stats', { baseURL: 'http://localhost:8080', credentials: 'include' })
  })

  it('coerces malformed payloads to 0', async () => {
    const fetcher = vi.fn(async () => ({ code: 200, data: { watching: -3 } })) as unknown as VideoDetailFetcher
    expect(await fetchVideoStats('42', { fetcher })).toEqual({ watching: 0 })

    const empty = vi.fn(async () => ({ code: 200, data: null })) as unknown as VideoDetailFetcher
    expect(await fetchVideoStats('42', { fetcher: empty })).toEqual({ watching: 0 })
  })

  it('encodes ids that contain path-unsafe characters', async () => {
    const fetcher = vi.fn(async () => ({ code: 200, data: { watching: 0 } })) as unknown as VideoDetailFetcher
    await fetchVideoStats('foo/bar', { fetcher })
    const [url] = (fetcher as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, unknown]
    expect(url).toBe('/api/content/resources/foo%2Fbar/stats')
  })
})
