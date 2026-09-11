import { mount } from '@vue/test-utils'
import UserContentCard from '../../../app/components/content/cards/UserContentCard.vue'
import type { ContentFeedItem } from '../../../app/features/content/model/content-feed'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

function content(type: ContentFeedItem['type']): ContentFeedItem {
  return {
    id: 9,
    authorId: 2,
    authorNickname: 'Author',
    authorAvatar: null,
    title: `${type} title`,
    summary: 'summary',
    coverUrl: null,
    type,
    tags: [],
    viewCount: 0,
    likeCount: 0,
    commentCount: 0,
    favoriteCount: 0,
    createdAt: null,
    preview: type === 'MUSIC'
      ? { kind: 'MUSIC', artist: 'Artist', album: 'Album', durationMs: null }
      : { kind: 'GAME', engine: 'Unity' }
  }
}

describe('UserContentCard', () => {
  it('routes music to music detail instead of video detail', () => {
    const wrapper = mount(UserContentCard, { props: { content: content('MUSIC') }, global })
    expect(wrapper.get('[data-testid="music-track-card"]').attributes('href')).toBe('/music/9')
    expect(wrapper.find('[data-testid="video-card"]').exists()).toBe(false)
  })

  it('routes game cards to their game detail', () => {
    const wrapper = mount(UserContentCard, { props: { content: content('GAME') }, global })
    expect(wrapper.get('a').attributes('href')).toBe('/games/9')
    expect(wrapper.find('[data-testid="game-card"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="video-card"]').exists()).toBe(false)
  })

  it('routes gallery cards to their gallery detail without nested links', () => {
    const wrapper = mount(UserContentCard, { props: { content: content('GALLERY') }, global })
    expect(wrapper.get('[data-testid="gallery-card"]').attributes('href')).toBe('/gallery/9')
    expect(wrapper.findAll('a')).toHaveLength(1)
  })
})
