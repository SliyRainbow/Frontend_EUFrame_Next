/**
 * 异构内容卡的类型分派。
 *
 * 首页信息流和个人主页的作品/收藏共用这一个分派——之前个人主页自己写了一份
 * （UserContentCard），音乐选成了列表行卡，放进格子里不成形，这是合并的原因。
 * 这里一并钉住各类型的跳转目标，免得哪天又被某个分区卡的链接拼错带偏。
 */
import { mount } from '@vue/test-utils'
import MixedContentCard from '../../../app/components/content/cards/MixedContentCard.vue'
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

describe('MixedContentCard', () => {
  it.each(['VIDEO', 'MUSIC', 'LITERATURE', 'GAME'] as const)('keeps %s tag links outside the primary card link', (type) => {
    const wrapper = mount(MixedContentCard, { props: { item: makeContent({ type, tags: ['冒险', '日常', '同人'] }) }, global })
    expect(wrapper.findAll('a')).toHaveLength(2)
    expect(wrapper.find('a a').exists()).toBe(false)
    expect(wrapper.get('[data-testid="content-card-tags"]').findAll('a')).toHaveLength(1)
    expect(wrapper.get('[data-testid="content-card-tags-more"]').text()).toBe('+2')
    expect(wrapper.get('[data-testid="content-card-tags"]').text()).not.toContain('同人')
  })

  it('routes VIDEO contents to VideoCard (16:9 thumb)', () => {
    const wrapper = mount(MixedContentCard, { props: { item: makeContent({ type: 'VIDEO', preview: { kind: 'VIDEO', durationMs: null } }) }, global })

    expect(wrapper.find('[data-testid="video-card"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="reading-card"]').exists()).toBe(false)
  })

  it('routes LITERATURE contents to LiteratureBookCard', () => {
    const wrapper = mount(MixedContentCard, { props: { item: makeContent({ type: 'LITERATURE', preview: { kind: 'LITERATURE', wordCount: 100, readingMinutes: 1 } }) }, global })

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
      const wrapper = mount(MixedContentCard, { props: { item: makeContent({ type, preview }) }, global })
      expect(wrapper.find(`[data-testid="${testId}"]`).exists()).toBe(true)
    }
  })

  it('uses the tile-shaped music card, never the list-row one', () => {
    // 音乐信息流与分区统一使用封面卡片。
    const wrapper = mount(MixedContentCard, {
      props: { item: makeContent({ id: 9, type: 'MUSIC', preview: { kind: 'MUSIC', artist: 'Artist', album: 'Album', durationMs: null } }) },
      global
    })

    expect(wrapper.get('[data-testid="music-mini-card-link"]').attributes('href')).toBe('/music/9')
    expect(wrapper.find('[data-testid="music-track-card"]').exists()).toBe(false)
  })

  it('sends games to their own detail page rather than the video one', () => {
    const wrapper = mount(MixedContentCard, { props: { item: makeContent({ id: 9, type: 'GAME', preview: { kind: 'GAME', engine: 'Unity' } }) }, global })

    expect(wrapper.get('a').attributes('href')).toBe('/games/9')
  })

  it('keeps gallery work and tag links independent without nesting anchors', () => {
    const wrapper = mount(MixedContentCard, {
      props: { item: makeContent({ id: 9, type: 'GALLERY', preview: { kind: 'GALLERY', layoutStyle: 'GRID', aspectRatio: '16:9' } }) },
      global
    })

    expect(wrapper.get('[data-testid="gallery-card-link"]').attributes('href')).toBe('/gallery/9')
    expect(wrapper.findAll('[data-testid="gallery-card-link"]')).toHaveLength(1)
    expect(wrapper.findAll('[data-testid="content-card-tags"] a')).toHaveLength(1)
    expect(wrapper.find('a a, a button').exists()).toBe(false)
  })

  it('keeps the waterfall spacing wrapper (mb-3 + break-inside-avoid)', () => {
    // mb-3 在 MasonryGrid 里计入 cell 高度，是纵向间距的一部分；
    // break-inside-avoid 给同一套卡片在 CSS columns 骨架阶段用
    const wrapper = mount(MixedContentCard, { props: { item: makeContent() }, global })
    const root = wrapper.get('[data-testid="mixed-content-card"]')

    expect(root.classes()).toEqual(expect.arrayContaining(['mb-3', 'break-inside-avoid']))
  })
})
