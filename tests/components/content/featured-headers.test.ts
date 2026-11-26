import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import GameFeatureShowcase from '../../../app/components/content/cards/GameFeatureShowcase.vue'
import VideoFeatureCarousel from '../../../app/components/content/cards/VideoFeatureCarousel.vue'
import GalleryFeatureCard from '../../../app/components/content/cards/GalleryFeatureCard.vue'
import GalleryFeatureShowcase from '../../../app/components/content/cards/GalleryFeatureShowcase.vue'
import ContentPublisherAvatar from '../../../app/components/content/common/ContentPublisherAvatar.vue'
import ContentCardTags from '../../../app/components/content/common/ContentCardTags.vue'
import LiteratureFeatureCarousel from '../../../app/components/content/cards/LiteratureFeatureCarousel.vue'
import type { GameCardData, GalleryCardData, VideoCardData } from '../../../app/types/content'

const global = { stubs: { NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }, UIcon: true } }
const games: GameCardData[] = Array.from({ length: 6 }, (_, index) => ({
  id: index ? String(index + 1) : '9007199254740993', title: `游戏 ${index + 1}`, summary: `游戏简介 ${index + 1}`, editorRecommendation: `编辑推荐 ${index + 1}`, author: '作者',
  coverUrl: `/game-${index + 1}.jpg`, ratio: '16:9', thumbHue: 0, engine: 'Unity', tags: [], views: '1', likes: '2', ago: ''
}))

const activeCard = '[data-testid="game-showcase-feature"]'

beforeEach(() => {
  // 组件测试不请求图片，默认模拟尚未完成的加载过程。
  vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false)
})
afterEach(() => { vi.restoreAllMocks() })

it('keeps the selected game and moves keyboard focus through stable work selectors', async () => {
  const wrapper = mount(GameFeatureShowcase, { props: { items: games }, global, attachTo: document.body })
  try {
    expect(wrapper.get('[data-testid="game-showcase-cover-link"]').attributes('href')).toBe('/games/9007199254740993')
    const first = wrapper.findAll('[data-testid="game-showcase-choice"]')[0]!
    ;(first.element as HTMLButtonElement).focus()
    await first.trigger('keydown', { key: 'ArrowLeft' })
    await nextTick()
    const selected = wrapper.findAll('[data-testid="game-showcase-choice"]')[5]!
    expect(document.activeElement).toBe(selected.element)
    expect(selected.attributes('aria-pressed')).toBe('true')
    expect(wrapper.get('[data-testid="game-showcase-cover-link"]').attributes('href')).toBe('/games/6')
    await wrapper.setProps({ items: [games[5]!, games[0]!] })
    expect(wrapper.get('[data-testid="game-showcase-title"]').text()).toBe('游戏 6')
    expect(wrapper.findAll('[data-testid="game-showcase-choice"]')[0]!.element).toBe(selected.element)
    await wrapper.setProps({ items: [games[0]!] })
    expect(wrapper.get('[data-testid="game-showcase-link"]').attributes('href')).toBe('/games/9007199254740993')
    expect(wrapper.get('[data-testid="game-showcase-link"] u-icon-stub').attributes('name')).toBe('i-lucide-gamepad-2')
    expect(wrapper.find('[data-testid="game-showcase-next"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="game-showcase-choices"]').exists()).toBe(false)
  } finally { wrapper.unmount() }
})

it('selects a game through its directory without navigating or changing selection on hover', async () => {
  const wrapper = mount(GameFeatureShowcase, { props: { items: games }, global })
  const choices = wrapper.findAll('[data-testid="game-showcase-choice"]')
  await choices[1]!.trigger('pointerenter', { pointerType: 'mouse', buttons: 0 })
  expect(wrapper.get(activeCard).attributes('data-active-id')).toBe(games[0]!.id)
  await choices[1]!.trigger('click')
  expect(wrapper.get(activeCard).attributes('data-active-id')).toBe(games[1]!.id)
  expect(choices[1]!.attributes('aria-pressed')).toBe('true')
  expect(choices[1]!.element.tagName).toBe('BUTTON')
  expect(wrapper.get('[data-testid="game-showcase-link"]').attributes('href')).toBe('/games/2')
  expect(wrapper.get('[data-testid="game-showcase-summary"]').text()).toBe('编辑推荐 2')
  expect(wrapper.get('[data-testid="game-showcase-stats"]').text()).toContain('浏览')
  expect(wrapper.get('[data-testid="game-showcase-stats"]').text()).toContain('喜欢')
})

