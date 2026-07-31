import { fetchVideoDetailPrototype } from '../../app/features/content/model/video-detail'

describe('video detail service prototype', () => {
  it('returns a video detail DTO shaped for the future detail API', async () => {
    const detail = await fetchVideoDetailPrototype('42')

    expect(detail.id).toBe('42')
    expect(detail.title).toContain('乌妈教你画小马')
    expect(detail.type).toBe('VIDEO')
    expect(detail.player).toMatchObject({
      provider: 'artplayer',
      posterUrl: expect.any(String)
    })
    expect(detail.author).toMatchObject({
      nickname: 'Exist',
      coverUrl: expect.any(String),
      avatarUrl: expect.any(String),
      followed: false
    })
    expect(detail.recommendations.every((item) => typeof item.coverUrl === 'string' && item.coverUrl.length > 0)).toBe(true)
    expect(detail.episodes.length).toBeGreaterThanOrEqual(5)
    expect(detail.recommendations.length).toBeGreaterThanOrEqual(5)
    expect(detail.comments.length).toBeGreaterThanOrEqual(1)
  })
})
