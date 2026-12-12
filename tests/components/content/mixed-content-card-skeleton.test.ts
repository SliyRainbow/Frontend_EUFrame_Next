import { mount } from '@vue/test-utils'
import type { RecommendedFeedItem } from '../../../app/features/recommendation/model/recommendation'
import MixedContentCardSkeleton from '../../../app/components/content/skeletons/MixedContentCardSkeleton.vue'
import VideoCardSkeleton from '../../../app/components/content/skeletons/VideoCardSkeleton.vue'
import GameCardSkeleton from '../../../app/components/content/skeletons/GameCardSkeleton.vue'
import MusicMiniCardSkeleton from '../../../app/components/content/skeletons/MusicMiniCardSkeleton.vue'
import LiteratureBookCardSkeleton from '../../../app/components/content/skeletons/LiteratureBookCardSkeleton.vue'
import GalleryCardSkeleton from '../../../app/components/content/skeletons/GalleryCardSkeleton.vue'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' }
  }
}

function makeItem(overrides: Partial<RecommendedFeedItem> = {}): RecommendedFeedItem {
  return {
    id: 1,
    authorId: 1,
    title: '作品标题',
    coverUrl: 'https://file.eqmemory.cn/cover.png',
    summary: '两行作品简介文案',
    type: 'VIDEO',
    viewCount: 12,
    likeCount: 3,
    commentCount: 0,
    favoriteCount: 0,
    createdAt: '2026-12-01T00:00:00Z',
    authorNickname: '创作者',
    authorAvatar: null,
    tags: ['同人'],
    preview: { kind: 'VIDEO', durationMs: 65000 },
    ...overrides
  }
}

