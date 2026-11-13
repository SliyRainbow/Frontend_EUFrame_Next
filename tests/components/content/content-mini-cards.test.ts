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
    expect(wrapper.get('[data-testid="literature-carousel-read"]').attributes('href')).toBe('/literature/book-1')
    expect(wrapper.get('[data-testid="literature-carousel-rank"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.find('[data-testid="literature-carousel-cover"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="content-cover-placeholder"]').exists()).toBe(true)
    await wrapper.get('[data-testid="literature-carousel-next"]').trigger('click')
    expect(wrapper.get('[data-testid="literature-carousel-title"]').text()).toBe('Book Two')
    expect(wrapper.get('[data-testid="literature-carousel-read"]').attributes('href')).toBe('/literature/book-2')
    expect(wrapper.findAll('[data-testid="literature-carousel-rank"]')[1]!.attributes('aria-pressed')).toBe('true')
    wrapper.unmount()
  })

  it('keeps literature rotation paused until both pointer and keyboard focus leave', async () => {
    vi.useFakeTimers()
    const wrapper = mount(LiteratureFeatureCarousel, { props: { items: [literature, literatureTwo] }, global })
    const region = wrapper.get('section')
    await region.trigger('focusin')
    await region.trigger('mouseenter')
    await region.trigger('mouseleave')
    await vi.advanceTimersByTimeAsync(9000)
    expect(wrapper.get('[data-testid="literature-carousel-title"]').text()).toBe('Book')

    await region.trigger('focusout', { relatedTarget: wrapper.get('[data-testid="literature-carousel-next"]').element })
    await vi.advanceTimersByTimeAsync(9000)
    expect(wrapper.get('[data-testid="literature-carousel-title"]').text()).toBe('Book')
    await region.trigger('focusout', { relatedTarget: document.body })
    await vi.advanceTimersByTimeAsync(8000)
    expect(wrapper.get('[data-testid="literature-carousel-title"]').text()).toBe('Book Two')
    wrapper.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('unfolds a selected cover, collapses the previous cover and moves focus to the work link', async () => {
    const wrapper = mount(LiteratureFeatureCarousel, { props: { items: [literature, literatureTwo] }, global, attachTo: document.body })
    const cards = () => wrapper.findAll('[data-testid="literature-cover-card"]')
    expect(cards().map(card => card.attributes('data-expanded'))).toEqual(['true', 'false'])
    await wrapper.get('[data-testid="literature-cover-select"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(cards().map(card => card.attributes('data-expanded'))).toEqual(['false', 'true'])
    expect(wrapper.get('[data-testid="literature-carousel-title"]').text()).toBe('Book Two')
    const link = wrapper.get('[data-testid="literature-carousel-frame"]')
    expect(link.attributes('href')).toBe('/literature/book-2')
    expect(document.activeElement).toBe(link.element)
    await wrapper.get('[data-testid="literature-cover-select"]').trigger('click')
    expect(wrapper.get('[data-testid="literature-carousel-title"]').text()).toBe('Book')
  })

  it('recovers a folded cover when its failed image URL is replaced', async () => {
    const book = { ...literature, coverUrl: '/first-cover.png' }
    const wrapper = mount(LiteratureFeatureCarousel, { props: { items: [book, literatureTwo] }, global })
    await wrapper.get('[data-testid="literature-carousel-cover"]').trigger('error')
    expect(wrapper.find('[data-testid="literature-carousel-cover"]').exists()).toBe(false)
    expect(wrapper.get('[data-expanded="true"]').find('[data-testid="content-cover-placeholder"]').exists()).toBe(true)
    await wrapper.setProps({ items: [{ ...book, coverUrl: '/replacement-cover.png' }, literatureTwo] })
    expect(wrapper.get('[data-testid="literature-carousel-cover"]').attributes('src')).toBe('/replacement-cover.png')
  })

  it('starts literature rotation after loading and retains the selected work when reordered', async () => {
    vi.useFakeTimers()
    const wrapper = mount(LiteratureFeatureCarousel, { props: { items: [literature, literatureTwo], loading: true }, global })
    await vi.advanceTimersByTimeAsync(9000)
    expect(wrapper.get('[data-testid="literature-popular-skeleton"]').attributes('aria-busy')).toBe('true')
    expect(wrapper.find('[data-testid="literature-carousel-read"]').exists()).toBe(false)
    await wrapper.setProps({ loading: false })
    expect(wrapper.get('[data-testid="literature-carousel-title"]').text()).toBe('Book')
    await vi.advanceTimersByTimeAsync(8000)
    expect(wrapper.get('[data-testid="literature-carousel-title"]').text()).toBe('Book Two')
    await wrapper.setProps({ items: [literatureTwo, literature] })
    expect(wrapper.get('[data-testid="literature-carousel-title"]').text()).toBe('Book Two')
    await wrapper.setProps({ items: [literature] })
    expect(wrapper.get('[data-testid="literature-carousel-title"]').text()).toBe('Book')
    expect(wrapper.find('[data-testid="literature-carousel-next"]').exists()).toBe(false)
    await wrapper.setProps({ items: [] })
    expect(wrapper.find('section').exists()).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('responds to reduced motion and page visibility changes while allowing manual selection', async () => {
    vi.useFakeTimers()
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const matches = vi.spyOn(query, 'matches', 'get').mockReturnValue(false)
    const media = vi.spyOn(window, 'matchMedia').mockReturnValue(query)
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
    try {
      const wrapper = mount(LiteratureFeatureCarousel, { props: { items: [literature, literatureTwo] }, global })
      matches.mockReturnValue(true)
      query.dispatchEvent(new Event('change'))
      await vi.advanceTimersByTimeAsync(9000)
      expect(wrapper.get('[data-testid="literature-carousel-title"]').text()).toBe('Book')
      await wrapper.get('[data-testid="literature-carousel-next"]').trigger('click')
      expect(wrapper.get('[data-testid="literature-carousel-title"]').text()).toBe('Book Two')
      matches.mockReturnValue(false)
      query.dispatchEvent(new Event('change'))
      hidden.mockReturnValue(true)
      document.dispatchEvent(new Event('visibilitychange'))
      await vi.advanceTimersByTimeAsync(9000)
      expect(wrapper.get('[data-testid="literature-carousel-title"]').text()).toBe('Book Two')
      hidden.mockReturnValue(false)
      document.dispatchEvent(new Event('visibilitychange'))
      await vi.advanceTimersByTimeAsync(8000)
      expect(wrapper.get('[data-testid="literature-carousel-title"]').text()).toBe('Book')
      wrapper.unmount()
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      matches.mockRestore()
      media.mockRestore()
      hidden.mockRestore()
    }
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

  it('renders the gallery link with an optional rank badge', () => {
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
    expect(badge.text()).toBe('1')

    const third = mount(GalleryMiniCard, { props: { data: item, rank: 3 }, global })
    expect(third.get('[data-testid="gallery-mini-card-rank"]').text()).toBe('3')
  })
})
