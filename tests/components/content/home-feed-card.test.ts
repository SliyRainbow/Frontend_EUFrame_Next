import { mount } from '@vue/test-utils'
import HomeFeedCard from '../../../app/components/content/cards/HomeFeedCard.vue'
import type { ResourceListDTO } from '../../../app/services/content/resource-feed'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

function makeResource(overrides: Partial<ResourceListDTO> = {}): ResourceListDTO {
  return {
    id: 1,
    authorId: 7,
    title: 'sample',
    coverUrl: null,
    summary: '简介',
    type: 'VIDEO',
    viewCount: 100,
    likeCount: 5,
    price: null,
    createdAt: '2026-05-10T08:30:00',
    authorNickname: 'creator',
    authorAvatar: null,
    extraAttrs: {},
    tags: ['标签'],
    ...overrides
  }
}

describe('HomeFeedCard', () => {
  it('routes VIDEO resources to VideoCard (16:9 thumb)', () => {
    const wrapper = mount(HomeFeedCard, { props: { item: makeResource({ type: 'VIDEO' }) }, global })

    expect(wrapper.find('[data-testid="video-card"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="reading-card"]').exists()).toBe(false)
  })

  it('routes LITERATURE resources to ReadingCard', () => {
    const wrapper = mount(HomeFeedCard, { props: { item: makeResource({ type: 'LITERATURE' }) }, global })

    expect(wrapper.find('[data-testid="reading-card"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="video-card"]').exists()).toBe(false)
  })

  it('falls back to VisualCard for GALLERY / MUSIC / GAME / unknown types', () => {
    for (const type of ['GALLERY', 'MUSIC', 'GAME', 'UNEXPECTED']) {
      const wrapper = mount(HomeFeedCard, { props: { item: makeResource({ type }) }, global })
      expect(wrapper.find('[data-testid="visual-card-thumb"]').exists()).toBe(true)
    }
  })

  it('passes break-inside-avoid + mb-3 wrapper for CSS columns waterfall', () => {
    const wrapper = mount(HomeFeedCard, { props: { item: makeResource() }, global })
    const root = wrapper.get('[data-testid="home-feed-card"]')

    expect(root.classes()).toEqual(expect.arrayContaining(['mb-3', 'break-inside-avoid']))
  })
})