it('supports vertical keyboard browsing and keeps manual controls synchronized', async () => {
  const wrapper = mount(GameFeatureShowcase, { props: { items: games }, global, attachTo: document.body })
  try {
    const choices = wrapper.findAll('[data-testid="game-showcase-choice"]')
    ;(choices[0]!.element as HTMLButtonElement).focus()
    await choices[0]!.trigger('keydown', { key: 'ArrowDown' })
    await nextTick()
    expect(document.activeElement).toBe(choices[1]!.element)
    expect(choices[1]!.attributes('aria-pressed')).toBe('true')
    expect(wrapper.find('.ui-carousel-pagination__items').exists()).toBe(false)
    expect(choices[1]!.find('.carousel-progress').exists()).toBe(true)
    await choices[1]!.trigger('keydown', { key: 'End' })
    await nextTick()
    expect(document.activeElement).toBe(choices[5]!.element)
    await wrapper.get('[data-testid="game-showcase-next"]').trigger('click')
    expect(wrapper.get(activeCard).attributes('data-active-id')).toBe(games[0]!.id)
    await choices[0]!.trigger('keydown', { key: 'Home' })
    expect(wrapper.get('[data-testid="game-showcase-link"]').attributes('href')).toBe('/games/9007199254740993')
    expect(wrapper.get('[data-testid="game-showcase-link"] u-icon-stub').attributes('name')).toBe('i-lucide-gamepad-2')
  } finally { wrapper.unmount() }
})

it('isolates outgoing game cover failures and retries a replaced cover URL', async () => {
  const wrapper = mount(GameFeatureShowcase, { props: { items: games }, global })
  const outgoing = wrapper.get('[data-testid="game-showcase-cover"]')
  await wrapper.get('[data-testid="game-showcase-next"]').trigger('click')
  await outgoing.trigger('error')
  expect(wrapper.get('[data-testid="game-showcase-cover"]').attributes('src')).toBe('/game-2.jpg')
  await wrapper.get('[data-testid="game-showcase-previous"]').trigger('click')
  expect(wrapper.find('[data-testid="game-showcase-cover"]').exists()).toBe(false)
  expect(wrapper.find('[data-testid="game-showcase-empty-cover"]').exists()).toBe(true)
  await wrapper.setProps({ items: [{ ...games[0]!, coverUrl: '/replaced.jpg' }] })
  expect(wrapper.get('[data-testid="game-showcase-cover"]').attributes('src')).toBe('/replaced.jpg')
})

it('shows an inactive layout until game data is available and omits an empty Hero', async () => {
  const wrapper = mount(GameFeatureShowcase, { props: { items: [], loading: true }, global })
  expect(wrapper.get('[data-testid="games-popular-skeleton"]').attributes('aria-busy')).toBe('true')
  expect(wrapper.find('a').exists()).toBe(false)
  expect(wrapper.findAll('[data-testid="game-showcase-choice-skeleton"]')).toHaveLength(6)
  await wrapper.setProps({ items: [games[0]!], loading: false })
  expect(wrapper.get('[data-testid="game-showcase-link"]').attributes('href')).toBe('/games/9007199254740993')
  await wrapper.setProps({ items: [] })
  expect(wrapper.find('section').exists()).toBe(false)
})

