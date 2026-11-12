import { mount } from '@vue/test-utils'
import GameFeatureShowcase from '../../../app/components/content/cards/GameFeatureShowcase.vue'
import GalleryMiniCard from '../../../app/components/content/cards/GalleryMiniCard.vue'
import LiteratureFeatureCarousel from '../../../app/components/content/cards/LiteratureFeatureCarousel.vue'
import ContentCardTags from '../../../app/components/content/common/ContentCardTags.vue'
import type { GalleryCardData, GameCardData, LiteratureBookData } from '../../../app/types/content'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}

const game: GameCardData = {
  id: 'game-1', title: 'Game', summary: '', author: 'Developer', coverUrl: 'javascript:alert(1)',
  ratio: '16:9', thumbHue: 0, engine: 'Unity', tags: ['Adventure'], views: '1', likes: '2', ago: 'Today'
}
const gameTwo: GameCardData = { ...game, id: 'game-2', title: 'Game Two', author: 'Studio Two' }

const literature: LiteratureBookData = {
  id: 'book-1', title: 'Book', summary: '', author: 'Writer', avatarUrl: null,
  words: '12,000 words', views: '1', likes: '2', tags: ['Short story'],
  coverUrl: 'javascript:alert(1)', readingMinutes: 40
}
const literatureTwo: LiteratureBookData = { ...literature, id: 'book-2', title: 'Book Two', author: 'Writer Two' }

describe('content discovery cards', () => {
  it('pauses literature rotation while the complete tag list is open', async () => {
    vi.useFakeTimers()
    const wrapper = mount(LiteratureFeatureCarousel, { props: { items: [literature, literatureTwo] }, global })
    wrapper.getComponent(ContentCardTags).vm.$emit('open-change', true)
    await wrapper.vm.$nextTick()
    await vi.advanceTimersByTimeAsync(9000)
    expect(wrapper.get('[data-testid="literature-carousel-title"]').text()).toBe('Book')
    wrapper.getComponent(ContentCardTags).vm.$emit('open-change', false)
    await wrapper.vm.$nextTick()
    await vi.advanceTimersByTimeAsync(8000)
    expect(wrapper.get('[data-testid="literature-carousel-title"]').text()).toBe('Book Two')
  })

  it('cycles the literature feature while rejecting unsafe covers', async () => {
    const wrapper = mount(LiteratureFeatureCarousel, { props: { items: [literature, literatureTwo] }, global })

    expect(wrapper.get('[data-testid="literature-carousel-frame"]').find('[class~="inset-y-0"][class~="left-0"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="literature-carousel-badge"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="literature-carousel-title"]').text()).toBe('Book')
    expect(wrapper.get('[data-testid="literature-carousel-frame"]').attributes('href')).toBe('/literature/book-1')
    expect(wrapper.get('[data-testid="literature-carousel-metrics"]').text()).toContain('12,000 words')
    expect(wrapper.get('[data-testid="literature-carousel-rank-list"]').classes()).toEqual(expect.arrayContaining(['overflow-hidden', 'rounded-[var(--md-sys-shape-extra-large)]', 'bg-[var(--md-sys-color-surface-container-low)]']))
    expect(wrapper.get('[data-testid="literature-carousel-rank"]').classes()).toEqual(expect.arrayContaining(['min-h-16', 'items-center', 'px-4', 'py-3']))
    expect(wrapper.get('[data-testid="literature-carousel-rank"]').find('.min-w-0').classes()).toContain('pl-2')
    expect(wrapper.findAll('[data-testid="literature-carousel-rank"]')[1].find('.tabular-nums').classes()).toContain('text-[var(--md-sys-color-on-surface)]')
    expect(wrapper.find('[data-testid="literature-carousel-cover"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="content-cover-placeholder"]').exists()).toBe(true)
    await wrapper.get('[data-testid="literature-carousel-next"]').trigger('click')
    expect(wrapper.get('[data-testid="literature-carousel-title"]').text()).toBe('Book Two')
    wrapper.unmount()
  })

  it('switches the active game without enlarging a regular game card', async () => {
    const wrapper = mount(GameFeatureShowcase, { props: { items: [game, gameTwo] }, global })

    expect(wrapper.get('[data-testid="game-showcase-title"]').text()).toBe('Game')
    expect(wrapper.get('[data-testid="game-showcase-media"]').classes()).toContain('group')
    expect(wrapper.findAll('[data-testid="game-showcase-title"]')).toHaveLength(1)
    expect(wrapper.find('[data-testid="game-showcase-overlay-title"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="game-card"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="game-showcase-cover"]').exists()).toBe(false)
    await wrapper.get('[data-testid="game-showcase-next"]').trigger('click')
    expect(wrapper.get('[data-testid="game-showcase-title"]').text()).toBe('Game Two')
    await wrapper.findAll('[data-testid="game-showcase-pagination-dot"]')[0]!.trigger('click')
    expect(wrapper.get('[data-testid="game-showcase-title"]').text()).toBe('Game')
    expect(wrapper.get('[data-testid="game-showcase-title-link"]').attributes('href')).toBe('/games/game-1')
    wrapper.unmount()
  })

  it('renders the gallery mini card with an optional rank badge (top-1 highlighted)', () => {
    const item: GalleryCardData = {
      id: 'g1', title: '画集一', author: '画师', avatarUrl: null, coverUrl: '/g1.jpg',
      ratio: '1:1', thumbHue: 0, likes: '12', views: '34', ago: '今天', tags: []
    }
    const plain = mount(GalleryMiniCard, { props: { data: item }, global })
    expect(plain.get('[data-testid="gallery-mini-card"]').attributes('href')).toBe('/gallery/g1')
    expect(plain.find('[data-testid="gallery-mini-card-rank"]').exists()).toBe(false)

    const ranked = mount(GalleryMiniCard, { props: { data: item, rank: 1 }, global })
    const badge = ranked.get('[data-testid="gallery-mini-card-rank"]')
    expect(badge.text()).toBe('1')
    expect(badge.classes()).toContain('bg-slate-900')

    const third = mount(GalleryMiniCard, { props: { data: item, rank: 3 }, global })
    expect(third.get('[data-testid="gallery-mini-card-rank"]').classes()).toContain('bg-black/45')
  })
})
