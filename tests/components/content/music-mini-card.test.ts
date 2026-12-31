import { mount } from '@vue/test-utils'
import MusicMiniCard from '../../../app/components/content/cards/MusicMiniCard.vue'

const data = { id: '1', rank: 1, title: 'Track', author: 'Publisher', avatarUrl: '/publisher.png', artist: 'Artist', album: 'Album', summary: '', duration: '03:20', coverHue: 120, coverUrl: null, tags: [], date: '', views: '0', likes: '0' }
const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }
  }
}
describe('MusicMiniCard', () => {
  beforeEach(() => {
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false)
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('carries the same surface as the video card, links to detail and hides rank by default', () => {
    // 以前它本身无底色，只在首页被全局样式临时套上卡片底色——换个页面就换个样子
    const wrapper = mount(MusicMiniCard, { props: { data }, global })
    expect(wrapper.get('[data-testid="music-mini-card-link"]').attributes('href')).toBe('/music/1')
    expect(wrapper.find('[data-testid="music-mini-card-rank"]').exists()).toBe(false)
    const card = wrapper.get('[data-testid="music-mini-card"]')
    const link = wrapper.get('[data-testid="music-mini-card-link"]')
    const stage = wrapper.get('[data-testid="music-mini-card-media"]')
    const cover = wrapper.get('[data-testid="music-mini-card-cover"]')
    const vinyl = wrapper.get('[data-testid="music-mini-card-vinyl"]')
    expect(card.classes()).toContain('bg-[var(--ef-content-card-surface)]')
    expect(card.classes()).toContain('music-mini-card')
    expect(stage.classes()).toEqual(expect.arrayContaining(['music-mini-card__capsule', 'bg-[var(--ef-content-card-media)]']))
    expect(vinyl.attributes('aria-hidden')).toBe('true')
    expect(link.classes()).toContain('focus-visible:ring-2')
    expect(link.classes()).toContain('focus-visible:ring-blue-400')
    expect(cover.classes()).toEqual(expect.arrayContaining(['music-mini-card__cover', 'aspect-square']))
    expect(cover.attributes('style') ?? '').not.toContain('hsl(')
    expect(wrapper.get('[data-testid="music-mini-card-author"]').text()).toBe('Publisher')
    expect(wrapper.get('[data-testid="music-mini-card-author"]').classes()).toEqual(expect.arrayContaining(['min-w-0', 'truncate']))
    expect(wrapper.get('[data-testid="music-mini-card-stats"]').text()).toContain('0')
    expect(wrapper.get('[data-testid="music-mini-card-avatar"]').attributes('src')).toBe('/publisher.png')
    expect(wrapper.text()).not.toContain('Artist')
    expect(wrapper.text()).not.toContain('Album')
  })

  it('falls back when an avatar fails and retries when its URL changes', async () => {
    const wrapper = mount(MusicMiniCard, { props: { data }, global })
    await wrapper.get('[data-testid="music-mini-card-avatar"]').trigger('error')
    expect(wrapper.get('[data-testid="music-mini-card-avatar-fallback"]').attributes('aria-label')).toBe('Publisher')
    await wrapper.setProps({ data: { ...data, avatarUrl: '/updated-publisher.png' } })
    expect(wrapper.get('[data-testid="music-mini-card-avatar"]').attributes('src')).toBe('/updated-publisher.png')
    await wrapper.setProps({ data: { ...data, avatarUrl: 'javascript:alert(1)' } })
    expect(wrapper.find('[data-testid="music-mini-card-avatar"]').exists()).toBe(false)
  })

  it('draws no duration badge when the duration is unknown', () => {
    const wrapper = mount(MusicMiniCard, { props: { data: { ...data, duration: '' } }, global })
    expect(wrapper.find('[data-testid="music-mini-card-duration"]').exists()).toBe(false)
  })
  it('renders an optional padded rank', () => {
    const wrapper = mount(MusicMiniCard, { props: { data, rank: 3 }, global })
    const rank = wrapper.get('[data-testid="music-mini-card-rank"]')
    expect(rank.text()).toBe('03')
    expect(rank.classes()).toEqual(expect.arrayContaining(['rounded-[20px]', 'px-2.5', 'py-1.5']))
    expect(rank.classes()).toContain('bg-[var(--md-sys-color-surface-container-lowest)]')
    expect(rank.classes()).toContain('text-[var(--md-sys-color-on-surface)]')
  })
})
