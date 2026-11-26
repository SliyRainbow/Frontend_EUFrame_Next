import { fetchChannelHeroPicks, saveChannelHeroPicks } from '../../app/features/content/api/channel-hero-picks'
import type { Fetcher } from '../../app/services/http'

describe('channel hero picks API', () => {
  it('requests by channel type and preserves 64-bit article IDs without float truncation', async () => {
    const largeId = '9007199254740993'
    const fetcher = vi.fn(async () => ({
      code: 200,
      message: 'ok',
      data: {
        type: 'GAME',
        heroSlotCount: 6,
        version: 4,
        items: [
          {
            position: 1,
            articleId: largeId,
            title: '测试游戏作品',
            summary: '作者简介',
            coverUrl: null,
            authorId: '42',
            authorUsername: 'creator',
            authorNickname: '创作者',
            status: 'PUBLISHED',
            visibility: 'PUBLIC',
            rating: 'GENERAL',
            available: true,
            recommendation: '编辑推荐语'
          }
        ]
      }
    }))

    const loaded = await fetchChannelHeroPicks('GAME', { fetcher: fetcher as Fetcher })
    expect(loaded).toEqual({
      type: 'GAME',
      heroSlotCount: 6,
      version: 4,
      items: [
        expect.objectContaining({
          position: 1,
          articleId: largeId,
          authorId: '42',
          recommendation: '编辑推荐语'
        })
      ]
    })
    expect(fetcher).toHaveBeenCalledWith(
      '/api/admin/content/hero-picks',
      expect.objectContaining({ query: { type: 'GAME' } })
    )

    await saveChannelHeroPicks(
      'GAME',
      { version: 4, items: [{ articleId: largeId, recommendation: '更新后的推荐语' }] },
      { fetcher: fetcher as Fetcher }
    )
    expect(fetcher).toHaveBeenLastCalledWith(
      '/api/admin/content/hero-picks',
      expect.objectContaining({
        method: 'PUT',
        query: { type: 'GAME' },
        body: {
          version: 4,
          items: [{ articleId: largeId, recommendation: '更新后的推荐语' }]
        }
      })
    )
  })
})