it('rotates games every eight seconds, resets after manual selection and clears its timer', async () => {
  vi.useFakeTimers()
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  const wrapper = mount(GameFeatureShowcase, { props: { items: games }, global })
  await vi.advanceTimersByTimeAsync(7999)
  expect(wrapper.get(activeCard).attributes('data-active-id')).toBe(games[0]!.id)
  await vi.advanceTimersByTimeAsync(1)
  expect(wrapper.get(activeCard).attributes('data-active-id')).toBe(games[1]!.id)
  await wrapper.findAll('[data-testid="game-showcase-choice"]')[3]!.trigger('click')
  await vi.advanceTimersByTimeAsync(7999)
  expect(wrapper.get(activeCard).attributes('data-active-id')).toBe(games[3]!.id)
  await vi.advanceTimersByTimeAsync(1)
  expect(wrapper.get(activeCard).attributes('data-active-id')).toBe(games[4]!.id)
  await wrapper.setProps({ items: [games[0]!] })
  expect(vi.getTimerCount()).toBe(0)
  await wrapper.setProps({ items: games, loading: true })
  expect(vi.getTimerCount()).toBe(0)
  await wrapper.setProps({ loading: false })
  expect(vi.getTimerCount()).toBe(1)
  wrapper.unmount()
  expect(vi.getTimerCount()).toBe(0)
})

it('pauses game rotation while controls are hovered, keyboard focus is active or the page is hidden', async () => {
  vi.useFakeTimers()
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  const wrapper = mount(GameFeatureShowcase, { props: { items: games }, global })
  const region = wrapper.get('section')
  await vi.advanceTimersByTimeAsync(8000)
  await wrapper.get('.game-showcase__sidebar').trigger('pointerenter', { pointerType: 'mouse' })
  await vi.advanceTimersByTimeAsync(16000)
  expect(wrapper.get(activeCard).attributes('data-active-id')).toBe(games[1]!.id)
  await region.trigger('mouseleave')
  await vi.advanceTimersByTimeAsync(8000)
  expect(wrapper.get(activeCard).attributes('data-active-id')).toBe(games[2]!.id)
  await region.trigger('keydown', { key: 'Tab' })
  await vi.advanceTimersByTimeAsync(16000)
  expect(wrapper.get(activeCard).attributes('data-active-id')).toBe(games[2]!.id)
  hidden.mockReturnValue(true)
  document.dispatchEvent(new Event('visibilitychange'))
  await region.trigger('focusout', { relatedTarget: document.body })
  await vi.advanceTimersByTimeAsync(16000)
  expect(wrapper.get(activeCard).attributes('data-active-id')).toBe(games[2]!.id)
  hidden.mockReturnValue(false)
  document.dispatchEvent(new Event('visibilitychange'))
  await vi.advanceTimersByTimeAsync(8000)
  expect(wrapper.get(activeCard).attributes('data-active-id')).toBe(games[3]!.id)
})

it('continues game rotation over the artwork and resumes after a pointer selection leaves the directory', async () => {
  vi.useFakeTimers()
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  const wrapper = mount(GameFeatureShowcase, { props: { items: games }, global })
  try {
    await wrapper.get('section').trigger('mouseenter')
    await vi.advanceTimersByTimeAsync(8000)
    expect(wrapper.get(activeCard).attributes('data-active-id')).toBe(games[1]!.id)
    const directory = wrapper.get('.game-showcase__sidebar')
    const choice = wrapper.findAll('[data-testid="game-showcase-choice"]')[3]!
    await directory.trigger('pointerenter', { pointerType: 'mouse' })
    await choice.trigger('pointerdown', { pointerType: 'mouse' })
    await choice.trigger('focusin')
    await choice.trigger('click')
    await vi.advanceTimersByTimeAsync(16000)
    expect(wrapper.get(activeCard).attributes('data-active-id')).toBe(games[3]!.id)
    await directory.trigger('pointerleave', { pointerType: 'mouse' })
    await vi.advanceTimersByTimeAsync(8000)
    expect(wrapper.get(activeCard).attributes('data-active-id')).toBe(games[4]!.id)
  } finally { wrapper.unmount() }
})

