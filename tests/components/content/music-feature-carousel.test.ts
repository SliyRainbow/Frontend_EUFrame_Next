import { mount } from '@vue/test-utils'
import MusicFeatureCarousel from '../../../app/components/content/music/MusicFeatureCarousel.vue'
import type { MusicTrackData } from '../../../app/types/music'

const items: MusicTrackData[] = Array.from({ length: 6 }, (_, index) => ({
  id: String(index + 1), rank: index + 1, title: `音乐 ${index + 1}`, author: '发布者', artist: '艺人',
  album: '', summary: '', duration: '', coverHue: 0, coverUrl: '/cover.png', tags: [], date: '', views: '1', likes: '0'
}))
const global = { stubs: { NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }, UIcon: true } }

describe('MusicFeatureCarousel', () => {
  it('cycles up to five works and keeps the current work when feed order changes', async () => {
    const wrapper = mount(MusicFeatureCarousel, { props: { items }, global })
    expect(wrapper.findAll('[data-testid="music-carousel-slide"]')).toHaveLength(5)
    expect(wrapper.findAll('[data-testid="music-carousel-vinyl"]')).toHaveLength(5)
    const positions = () => wrapper.findAll('[data-testid="music-carousel-slide"]').map(slide => slide.attributes('data-position'))
    expect(positions()).toEqual(['active', 'next', 'next-outer', 'previous-outer', 'previous'])
    await wrapper.get('[data-testid="music-carousel-next"]').trigger('click')
    expect(positions()).toEqual(['previous', 'active', 'next', 'next-outer', 'previous-outer'])
    expect(wrapper.get('[data-testid="music-carousel-title"]').text()).toBe('音乐 2')
    expect(wrapper.get('[data-testid="music-carousel-cover-link"]').attributes('href')).toBe('/music/2')
    await wrapper.setProps({ items: [items[1]!, items[0]!] })
    expect(wrapper.get('[data-testid="music-carousel-title"]').text()).toBe('音乐 2')
    await wrapper.get('[data-testid="music-carousel-previous"]').trigger('click')
    expect(wrapper.get('[data-testid="music-carousel-title"]').text()).toBe('音乐 1')
    await wrapper.setProps({ items: [items[2]!] })
    expect(wrapper.get('[data-testid="music-carousel-title"]').text()).toBe('音乐 3')
    expect(wrapper.find('[data-testid="music-carousel-next"]').exists()).toBe(false)
    await wrapper.setProps({ items: [] })
    expect(wrapper.find('section').exists()).toBe(false)
  })

  it('rotates automatically, pauses on hover, resumes and disposes its timer', async () => {
    vi.useFakeTimers()
    const wrapper = mount(MusicFeatureCarousel, { props: { items }, global })
    await vi.advanceTimersByTimeAsync(8000)
    expect(wrapper.get('[data-testid="music-carousel-title"]').text()).toBe('音乐 2')
    await wrapper.get('section').trigger('mouseenter')
    await vi.advanceTimersByTimeAsync(9000)
    expect(wrapper.get('[data-testid="music-carousel-title"]').text()).toBe('音乐 2')
    await wrapper.get('section').trigger('mouseleave')
    await vi.advanceTimersByTimeAsync(8000)
    expect(wrapper.get('[data-testid="music-carousel-title"]').text()).toBe('音乐 3')
    expect(wrapper.find('[data-testid="music-carousel-pause"]').exists()).toBe(false)
    wrapper.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('uses a loading layout and a neutral placeholder for failed covers', async () => {
    const wrapper = mount(MusicFeatureCarousel, { props: { items: [], loading: true }, global })
    expect(wrapper.find('[data-testid="music-feature-carousel-skeleton"]').exists()).toBe(true)
    await wrapper.setProps({ items: [items[0]!], loading: false })
    await wrapper.get('img').trigger('error')
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.find('[data-testid="content-cover-placeholder"]').exists()).toBe(true)
  })

  it('keeps the selected work while focused or the page is hidden', async () => {
    vi.useFakeTimers()
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
    try {
      const wrapper = mount(MusicFeatureCarousel, { props: { items }, global })
      await wrapper.get('section').trigger('focusin')
      await vi.advanceTimersByTimeAsync(9000)
      expect(wrapper.get('[data-testid="music-carousel-title"]').text()).toBe('音乐 1')
      hidden.mockReturnValue(true)
      document.dispatchEvent(new Event('visibilitychange'))
      await wrapper.get('section').trigger('focusout', { relatedTarget: document.body })
      await vi.advanceTimersByTimeAsync(9000)
      expect(wrapper.get('[data-testid="music-carousel-title"]').text()).toBe('音乐 1')
      hidden.mockReturnValue(false)
      document.dispatchEvent(new Event('visibilitychange'))
      await vi.advanceTimersByTimeAsync(8000)
      expect(wrapper.get('[data-testid="music-carousel-title"]').text()).toBe('音乐 2')
    } finally { hidden.mockRestore() }
  })

  it('respects reduced motion while retaining manual navigation', async () => {
    vi.useFakeTimers()
    const media = vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn()
    } as unknown as MediaQueryList)
    try {
      const wrapper = mount(MusicFeatureCarousel, { props: { items }, global })
      await vi.advanceTimersByTimeAsync(16_000)
      expect(wrapper.get('[data-testid="music-carousel-title"]').text()).toBe('音乐 1')
      expect(wrapper.find('[data-testid="music-carousel-pause"]').exists()).toBe(false)
      await wrapper.get('[data-testid="music-carousel-next"]').trigger('click')
      expect(wrapper.get('[data-testid="music-carousel-title"]').text()).toBe('音乐 2')
    } finally { media.mockRestore() }
  })
})