describe('MixedContentCardSkeleton', () => {
  it('renders neutral structured MD3 card skeletons in blind mode without giant chromeless slabs or book spines', () => {
    for (const index of [0, 1, 2, 3, 4, 5]) {
      const wrapper = mount(MixedContentCardSkeleton, { props: { index }, global })
      const hasStructuredTopMediaCard = wrapper.findComponent(VideoCardSkeleton).exists()
        || wrapper.findComponent(GameCardSkeleton).exists()

      expect(hasStructuredTopMediaCard).toBe(true)
      expect(wrapper.findComponent(LiteratureBookCardSkeleton).exists()).toBe(false)
      expect(wrapper.findComponent(GalleryCardSkeleton).exists()).toBe(false)
      expect(wrapper.find('[data-testid="mixed-content-card-skeleton-reason"]').exists()).toBe(false)
      wrapper.unmount()
    }
  })

  it('reserves the recommendation reason top bar in blind mode when showReason is enabled', () => {
    const wrapper = mount(MixedContentCardSkeleton, {
      props: { index: 0, showReason: true },
      global
    })
    expect(wrapper.find('[data-testid="mixed-content-card-skeleton-reason"]').exists()).toBe(true)
  })

  it('dispatches exact 1:1 isomorphic skeletons and optional sub-blocks when item data is known', () => {
    const videoNoSummary = mount(MixedContentCardSkeleton, {
      props: {
        item: makeItem({
          type: 'VIDEO',
          summary: null,
          tags: ['动画'],
          recommendationReason: { channel: 'INTEREST', subject: '动画' }
        })
      },
      global
    })
    expect(videoNoSummary.findComponent(VideoCardSkeleton).exists()).toBe(true)
    expect(videoNoSummary.find('[data-testid="mixed-content-card-skeleton-reason"]').exists()).toBe(true)
    expect(videoNoSummary.find('[data-testid="video-card-skeleton-summary"]').exists()).toBe(false)
    expect(videoNoSummary.find('[data-testid="video-card-skeleton-tags"]').exists()).toBe(true)
    videoNoSummary.unmount()

    const music = mount(MixedContentCardSkeleton, {
      props: {
        item: makeItem({
          type: 'MUSIC',
          preview: { kind: 'MUSIC', artist: 'PrinceWhateverer', album: 'Reinvent', durationMs: 210000 }
        })
      },
      global
    })
    expect(music.findComponent(MusicMiniCardSkeleton).exists()).toBe(true)
    expect(music.find('[data-testid="music-mini-card-skeleton-summary"]').exists()).toBe(true)
    music.unmount()

    const game = mount(MixedContentCardSkeleton, {
      props: {
        item: makeItem({
          type: 'GAME',
          preview: { kind: 'GAME', platforms: ['windows', 'linux'], engine: 'Godot', screenshots: [] }
        })
      },
      global
    })
    expect(game.findComponent(GameCardSkeleton).exists()).toBe(true)
    expect(game.find('[data-testid="game-card-skeleton-spec"]').exists()).toBe(true)
    game.unmount()

    const literature = mount(MixedContentCardSkeleton, {
      props: {
        item: makeItem({
          type: 'LITERATURE',
          preview: { kind: 'LITERATURE', wordCount: 86000, readingMinutes: 180 }
        })
      },
      global
    })
    expect(literature.findComponent(LiteratureBookCardSkeleton).exists()).toBe(true)
    expect(literature.find('[data-testid="literature-book-card-skeleton-facts"]').exists()).toBe(true)
    literature.unmount()

    const gallery = mount(MixedContentCardSkeleton, {
      props: {
        item: makeItem({
          type: 'GALLERY',
          coverWidth: 1600,
          coverHeight: 1000,
          preview: { kind: 'GALLERY', layoutStyle: 'GRID', aspectRatio: '16:9' }
        })
      },
      global
    })
    expect(gallery.findComponent(GalleryCardSkeleton).exists()).toBe(true)
    expect(gallery.get('[data-testid="gallery-card-skeleton"]').attributes('style')).toContain('aspect-ratio: 1.6')
    gallery.unmount()
  })

  it('wraps each variant in a break-inside-avoid container unless flush is enabled', () => {
    const wrapper = mount(MixedContentCardSkeleton, { props: { index: 0 }, global })
    const root = wrapper.get('[data-testid="mixed-content-card-skeleton"]')
    expect(root.classes()).toEqual(expect.arrayContaining(['mb-3', 'break-inside-avoid']))
    wrapper.unmount()

    const flushWrapper = mount(MixedContentCardSkeleton, { props: { index: 0, flush: true }, global })
    const flushRoot = flushWrapper.get('[data-testid="mixed-content-card-skeleton"]')
    expect(flushRoot.classes()).not.toContain('mb-3')
    flushWrapper.unmount()
  })

  it('uses content-free extra-large rounded shimmer placeholders across all blind and isomorphic homepage variants', () => {
    const sampleItems: RecommendedFeedItem[] = [
      makeItem({ type: 'VIDEO', recommendationReason: { channel: 'INTEREST', subject: '同人' } }),
      makeItem({ type: 'MUSIC', preview: { kind: 'MUSIC', artist: 'A', album: 'B', durationMs: 100000 } }),
      makeItem({ type: 'GAME', preview: { kind: 'GAME', platforms: ['windows'], engine: 'Unity', screenshots: [] } }),
      makeItem({ type: 'LITERATURE', preview: { kind: 'LITERATURE', wordCount: 12000, readingMinutes: 30 } }),
      makeItem({ type: 'GALLERY', preview: { kind: 'GALLERY', layoutStyle: 'GRID', aspectRatio: '1:1' } })
    ]

    for (const index of [0, 1, 2, 3]) {
      const wrapper = mount(MixedContentCardSkeleton, { props: { index, showReason: true }, global })
      const placeholders = wrapper.findAll('.ef-shimmer')
      expect(placeholders.length).toBeGreaterThan(0)
      expect(placeholders.every(item => item.classes().includes('rounded-[var(--md-sys-shape-extra-large)]'))).toBe(true)
      expect(wrapper.find('.rounded-full').exists()).toBe(false)
      wrapper.unmount()
    }

    for (const item of sampleItems) {
      const wrapper = mount(MixedContentCardSkeleton, { props: { item }, global })
      const placeholders = wrapper.findAll('.ef-shimmer')
      expect(placeholders.length).toBeGreaterThan(0)
      expect(placeholders.every(node => node.classes().includes('rounded-[var(--md-sys-shape-extra-large)]'))).toBe(true)
      expect(wrapper.find('.rounded-full').exists()).toBe(false)
      wrapper.unmount()
    }
  })
})
