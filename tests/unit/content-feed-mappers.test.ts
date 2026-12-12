import { mapContentToGalleryCard, mapContentToGameCard, mapContentToMusicTrack, mapContentToRecommendation, mapContentToVideoCard } from '../../app/features/content/presentation/feedMappers'
import type { ContentFeedItem } from '../../app/features/content/model/feed'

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
      summary: '简介',
      uploader: '作者昵称',
      avatarUrl: 'https://cdn.local/u7.png',
      plays: '1.2万',
      likes: '99',
      danmaku: '12',
      duration: '03:05',
      followed: false,
      coverUrl: '/covers/backend-video.jpg',
      tags: ['科幻', '推荐']
    })
    expect(card.relativeTime).toContain('2026')
  })

  it('leaves an unknown duration empty instead of inventing 00:00', () => {
    // 两条"不知道时长"的路径必须给同一个结果：个人主页走搜索视图时 preview 整个为空，
    // 信息流里则是 preview 在、durationMs 为空。以前前者回落成 '00:00'，
    // 每个视频都顶着一个看起来很确定的假时长
    expect(mapContentToVideoCard({ ...baseContent, preview: null }).duration).toBe('')
    expect(mapContentToVideoCard({ ...baseContent, preview: { kind: 'VIDEO', durationMs: null } }).duration).toBe('')
    expect(mapContentToMusicTrack({ ...baseContent, type: 'MUSIC', preview: null }).duration).toBe('')
  })

  it('forwards a null authorAvatar so the card can render its fallback icon', () => {
    const card = mapContentToVideoCard({ ...baseContent, authorAvatar: null })

    expect(card.avatarUrl).toBeNull()
  })

  it('maps game cards with stable fallback fields, trimmed engine, normalized platforms and deduplicated screenshots', () => {
    const card = mapContentToGameCard({
      ...baseContent,
      type: 'GAME',
      authorNickname: null,
      preview: {
        kind: 'GAME',
        engine: '  Unity  ',
        platforms: ['WEB', 'WINDOWS', 'OTHER', 'ANDROID'],
        screenshots: ['/covers/backend-video.jpg', '/shot-1.jpg', 'javascript:alert(1)', '/shot-2.jpg', '/shot-2.jpg', '/shot-3.jpg', '/shot-4.jpg', '/shot-5.jpg']
      }
    })

    expect(card).toMatchObject({
      id: '42',
      title: '后端视频标题',
      author: '未知用户',
      ratio: '16:9',
      engine: 'Unity',
      platforms: ['WINDOWS', 'ANDROID', 'WEB'],
      screenshots: ['/shot-1.jpg', '/shot-2.jpg', '/shot-3.jpg', '/shot-4.jpg']
    })
    expect(card.thumbHue).toBeGreaterThanOrEqual(0)
    expect(card.thumbHue).toBeLessThan(360)
  })

  it('maps every recommendable type to unified recommendations and rejects the rest', () => {
    expect(mapContentToRecommendation(baseContent)).toMatchObject({ id: '42', type: 'VIDEO', author: '作者昵称', avatarUrl: 'https://cdn.local/u7.png', views: '1.2万' })
    expect(mapContentToRecommendation({ ...baseContent, type: 'MUSIC', preview: { kind: 'MUSIC', artist: '歌曲作者', album: '专辑', durationMs: 192000 } })).toMatchObject({ type: 'MUSIC', author: '作者昵称', avatarUrl: 'https://cdn.local/u7.png', duration: '03:12' })
    expect(mapContentToRecommendation({ ...baseContent, type: 'GALLERY', preview: { kind: 'GALLERY', layoutStyle: 'grid', aspectRatio: '1:1' } })).toMatchObject({ type: 'GALLERY', author: '作者昵称' })
    // 游戏与文学走作者署名而非引擎/字数：那些是品类细节，推荐位副标题统一是「谁发布的」。
    expect(mapContentToRecommendation({ ...baseContent, type: 'GAME', preview: { kind: 'GAME', engine: 'Unity' } })).toMatchObject({ type: 'GAME', author: '作者昵称', duration: '' })
    expect(mapContentToRecommendation({ ...baseContent, type: 'LITERATURE', preview: { kind: 'LITERATURE', wordCount: 1200, readingMinutes: 5 } })).toMatchObject({ type: 'LITERATURE', author: '作者昵称', duration: '' })
    // 守卫仍然拦截联合类型之外的值：后端新增品类时推荐位不会渲染出无路由的死卡片。
    expect(mapContentToRecommendation({ ...baseContent, type: 'PRODUCT' as ContentFeedItem['type'] })).toBeNull()
  })

  it('does not use the content publisher as the music artist', () => {
    const content = { ...baseContent, type: 'MUSIC' as const, preview: null }
    expect(mapContentToMusicTrack(content, 1).artist).toBe('未知音乐人')
    expect(mapContentToMusicTrack({ ...content, preview: { kind: 'MUSIC', artist: '歌曲作者', album: '', durationMs: null } }, 1).artist).toBe('歌曲作者')
    expect(mapContentToRecommendation(content)?.author).toBe('作者昵称')
  })

  it('uses typed preview fields for category-specific presentation', () => {
    const music = mapContentToMusicTrack({
      ...baseContent,
      type: 'MUSIC',
      preview: { kind: 'MUSIC', artist: '正式 artist', album: '正式版 album', durationMs: 185000 }
    }, 1)
    expect(music).toMatchObject({ author: '作者昵称', avatarUrl: 'https://cdn.local/u7.png', artist: '正式 artist', album: '正式版 album', duration: '03:05' })

    const gallery = mapContentToGalleryCard({
      ...baseContent,
      type: 'GALLERY',
      preview: { kind: 'GALLERY', layoutStyle: 'GRID', aspectRatio: '1:1' }
    })
    expect(gallery.ratio).toBe('1:1')
  })

  it('forwards the summary and real cover dimensions to gallery cards', () => {
    const gallery = mapContentToGalleryCard({
      ...baseContent,
      type: 'GALLERY',
      coverWidth: 3541,
      coverHeight: 5016,
      preview: { kind: 'GALLERY', layoutStyle: 'MASONRY', aspectRatio: '4:5' }
    })

    expect(gallery).toMatchObject({ summary: '简介', coverWidth: 3541, coverHeight: 5016 })
  })
})