it('respects reduced motion for game rotation while retaining manual navigation', async () => {
  vi.useFakeTimers()
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() } as unknown as MediaQueryList)
  const wrapper = mount(GameFeatureShowcase, { props: { items: games }, global })
  await vi.advanceTimersByTimeAsync(16000)
  expect(wrapper.get(activeCard).attributes('data-active-id')).toBe(games[0]!.id)
  await wrapper.get('[data-testid="game-showcase-next"]').trigger('click')
  expect(wrapper.get(activeCard).attributes('data-active-id')).toBe(games[1]!.id)
  expect(vi.getTimerCount()).toBe(0)
})

it('pauses rotation while game tags are expanded and resets them when selecting another game', async () => {
  vi.useFakeTimers()
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  const first = { ...games[0]!, tags: ['C++ & MLP', '冒险', '单人', '解谜', '友情', '剧情'] }
  const second = { ...games[1]!, tags: ['探索'] }
  const wrapper = mount(GameFeatureShowcase, { props: { items: [first, second] }, global })
  try {
    const tags = () => wrapper.get('[data-testid="content-card-tags"]')
    await wrapper.get('[data-testid="content-card-tags-more"]').trigger('click')
    expect(tags().attributes('data-expanded')).toBe('true')
    expect(tags().findAll('a')).toHaveLength(first.tags.length)
    await tags().find('a').trigger('keydown', { key: 'ArrowRight' })
    await vi.advanceTimersByTimeAsync(16000)
    expect(wrapper.get(activeCard).attributes('data-active-id')).toBe(first.id)
    await wrapper.get('[data-testid="game-showcase-next"]').trigger('pointerdown', { pointerType: 'mouse' })
    await wrapper.get('[data-testid="game-showcase-next"]').trigger('click')
    expect(tags().attributes('data-expanded')).toBe('false')
    expect(tags().text()).toBe('探索')
    await vi.advanceTimersByTimeAsync(8000)
    expect(wrapper.get(activeCard).attributes('data-active-id')).toBe(first.id)
    expect(tags().attributes('data-expanded')).toBe('false')
    await wrapper.setProps({ items: [games[0]!] })
    expect(wrapper.find('[data-testid="content-card-tags"]').exists()).toBe(false)
  } finally { wrapper.unmount() }
})

it('pauses video rotation while tags are expanded and resets the tag list when the selected work changes', async () => {
  vi.useFakeTimers()
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  const data: VideoCardData = {
    id: 'v1', title: '视频一', uploader: '发布者', duration: '01:00', plays: '123', likes: '2',
    thumbHue: 0, avatarHue: 0, danmaku: '0', relativeTime: '', followed: false,
    tags: ['C++ & MLP', '冒险', '友情', '同人', '剧情', '创作']
  }
  const wrapper = mount(VideoFeatureCarousel, { props: { items: [data, { ...data, id: 'v2', title: '视频二', tags: [] }] }, global })
  try {
    const tags = () => wrapper.get('[data-testid="content-card-tags"]')
    await wrapper.get('[data-testid="content-card-tags-more"]').trigger('click')
    expect(tags().attributes('data-expanded')).toBe('true')
    expect(tags().findAll('a')).toHaveLength(data.tags.length)
    await tags().find('a').trigger('keydown', { key: 'ArrowRight' })
    await vi.advanceTimersByTimeAsync(15000)
    expect(wrapper.get('[data-testid="video-hero-title"]').text()).toBe('视频一')
    await wrapper.get('[data-testid="video-hero-next"]').trigger('pointerdown', { pointerType: 'mouse' })
    await wrapper.get('[data-testid="video-hero-next"]').trigger('click')
    expect(wrapper.get('[data-testid="video-hero-title"]').text()).toBe('视频二')
    expect(wrapper.find('[data-testid="content-card-tags"]').exists()).toBe(false)
    await vi.advanceTimersByTimeAsync(5000)
    expect(wrapper.get('[data-testid="video-hero-title"]').text()).toBe('视频一')
    expect(tags().attributes('data-expanded')).toBe('false')
  } finally { wrapper.unmount() }
})

