import {
  fetchVideoActionStatus,
  postVideoComment,
  toggleAuthorFollow,
  toggleVideoCollect,
  toggleVideoLike
} from '../../app/services/content/video-interactions'
import type { VideoDetailFetcher } from '../../app/services/content/video-detail'

describe('fetchVideoActionStatus', () => {
  it('hits /api/content/resources/{id}/status with auth header and returns booleans', async () => {
    const fetcher = vi.fn(async () => ({ code: 200, data: { liked: true, collected: false } })) as unknown as VideoDetailFetcher

    const status = await fetchVideoActionStatus('42', { fetcher, authToken: 'jwt-token', apiBase: 'http://localhost:8080' })

    expect(status).toEqual({ liked: true, collected: false })
    expect(fetcher).toHaveBeenCalledWith('/api/content/resources/42/status', {
      baseURL: 'http://localhost:8080',
      headers: { Authorization: 'Bearer jwt-token' },
      credentials: 'include'
    })
  })

  it('coerces missing or malformed payloads to false/false', async () => {
    const fetcher = vi.fn(async () => ({ code: 200, data: null })) as unknown as VideoDetailFetcher
    await expect(fetchVideoActionStatus('42', { fetcher })).resolves.toEqual({ liked: false, collected: false })
  })
})

describe('toggleVideoLike', () => {
  it('POSTs /api/content/resources/{id}/like and unwraps the boolean result', async () => {
    const fetcher = vi.fn(async () => ({ code: 200, data: true })) as unknown as VideoDetailFetcher
    await expect(toggleVideoLike('42', { fetcher, authToken: 'jwt' })).resolves.toBe(true)

    expect(fetcher).toHaveBeenCalledWith('/api/content/resources/42/like', expect.objectContaining({
      method: 'POST',
      headers: { Authorization: 'Bearer jwt' }
    }))
  })

  it('throws when backend rejects with non-200 (e.g. 401 unauthenticated)', async () => {
    const fetcher = vi.fn(async () => ({ code: 401, message: '请先登录', data: null })) as unknown as VideoDetailFetcher
    await expect(toggleVideoLike('42', { fetcher })).rejects.toThrow('请先登录')
  })
})

describe('toggleVideoCollect', () => {
  it('POSTs /api/content/resources/{id}/collect', async () => {
    const fetcher = vi.fn(async () => ({ code: 200, data: false })) as unknown as VideoDetailFetcher
    await expect(toggleVideoCollect('42', { fetcher, authToken: 'jwt' })).resolves.toBe(false)
    expect(fetcher).toHaveBeenCalledWith('/api/content/resources/42/collect', expect.objectContaining({ method: 'POST' }))
  })
})

describe('postVideoComment', () => {
  it('POSTs /api/content/resources/{id}/comments and maps Comment -> VideoCommentDTO', async () => {
    const fetcher = vi.fn(async () => ({
      code: 200,
      data: {
        id: 99,
        resourceId: 42,
        userId: 7,
        content: '好棒',
        likeCount: 0,
        createTime: '2026-05-15T08:30:00',
        parentId: null,
        replyToUserId: null,
        user: { id: 7, nickname: '我', username: 'me', avatar: '/me.png' }
      }
    })) as unknown as VideoDetailFetcher

    const comment = await postVideoComment('42', { content: '好棒' }, { fetcher, authToken: 'jwt' })

    expect(comment).toMatchObject({
      id: '99',
      author: '我',
      avatarUrl: '/me.png',
      content: '好棒',
      likes: 0
    })
    expect(comment.postedAt.startsWith('2026-05-15')).toBe(true)
    expect(fetcher).toHaveBeenCalledWith('/api/content/resources/42/comments', expect.objectContaining({
      method: 'POST',
      body: { content: '好棒' },
      headers: { Authorization: 'Bearer jwt' }
    }))
  })

  it('forwards parentId / replyToUserId when replying', async () => {
    const fetcher = vi.fn(async () => ({
      code: 200,
      data: {
        id: 100,
        resourceId: 42,
        userId: 7,
        content: '楼上+1',
        likeCount: 0,
        createTime: '2026-05-15T08:31:00',
        parentId: 99,
        replyToUserId: 5,
        user: { id: 7, nickname: '我', username: 'me', avatar: null }
      }
    })) as unknown as VideoDetailFetcher

    await postVideoComment('42', { content: '楼上+1', parentId: 99, replyToUserId: 5 }, { fetcher, authToken: 'jwt' })

    expect(fetcher).toHaveBeenCalledWith('/api/content/resources/42/comments', expect.objectContaining({
      body: { content: '楼上+1', parentId: 99, replyToUserId: 5 }
    }))
  })
})

describe('toggleAuthorFollow', () => {
  it('POSTs /api/users/{id}/follow', async () => {
    const fetcher = vi.fn(async () => ({ code: 200, data: '操作成功' })) as unknown as VideoDetailFetcher
    await toggleAuthorFollow('7', { fetcher, authToken: 'jwt' })

    expect(fetcher).toHaveBeenCalledWith('/api/users/7/follow', expect.objectContaining({
      method: 'POST',
      headers: { Authorization: 'Bearer jwt' }
    }))
  })

  it('throws when not logged in', async () => {
    const fetcher = vi.fn(async () => ({ code: 401, message: '未登录', data: null })) as unknown as VideoDetailFetcher
    await expect(toggleAuthorFollow('7', { fetcher })).rejects.toThrow('未登录')
  })
})
