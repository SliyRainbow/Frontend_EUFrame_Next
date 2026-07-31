import { mount } from '@vue/test-utils'
import HomeFeedCard from '../../../app/components/content/cards/HomeFeedCard.vue'
import type { ContentFeedItem } from '../../../app/features/content/model/content-feed'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

function makeContent(overrides: Partial<ContentFeedItem> = {}): ContentFeedItem {
  return {
    id: 1,
    authorId: 7,
    title: 'sample',
    coverUrl: null,
    summary: '简介',
    type: 'VIDEO',
    viewCount: 100,
    likeCount: 5,
    commentCount: 0,
    favoriteCount: 0,
    createdAt: '2026-05-10T08:30:00',
    authorNickname: 'creator',
    authorAvatar: null,
    tags: ['标签'],
    preview: { kind: 'VIDEO', durationMs: null },
    ...overrides
  }
}

describe('HomeFeedCard', () => {
  it('routes VIDEO contents to VideoCard (16:9 thumb)', () => {
    const wrapper = mount(HomeFeedCard, { props: { item: makeContent({ type: 'VIDEO', preview: { kind: 'VIDEO', durationMs: null } }) }, global })

    expect(wrapper.find('[data-testid="video-card"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="reading-card"]').exists()).toBe(false)
  })

  it('routes LITERATURE contents to LiteratureBookCard', () => {
    const wrapper = mount(HomeFeedCard, { props: { item: makeContent({ type: 'LITERATURE', preview: { kind: 'LITERATURE', wordCount: 100, readingMinutes: 1 } }) }, global })

    expect(wrapper.find('[data-testid="literature-book-card"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="video-card"]').exists()).toBe(false)
  })

  it('routes each media type to its current section card and falls back to GalleryCard', () => {
    const expectations = [
      ['GALLERY', 'gallery-card'],
      ['MUSIC', 'music-mini-card'],
      ['GAME', 'game-card']
    ] as const

    for (const [type, testId] of expectations) {
      const preview = type === 'MUSIC'
        ? { kind: 'MUSIC' as const, artist: '', album: '', durationMs: null }
        : type === 'GAME'
          ? { kind: 'GAME' as const, engine: '' }
          : { kind: 'GALLERY' as const, layoutStyle: 'GRID', aspectRatio: '16:9' as const }
      const wrapper = mount(HomeFeedCard, { props: { item: makeContent({ type, preview }) }, global })
      expect(wrapper.find(`[data-testid="${testId}"]`).exists()).toBe(true)
    }
  })

  it('passes break-inside-avoid + mb-3 wrapper for CSS columns waterfall', () => {
    const wrapper = mount(HomeFeedCard, { props: { item: makeContent() }, global })
    const root = wrapper.get('[data-testid="home-feed-card"]')

    expect(root.classes()).toEqual(expect.arrayContaining(['mb-3', 'break-inside-avoid']))
  })
})