it('renders publisher avatars for both Heroes without a featured badge', () => {
  const game = mount(GameFeatureShowcase, { props: { items: [{ ...games[0]!, avatarUrl: '/game-author.jpg' }] }, global })
  expect(game.get('[data-testid="content-publisher-avatar-image"]').attributes('src')).toBe('/game-author.jpg')
  expect(game.find('[data-testid="content-featured-badge"]').exists()).toBe(false)
  expect(game.findAll('[data-testid="game-showcase-title"]')).toHaveLength(1)
  expect(game.get('[data-testid="game-showcase-feature"]').attributes('aria-labelledby')).toBe(game.get('[data-testid="game-showcase-title"]').attributes('id'))
  const data: VideoCardData = {
    id: 'v1', title: '视频', uploader: '视频发布者', avatarUrl: '/video-author.jpg',
    duration: '01:00', plays: '123', likes: '2', thumbHue: 0, avatarHue: 0,
    danmaku: '0', relativeTime: '', followed: false, tags: []
  }
  const video = mount(VideoFeatureCarousel, { props: { items: [data] }, global })
  expect(video.get('[data-testid="content-publisher-avatar-image"]').attributes('src')).toBe('/video-author.jpg')
  expect(video.find('[data-testid="content-featured-badge"]').exists()).toBe(false)
})

it('falls back for missing or unsafe publisher avatars and recovers when the image changes', async () => {
  const wrapper = mount(ContentPublisherAvatar, { global })
  expect(wrapper.find('img').exists()).toBe(false)
  expect(wrapper.find('[data-testid="content-publisher-avatar-fallback"]').exists()).toBe(true)
  await wrapper.setProps({ src: 'javascript:alert(1)' })
  expect(wrapper.find('img').exists()).toBe(false)
  await wrapper.setProps({ src: '/author.jpg' })
  const old = wrapper.get('img')
  await wrapper.setProps({ src: '/new-author.jpg' })
  await old.trigger('error')
  expect(wrapper.get('img').attributes('src')).toBe('/new-author.jpg')
  await wrapper.get('img').trigger('error')
  expect(wrapper.find('img').exists()).toBe(false)
  await wrapper.setProps({ src: '/replacement-author.jpg' })
  expect(wrapper.get('img').attributes('src')).toBe('/replacement-author.jpg')
})

it('shows the current literature publisher avatar and uses a fallback for a work without one', async () => {
  const book = { id: 'b1', title: '文学作品', summary: '', author: '文学发布者', avatarUrl: '/book-author.jpg', words: '1000', views: '1', likes: '2', tags: [], readingMinutes: 5 }
  const wrapper = mount(LiteratureFeatureCarousel, { props: { items: [book, { ...book, id: 'b2', author: '另一位发布者', avatarUrl: null }] }, global })
  try {
    const publisher = () => wrapper.get('[data-testid="literature-carousel-publisher"]')
    expect(publisher().get('img').attributes('src')).toBe('/book-author.jpg')
    await wrapper.get('[data-testid="literature-carousel-next"]').trigger('click')
    expect(publisher().text()).toBe('另一位发布者')
    expect(publisher().find('[data-testid="content-publisher-avatar-fallback"]').exists()).toBe(true)
  } finally { wrapper.unmount() }
})

it('recovers gallery cover and avatar images after failed URLs are replaced', async () => {
  const data: GalleryCardData = { id: 'g1', title: '画集', author: '画师', avatarUrl: '/avatar.jpg',
    coverUrl: '/gallery.jpg', ratio: '1:1', tags: [], views: '1', likes: '2', ago: '', thumbHue: 0 }
  const wrapper = mount(GalleryFeatureCard, { props: { data }, global })
  await wrapper.get('[data-testid="gallery-feature-cover"]').trigger('error')
  await wrapper.get('img').trigger('error')
  expect(wrapper.findAll('img')).toHaveLength(0)
  expect(wrapper.get('[data-testid="content-cover-placeholder"]').attributes('aria-label')).toBe('画集')
  await wrapper.setProps({ data: { ...data, coverUrl: '/new-gallery.jpg', avatarUrl: '/new-avatar.jpg' } })
  expect(wrapper.findAll('img').map(image => image.attributes('src'))).toEqual(['/new-gallery.jpg', '/new-avatar.jpg'])
})

