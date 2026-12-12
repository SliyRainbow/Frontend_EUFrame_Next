import type { RecommendedFeedItem } from '../../app/features/recommendation/model/recommendation'
import {
  distributeMixedSkeletonTracks,
  pickMasonryColumns,
  resolveItemSkeletonAnatomy,
  resolveNeutralMixedSkeletonPreset,
  type MixedSkeletonSlot
} from '../../app/features/content/presentation/mixedSkeletonLayout'
import { CONTENT_CARD_COLUMNS } from '../../app/features/content/presentation/cardLayout'

function makeItem(overrides: Partial<RecommendedFeedItem> = {}): RecommendedFeedItem {
  return {
    id: 1,
    authorId: 10,
    title: '测试作品',
    coverUrl: 'https://file.eqmemory.cn/cover.png',
    summary: null,
    type: 'VIDEO',
    viewCount: 100,
    likeCount: 10,
    commentCount: 0,
    favoriteCount: 0,
    createdAt: '2026-12-01T00:00:00Z',
    authorNickname: '作者',
    authorAvatar: null,
    tags: ['同人'],
    preview: { kind: 'VIDEO', durationMs: 120000 },
    ...overrides
  }
}

describe('mixedSkeletonLayout', () => {
  it('extracts exact isomorphic anatomy for all five mixed card variants', () => {
    const video = resolveItemSkeletonAnatomy(makeItem({
      type: 'VIDEO',
      summary: '   ',
      tags: [],
      recommendationReason: { channel: 'INTEREST', subject: '同人' }
    }))
    expect(video).toMatchObject({
      variant: 'video',
      hasReason: true,
      hasSummary: false,
      hasTags: false
    })

    const game = resolveItemSkeletonAnatomy(makeItem({
      type: 'GAME',
      summary: '游戏简介',
      preview: { kind: 'GAME', platforms: ['windows'], engine: 'Unity', screenshots: [] }
    }))
    expect(game).toMatchObject({
      variant: 'game',
      hasSummary: true,
      hasTags: true,
      hasGameSpec: true
    })

    const literature = resolveItemSkeletonAnatomy(makeItem({
      type: 'LITERATURE',
      preview: { kind: 'LITERATURE', wordCount: 52000, readingMinutes: 120 }
    }))
    expect(literature).toMatchObject({
      variant: 'literature',
      hasLiteratureFacts: true
    })

    const gallery = resolveItemSkeletonAnatomy(makeItem({
      type: 'GALLERY',
      coverWidth: 1200,
      coverHeight: 1200,
      preview: { kind: 'GALLERY', layoutStyle: 'GRID', aspectRatio: '16:9' }
    }))
    expect(gallery.variant).toBe('gallery')
    expect(gallery.galleryAspectRatio).toBe(1)
  })

  it('distributes slots horizontally across row 1 and places subsequent items into the shortest column like MasonryGrid', () => {
    const musicShort = makeItem({
      id: 101,
      type: 'MUSIC',
      summary: null,
      tags: ['音乐'],
      preview: { kind: 'MUSIC', artist: 'A', album: 'B', durationMs: 150000 }
    })
    const videoA = makeItem({ id: 102, type: 'VIDEO', summary: '双行视频简介文本' })
    const videoB = makeItem({ id: 103, type: 'VIDEO', summary: '双行视频简介文本' })
    const videoC = makeItem({ id: 104, type: 'VIDEO', summary: '双行视频简介文本' })
    const fifthCard = makeItem({ id: 105, type: 'VIDEO', summary: null })

    const slots: MixedSkeletonSlot[] = [musicShort, videoA, videoB, videoC, fifthCard].map((item, index) => ({
      key: `slot-${item.id}`,
      index,
      item,
      showReason: true
    }))

    const tracks = distributeMixedSkeletonTracks(slots, 4, 16, 300)

    expect(tracks).toHaveLength(4)
    // 第一行横向依次落入第 1~4 列，且第 5 张卡片落入首行最矮的第 1 列（音乐卡下方）
    expect(tracks[0]!.map(slot => slot.item?.id)).toEqual([101, 105])
    expect(tracks[1]!.map(slot => slot.item?.id)).toEqual([102])
    expect(tracks[2]!.map(slot => slot.item?.id)).toEqual([103])
    expect(tracks[3]!.map(slot => slot.item?.id)).toEqual([104])
  })

  it('normalizes negative or large indices for neutral presets and resolves responsive column counts', () => {
    expect(resolveNeutralMixedSkeletonPreset(-1)).toEqual(resolveNeutralMixedSkeletonPreset(5))
    expect(pickMasonryColumns(1280, CONTENT_CARD_COLUMNS)).toBe(4)
    expect(pickMasonryColumns(960, CONTENT_CARD_COLUMNS)).toBe(3)
    expect(pickMasonryColumns(390, CONTENT_CARD_COLUMNS)).toBe(2)
    expect(pickMasonryColumns(290, CONTENT_CARD_COLUMNS)).toBe(1)
  })
})
