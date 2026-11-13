import { mount } from '@vue/test-utils'
import GameFeatureShowcase from '../../../app/components/content/cards/GameFeatureShowcase.vue'
import GalleryMiniCard from '../../../app/components/content/cards/GalleryMiniCard.vue'
import type { GameCardData, GalleryCardData } from '../../../app/types/content'

const global = { stubs: { NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }, UIcon: true } }
const games: GameCardData[] = Array.from({ length: 6 }, (_, index) => ({
  id: index ? String(index + 1) : '9007199254740993', title: `游戏 ${index + 1}`, summary: '', author: '作者',
  coverUrl: `/game-${index + 1}.jpg`, ratio: '16:9', thumbHue: 0, engine: 'Unity', tags: [], views: '1', likes: '2', ago: ''
}))

it('keeps the current game and keyboard focus while switching and reordering the recommendations', async () => {
  const wrapper = mount(GameFeatureShowcase, { props: { items: games }, global, attachTo: document.body })
  const link = wrapper.get('[data-testid="game-showcase-cover-link"]')
  expect(link.attributes('href')).toBe('/games/9007199254740993')
  ;(link.element as HTMLAnchorElement).focus()
  await link.trigger('keydown', { key: 'ArrowLeft' })
  expect(link.attributes('href')).toBe('/games/6')
  expect(wrapper.get('[data-testid="game-showcase-cover-link"]').element).toBe(link.element)
  expect(document.activeElement).toBe(link.element)
  expect(wrapper.findAll('[data-testid="game-showcase-thumbnail"]')[5]!.attributes('aria-pressed')).toBe('true')
  await wrapper.setProps({ items: [games[5]!, games[0]!] })
  expect(wrapper.get('[data-testid="game-showcase-title"]').text()).toBe('游戏 6')
  await wrapper.setProps({ items: [games[0]!] })
  expect(link.attributes('href')).toBe('/games/9007199254740993')
  expect(wrapper.find('[data-testid="game-showcase-next"]').exists()).toBe(false)
})

it('isolates outgoing game cover failures and retries a replaced cover URL', async () => {
  const wrapper = mount(GameFeatureShowcase, { props: { items: games }, global })
  const outgoing = wrapper.get('[data-testid="game-showcase-cover"]')
  await wrapper.get('[data-testid="game-showcase-next"]').trigger('click')
  await outgoing.trigger('error')
  expect(wrapper.get('[data-testid="game-showcase-cover"]').attributes('src')).toBe('/game-2.jpg')
  await wrapper.get('[data-testid="game-showcase-previous"]').trigger('click')
  expect(wrapper.find('[data-testid="game-showcase-cover"]').exists()).toBe(false)
  await wrapper.setProps({ items: [{ ...games[0]!, coverUrl: '/replaced.jpg' }] })
  expect(wrapper.get('[data-testid="game-showcase-cover"]').attributes('src')).toBe('/replaced.jpg')
})

it('shows an inactive skeleton until game data is available', async () => {
  const wrapper = mount(GameFeatureShowcase, { props: { items: [], loading: true }, global })
  expect(wrapper.get('[data-testid="games-popular-skeleton"]').attributes('aria-busy')).toBe('true')
  expect(wrapper.find('a').exists()).toBe(false)
  await wrapper.setProps({ items: [games[0]!], loading: false })
  expect(wrapper.get('[data-testid="game-showcase-read"]').attributes('href')).toBe('/games/9007199254740993')
  await wrapper.setProps({ items: [] })
  expect(wrapper.find('section').exists()).toBe(false)
})

it('recovers gallery cover and avatar images after failed URLs are replaced', async () => {
  const data: GalleryCardData = { id: 'g1', title: '画集', author: '画师', avatarUrl: '/avatar.jpg',
    coverUrl: '/gallery.jpg', ratio: '1:1', tags: [], views: '1', likes: '2', ago: '', thumbHue: 0 }
  const wrapper = mount(GalleryMiniCard, { props: { data }, global })
  await wrapper.get('.gallery-mini-card__image').trigger('error')
  await wrapper.get('img').trigger('error')
  expect(wrapper.findAll('img')).toHaveLength(0)
  expect(wrapper.get('[data-testid="content-cover-placeholder"]').attributes('aria-label')).toBe('画集')
  await wrapper.setProps({ data: { ...data, coverUrl: '/new-gallery.jpg', avatarUrl: '/new-avatar.jpg' } })
  expect(wrapper.findAll('img').map(image => image.attributes('src'))).toEqual(['/new-gallery.jpg', '/new-avatar.jpg'])
})
