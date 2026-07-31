import { mapContentToGalleryCard, mapContentToMusicTrack, mapContentToReadingCard, mapContentToRecommendation, mapContentToVideoCard, mapContentToVisualCard } from '../../app/features/content/presentation/content-feed-mappers'
import type { ContentFeedItem } from '../../app/features/content/model/content-feed'

const baseContent: ContentFeedItem = {
  id: 42,
  authorId: 7,
  title: '后端视频标题',
  coverUrl: '/covers/backend-video.jpg',
  summary: '简介',
  type: 'VIDEO',
  viewCount: 12345,
  likeCount: 99,
  commentCount: 12,
  favoriteCount: 8,
  createdAt: '2026-05-01T18:00:00',
  authorNickname: '作者昵称',
  authorAvatar: 'https://cdn.local/u7.png',
  tags: ['科幻', '推荐'],
  preview: { kind: 'VIDEO', durationMs: 185000 }
}

describe('content feed mappers', () => {
  it('maps ContentFeedItem to VideoCardData', () => {
    const card = mapContentToVideoCard(baseContent)

    expect(card).toMatchObject({
      id: '42',
      title: '后端视频标题',
      uploader: '作者昵称',
      avatarUrl: 'https://cdn.local/u7.png',
      plays: '1.2万',
      danmaku: '12',
      duration: '03:05',
      followed: false,
      coverUrl: '/covers/backend-video.jpg'
    })
    expect(card.relativeTime).toContain('2026')
  })

  it('forwards a null authorAvatar so the card can render its fallback icon', () => {
    const card = mapContentToVideoCard({ ...baseContent, authorAvatar: null })

    expect(card.avatarUrl).toBeNull()
  })

  it('maps ContentFeedItem to VisualCardData with stable fallback fields', () => {
    const card = mapContentToVisualCard({ ...baseContent, type: 'GAME', authorNickname: null, preview: { kind: 'GAME', engine: 'Unity' } })

    expect(card).toMatchObject({
      id: '42',
      title: '后端视频标题',
      author: '未知用户',
      ratio: '16:9'
    })
    expect(card.thumbHue).toBeGreaterThanOrEqual(0)
    expect(card.thumbHue).toBeLessThan(360)
  })

  it('maps ContentFeedItem to ReadingCardData', () => {
    const card = mapContentToReadingCard({ ...baseContent, type: 'LITERATURE', preview: { kind: 'LITERATURE', wordCount: 12800, readingMinutes: 43 } })

    expect(card).toMatchObject({
      id: '42',
      title: '后端视频标题',
      summary: '简介',
      author: '作者昵称',
      words: '12800字',
      tags: ['科幻', '推荐']
    })
  })

  it('maps only VIDEO and MUSIC contents to unified recommendations', () => {
    expect(mapContentToRecommendation(baseContent)).toMatchObject({ id: '42', type: 'VIDEO', subtitle: '作者昵称', views: '1.2万' })
    expect(mapContentToRecommendation({ ...baseContent, type: 'MUSIC', preview: { kind: 'MUSIC', artist: '歌曲作者', album: '专辑', durationMs: 192000 } })).toMatchObject({ type: 'MUSIC', subtitle: '歌曲作者', duration: '03:12' })
    expect(mapContentToRecommendation({ ...baseContent, type: 'GAME', preview: { kind: 'GAME', engine: '' } })).toBeNull()
  })

  it('does not use the content publisher as the music artist', () => {
    const content = { ...baseContent, type: 'MUSIC' as const, preview: null }
    expect(mapContentToMusicTrack(content, 1).artist).toBe('未知音乐人')
    expect(mapContentToMusicTrack({ ...content, preview: { kind: 'MUSIC', artist: '歌曲作者', album: '', durationMs: null } }, 1).artist).toBe('歌曲作者')
    expect(mapContentToRecommendation(content)?.subtitle).toBe('未知音乐人')
  })

  it('uses typed preview fields for category-specific presentation', () => {
    const music = mapContentToMusicTrack({
      ...baseContent,
      type: 'MUSIC',
      preview: { kind: 'MUSIC', artist: '正式 artist', album: '正式版 album', durationMs: 185000 }
    }, 1)
    expect(music).toMatchObject({ artist: '正式 artist', album: '正式版 album', duration: '03:05' })

    const visual = mapContentToVisualCard({
      ...baseContent,
      type: 'GALLERY',
      preview: { kind: 'GALLERY', layoutStyle: 'GRID', aspectRatio: '1:1' }
    })
    expect(visual.ratio).toBe('1:1')
  })

  it('forwards real cover dimensions to gallery cards', () => {
    const gallery = mapContentToGalleryCard({
      ...baseContent,
      type: 'GALLERY',
      coverWidth: 3541,
      coverHeight: 5016,
      preview: { kind: 'GALLERY', layoutStyle: 'MASONRY', aspectRatio: '4:5' }
    })

    expect(gallery).toMatchObject({ coverWidth: 3541, coverHeight: 5016 })
  })
})
