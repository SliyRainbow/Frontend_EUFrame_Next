import { mount } from '@vue/test-utils'
import MusicMiniCard from '../../../app/components/content/cards/MusicMiniCard.vue'
const data = { id: '1', rank: 1, title: 'Track', artist: 'Artist', album: 'Album', summary: '', duration: '03:20', coverHue: 120, coverUrl: null, tags: [], date: '', views: '0', likes: '0' }
const global = { stubs: { NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } }
describe('MusicMiniCard', () => {
  it('is chromeless, links to detail and hides rank by default', () => {
    const wrapper = mount(MusicMiniCard, { props: { data }, global })
    expect(wrapper.get('[data-testid="music-mini-card"]').attributes('href')).toBe('/music/1')
    expect(wrapper.find('[data-testid="music-mini-card-rank"]').exists()).toBe(false)
    const link = wrapper.get('[data-testid="music-mini-card"]')
    const cover = wrapper.get('[data-testid="music-mini-card-cover"]')
    expect(link.classes()).toContain('focus-visible:ring-2')
    expect(link.classes()).toContain('focus-visible:ring-blue-400')
    expect(cover.classes()).toEqual(expect.arrayContaining(['border', 'bg-slate-50']))
    expect(cover.attributes('style') ?? '').not.toContain('hsl(')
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
