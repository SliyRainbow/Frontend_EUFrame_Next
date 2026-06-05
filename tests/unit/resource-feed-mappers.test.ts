import { mapResourceToReadingCard, mapResourceToVideoCard, mapResourceToVisualCard } from '../../app/services/content/resource-feed-mappers'
import type { ResourceListDTO } from '../../app/services/content/resource-feed'

const baseResource: ResourceListDTO = {
  id: 42,
  authorId: 7,
  title: '后端视频标题',
  coverUrl: '/covers/backend-video.jpg',
  summary: '简介',
  type: 'VIDEO',
  viewCount: 12345,
  likeCount: 99,
  price: null,
  createdAt: '2026-05-01T18:00:00',
  authorNickname: '作者昵称',
  authorAvatar: 'https://cdn.local/u7.png',
  extraAttrs: {},
  tags: ['科幻', '推荐']
}

describe('resource feed mappers', () => {
  it('maps ResourceListDTO to VideoCardData', () => {
    const card = mapResourceToVideoCard(baseResource)

    expect(card).toMatchObject({
      id: '42',
      title: '后端视频标题',
      uploader: '作者昵称',
      avatarUrl: 'https://cdn.local/u7.png',
      plays: '1.2万',
      danmaku: '99',
      duration: '00:00',
      followed: false,
      coverUrl: '/covers/backend-video.jpg'
    })
    expect(card.relativeTime).toContain('2026')
  })

  it('forwards a null authorAvatar so the card can render its fallback icon', () => {
    const card = mapResourceToVideoCard({ ...baseResource, authorAvatar: null })

    expect(card.avatarUrl).toBeNull()
  })

  it('maps ResourceListDTO to VisualCardData with stable fallback fields', () => {
    const card = mapResourceToVisualCard({ ...baseResource, type: 'GAME', authorNickname: null })

    expect(card).toMatchObject({
      id: '42',
      title: '后端视频标题',
      author: '未知用户',
      ratio: '16:9'
    })
    expect(card.thumbHue).toBeGreaterThanOrEqual(0)
    expect(card.thumbHue).toBeLessThan(360)
  })

  it('maps ResourceListDTO to ReadingCardData', () => {
    const card = mapResourceToReadingCard({ ...baseResource, type: 'LITERATURE' })

    expect(card).toMatchObject({
      id: '42',
      title: '后端视频标题',
      summary: '简介',
      author: '作者昵称',
      words: '0字',
      tags: ['科幻', '推荐']
    })
  })
})