it('keeps gallery links stable during keyboard browsing and omits the showcase for an empty feed', async () => {
  const data: GalleryCardData = { id: 'g1', title: '画集', author: '画师',
    coverUrl: '/gallery.jpg', ratio: '1:1', tags: [], views: '1', likes: '2', ago: '', thumbHue: 0 }
  const wrapper = mount(GalleryFeatureShowcase, { props: { items: [data, { ...data, id: 'g2' }] }, global, attachTo: document.body })
  expect(wrapper.find('h2').exists()).toBe(false)
  expect(wrapper.get('[data-testid="gallery-feature-showcase"]').attributes('aria-label')).toBe('精选画廊')
  const viewport = wrapper.get('[data-testid="gallery-feature-scroll"]')
  const cards = wrapper.findAll('[data-testid="gallery-feature-card"]')
  const links = wrapper.findAll('[data-testid="gallery-feature-link"]')
  ;(links[0]!.element as HTMLAnchorElement).focus()
  await links[0]!.trigger('keydown', { key: 'ArrowRight' })
  expect(document.activeElement).toBe(links[1]!.element)
  expect(cards[1]!.attributes('data-active')).toBe('true')
  expect(links[1]!.attributes('href')).toBe('/gallery/g2')
  await links[1]!.trigger('keydown', { key: 'Home' })
  expect(document.activeElement).toBe(links[0]!.element)
  await viewport.trigger('keydown', { key: 'End' })
  await wrapper.setProps({ items: [], loading: true })
  expect(wrapper.get('[data-testid="gallery-feature-showcase"]').attributes('aria-busy')).toBe('true')
  expect(wrapper.findAll('a')).toHaveLength(0)
  expect(wrapper.findAll('[data-testid="gallery-feature-skeleton-card"]')).toHaveLength(6)
  await wrapper.setProps({ loading: false })
  expect(wrapper.find('section').exists()).toBe(false)
})

it('restores each gallery caption when its own resize finishes and resets on data replacement', async () => {
  vi.useFakeTimers()
  const data: GalleryCardData = { id: 'g1', title: '画集', author: '画师',
    coverUrl: '/gallery.jpg', ratio: '1:1', tags: [], views: '1', likes: '2', ago: '', thumbHue: 0 }
  const wrapper = mount(GalleryFeatureShowcase, { props: { items: [data, { ...data, id: 'g2' }, { ...data, id: 'g3' }] }, global })
  try {
    const turning = () => wrapper.findAll('[data-turning="true"]')
    await wrapper.get('[data-testid="gallery-feature-next"]').trigger('click')
    expect(turning()).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(250)
    await wrapper.get('[data-testid="gallery-feature-next"]').trigger('click')
    expect(turning()).toHaveLength(3)
    await vi.advanceTimersByTimeAsync(150)
    expect(turning().map(card => card.get('[data-testid="gallery-feature-link"]').attributes('href')))
      .toEqual(['/gallery/g2', '/gallery/g3'])
    await vi.advanceTimersByTimeAsync(250)
    expect(turning()).toHaveLength(0)
    await wrapper.get('[data-testid="gallery-feature-previous"]').trigger('click')
    await wrapper.setProps({ items: [{ ...data, id: 'replacement' }] })
    expect(turning()).toHaveLength(0)
    expect(wrapper.get('[data-testid="gallery-feature-link"]').attributes('href')).toBe('/gallery/replacement')
  } finally {
    wrapper.unmount()
    expect(vi.getTimerCount()).toBe(0)
    vi.useRealTimers()
  }
})

