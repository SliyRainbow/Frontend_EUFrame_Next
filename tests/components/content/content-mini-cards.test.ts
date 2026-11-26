import { mount } from '@vue/test-utils'
import GameFeatureShowcase from '../../../app/components/content/cards/GameFeatureShowcase.vue'
import GalleryFeatureCard from '../../../app/components/content/cards/GalleryFeatureCard.vue'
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
  beforeEach(() => vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false))
  afterEach(() => vi.restoreAllMocks())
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
    expect(wrapper.getComponent({ name: 'ActionLink' }).props('icon')).toBe('i-lucide-book-open-text')
    expect(wrapper.get('[data-testid="literature-carousel-choice"]').attributes('aria-pressed')).toBe('true')
    expect(wrapper.find('.ui-carousel-pagination__items').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('热门阅读')
    expect(wrapper.text()).not.toContain('读者热榜')
    expect(wrapper.find('[data-testid="literature-carousel-cover"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="content-cover-placeholder"]').exists()).toBe(true)
    await wrapper.findAll('[data-testid="literature-carousel-choice"]')[1]!.trigger('click')
    expect(wrapper.get('[data-testid="literature-carousel-title"]').text()).toBe('Book Two')
    expect(wrapper.get('[data-testid="literature-carousel-read"]').attributes('href')).toBe('/literature/book-2')
    expect(wrapper.findAll('[data-testid="literature-carousel-choice"]')[1]!.attributes('aria-pressed')).toBe('true')
    wrapper.unmount()
  })

  it('keeps literature rotation paused until both pointer and keyboard focus leave', async () => {
    vi.useFakeTimers()
    const wrapper = mount(LiteratureFeatureCarousel, { props: { items: [literature, literatureTwo] }, global })
    const region = wrapper.get('section')
    await region.trigger('focusin')
    await region.trigger('keydown', { key: 'Tab' })
    await region.trigger('pointerenter', { pointerType: 'mouse' })
    await region.trigger('pointerleave', { pointerType: 'mouse' })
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

  it('switches the selected game within its own preview cards', async () => {
    const wrapper = mount(GameFeatureShowcase, { props: { items: [game, gameTwo] }, global })
    const selected = () => wrapper.get('[data-testid="game-showcase-feature"]')
    expect(selected().get('[data-testid="game-showcase-title"]').text()).toBe('Game')
    expect(wrapper.findAll('[data-testid="game-showcase-choice"]')).toHaveLength(2)
    expect(wrapper.find('[data-testid="game-card"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="game-showcase-cover"]').exists()).toBe(false)
    await wrapper.get('[data-testid="game-showcase-next"]').trigger('click')
    expect(selected().get('[data-testid="game-showcase-title"]').text()).toBe('Game Two')
    await wrapper.findAll('[data-testid="game-showcase-choice"]')[0]!.trigger('click')
    expect(selected().get('[data-testid="game-showcase-title"]').text()).toBe('Game')
    expect(selected().get('[data-testid="game-showcase-cover-link"]').attributes('href')).toBe('/games/game-1')
    wrapper.unmount()
  })

  it('presents a gallery work with its own dimensions, publisher and engagement data', () => {
    const item: GalleryCardData = {
      id: '9007199254740993', title: '画集一', author: '画师', avatarUrl: '/artist.jpg', coverUrl: '/g1.jpg',
      coverWidth: 900, coverHeight: 1200,
      ratio: '1:1', thumbHue: 0, likes: '12', views: '34', ago: '今天', tags: []
    }
    const wrapper = mount(GalleryFeatureCard, { props: { data: item }, global })
    expect(wrapper.get('[data-testid="gallery-feature-link"]').attributes('href')).toBe('/gallery/9007199254740993')
    expect(wrapper.get('[data-testid="gallery-feature-card"]').classes()).not.toContain('is-long-cover')
    expect(wrapper.get('[data-testid="gallery-feature-title"]').text()).toBe('画集一')
    expect(wrapper.get('[data-testid="gallery-feature-likes"]').text()).toBe('12')
    expect(wrapper.get('[data-testid="content-publisher-avatar-image"]').attributes('src')).toBe('/artist.jpg')
    expect(wrapper.find('[data-testid="gallery-mini-card-rank"]').exists()).toBe(false)
  })
})