it('shows gallery captions immediately when reduced motion is enabled', async () => {
  vi.useFakeTimers()
  vi.spyOn(window, 'matchMedia').mockReturnValue({
    matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn()
  } as unknown as MediaQueryList)
  const data: GalleryCardData = { id: 'g1', title: '画集', author: '画师',
    coverUrl: '/gallery.jpg', ratio: '1:1', tags: [], views: '1', likes: '2', ago: '', thumbHue: 0 }
  const wrapper = mount(GalleryFeatureShowcase, { props: { items: [data, { ...data, id: 'g2' }] }, global })
  try {
    await wrapper.get('[data-testid="gallery-feature-next"]').trigger('click')
    expect(wrapper.find('[data-turning="true"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="gallery-feature-card"]')[1]!.attributes('data-active')).toBe('true')
  } finally {
    wrapper.unmount()
    expect(vi.getTimerCount()).toBe(0)
    vi.useRealTimers()
  }
})

it('replaces gallery images that failed before client hydration with neutral placeholders', async () => {
  const complete = vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true)
  const naturalWidth = vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(0)
  try {
    const data: GalleryCardData = { id: 'g1', title: '画集', author: '画师', avatarUrl: '/unavailable-author.jpg',
      coverUrl: '/unavailable-cover.jpg', ratio: '1:1', tags: [], views: '1', likes: '2', ago: '', thumbHue: 0 }
    const wrapper = mount(GalleryFeatureCard, { props: { data }, global })
    await nextTick()
    expect(wrapper.findAll('img')).toHaveLength(0)
    expect(wrapper.find('[data-testid="content-cover-placeholder"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="content-publisher-avatar-fallback"]').exists()).toBe(true)
  } finally {
    complete.mockRestore()
    naturalWidth.mockRestore()
  }
})

it('preserves recommendation order and each work link when covers are missing or unusually long', () => {
  const data: GalleryCardData = { id: 'g1', title: '画集', author: '画师', coverUrl: '/gallery.jpg',
    coverWidth: 800, coverHeight: 600, ratio: '1:1', tags: [], views: '1', likes: '2', ago: '', thumbHue: 0 }
  const source = Array.from({ length: 6 }, (_, index) => ({ ...data, id: `g${index + 1}`,
    coverUrl: index === 0 || index === 3 ? null : `/gallery-${index}.jpg`, coverHeight: index === 4 ? 6000 : 600 }))
  const originalIds = source.map(item => item.id)
  const wrapper = mount(GalleryFeatureShowcase, { props: { items: source }, global })
  const cards = wrapper.findAll('[data-testid="gallery-feature-card"]')
  const links = wrapper.findAll('[data-testid="gallery-feature-link"]')
  expect(links[0]!.attributes('href')).toBe('/gallery/g1')
  expect(links[4]!.attributes('href')).toBe('/gallery/g5')
  expect(cards[4]!.classes()).toContain('is-long-cover')
  expect(links.map(link => link.attributes('href'))).toEqual(originalIds.map(id => `/gallery/${id}`))
  expect(source.map(item => item.id)).toEqual(originalIds)
})

it('keeps gallery tag navigation independent of the work link, keyboard selection and rotation', async () => {
  vi.useFakeTimers()
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  const data: GalleryCardData = { id: 'g1', title: '画集', author: '画师', coverUrl: '/gallery.jpg',
    ratio: '1:1', tags: ['C++ & MLP', '风景', '同人', '创作', '社区', '友情'], views: '1', likes: '2', ago: '', thumbHue: 0 }
  const wrapper = mount(GalleryFeatureShowcase, { props: { items: [data, { ...data, id: 'g2', tags: ['角色'] }] }, global, attachTo: document.body })
  try {
    expect(wrapper.findAllComponents(ContentCardTags)).toHaveLength(1)
    expect(wrapper.find('a a').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="gallery-feature-link"]').map(link => link.attributes('href'))).toEqual(['/gallery/g1', '/gallery/g2'])
    await wrapper.get('[data-testid="content-card-tags-more"]').trigger('click')
    const tags = wrapper.get('[data-testid="content-card-tags"]')
    const tagLink = tags.get('a')
    ;(tagLink.element as HTMLAnchorElement).focus()
    await tagLink.trigger('keydown', { key: 'ArrowRight' })
    expect(wrapper.get('[data-testid="gallery-feature-card"]').attributes('data-active')).toBe('true')
    expect(document.activeElement).toBe(tagLink.element)
    ;(tagLink.element as HTMLAnchorElement).blur()
    await wrapper.get('section').trigger('mouseleave')
    await vi.advanceTimersByTimeAsync(16000)
    expect(wrapper.get('[data-testid="gallery-feature-card"]').attributes('data-active')).toBe('true')
    await wrapper.get('[data-testid="gallery-feature-next"]').trigger('click')
    expect(wrapper.getComponent(ContentCardTags).props('tags')).toEqual(['角色'])
    expect(wrapper.get('[data-testid="content-card-tags"]').attributes('data-expanded')).toBe('false')
  } finally { wrapper.unmount() }
})

it('selects a touch preview before navigation and allows the next tap to open it', async () => {
  const data: GalleryCardData = { id: 'g1', title: '画集', author: '画师', ratio: '1:1', tags: [], views: '1', likes: '2', ago: '', thumbHue: 0 }
  const wrapper = mount(GalleryFeatureShowcase, { props: { items: [data, { ...data, id: 'g2' }] }, global })
  const links = wrapper.findAll('[data-testid="gallery-feature-link"]')
  const link = links[1]!
  await link.trigger('pointerdown', { pointerType: 'touch', isPrimary: true, pointerId: 1, clientX: 0, clientY: 0 })
  await link.trigger('focusin')
  expect(wrapper.findAll('[data-testid="gallery-feature-card"]')[0]!.attributes('data-active')).toBe('true')
  await link.trigger('pointerup', { pointerType: 'touch', isPrimary: true, pointerId: 1, clientX: 0, clientY: 0 })
  const first = new Event('touchend', { bubbles: true, cancelable: true })
  link.element.dispatchEvent(first)
  await wrapper.vm.$nextTick()
  expect(first.defaultPrevented).toBe(true)
  expect(wrapper.findAll('[data-testid="gallery-feature-card"]')[1]!.attributes('data-active')).toBe('true')
  const second = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 })
  link.element.dispatchEvent(second)
  expect(second.defaultPrevented).toBe(false)
  wrapper.unmount()
})

it('activates a gallery touch link once and leaves drags and context menus alone', async () => {
  const data: GalleryCardData = { id: 'g1', title: '画集', author: '画师', ratio: '1:1', tags: [], views: '1', likes: '2', ago: '', thumbHue: 0 }
  const wrapper = mount(GalleryFeatureShowcase, { props: { items: [data] }, global, attachTo: document.body })
  const link = wrapper.get('[data-testid="gallery-feature-browse"]')
  const activate = vi.spyOn(link.element as HTMLAnchorElement, 'click').mockImplementation(() => {})
  const point = { pointerType: 'touch', isPrimary: true, pointerId: 1, clientX: 40, clientY: 50 }
  try {
    await link.trigger('pointerdown', point)
    await link.trigger('pointerup', point)
    const tap = new Event('touchend', { bubbles: true, cancelable: true })
    link.element.dispatchEvent(tap)
    expect(tap.defaultPrevented).toBe(true)
    expect(activate).toHaveBeenCalledTimes(1)

    await link.trigger('pointerdown', point)
    await link.trigger('pointerup', { ...point, clientY: 100 })
    link.element.dispatchEvent(new Event('touchend', { bubbles: true, cancelable: true }))
    expect(activate).toHaveBeenCalledTimes(1)

    await link.trigger('pointerdown', point)
    await link.trigger('contextmenu')
    await link.trigger('pointerup', point)
    link.element.dispatchEvent(new Event('touchend', { bubbles: true, cancelable: true }))
    expect(activate).toHaveBeenCalledTimes(1)
  } finally { wrapper.unmount(); activate.mockRestore() }
})
