import { mount } from '@vue/test-utils'
import VideoFeatureCarousel from '../../../app/components/content/cards/VideoFeatureCarousel.vue'
import type { VideoCardData } from '../../../app/types/content'

const items: VideoCardData[] = Array.from({ length: 6 }, (_, index) => ({
  id: index === 0 ? '9007199254740993' : String(index + 1), title: `视频 ${index + 1}`,
  coverUrl: `/cover-${index + 1}.jpg`, uploader: '作者', avatarHue: 0, plays: '123', danmaku: '0',
  duration: '01:23', relativeTime: '', followed: false, thumbHue: 0, tags: []
}))
const global = { stubs: { NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }, UIcon: true } }

describe('VideoFeatureCarousel', () => {
  beforeEach(() => vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false))
  afterEach(() => vi.restoreAllMocks())

  it('shows likes for the selected video and keeps a zero count visible', async () => {
    const wrapper = mount(VideoFeatureCarousel, { props: { items: [{ ...items[0]!, likes: '157' }, { ...items[1]!, likes: '0' }] }, global })
    expect(wrapper.get('[data-testid="video-hero-likes"]').text()).toBe('157')
    await wrapper.get('[data-testid="video-hero-next"]').trigger('click')
    expect(wrapper.get('[data-testid="video-hero-likes"]').text()).toBe('0')
    wrapper.unmount()
  })

  it('keeps the current work after reordering and keeps the focused link during navigation', async () => {
    const wrapper = mount(VideoFeatureCarousel, { props: { items }, global, attachTo: document.body })
    const link = wrapper.get('[data-testid="video-hero-link"]')
    const titleLink = wrapper.get('[data-testid="video-hero-title"]').element.closest('a')!
    expect(link.attributes('href')).toBe('/video/9007199254740993')
    expect(wrapper.findAll('[data-testid^="video-hero-thumbnail-"]')).toHaveLength(5)
    expect(wrapper.find('.ui-carousel-pagination__items').exists()).toBe(false)
    expect(wrapper.findAll('.carousel-progress--outline')).toHaveLength(1)
    titleLink.focus()
    await wrapper.get('[data-testid="video-hero-carousel"]').trigger('keydown', { key: 'ArrowRight' })
    expect(wrapper.get('[data-testid="video-hero-link"]').element).toBe(link.element)
    expect(document.activeElement).toBe(titleLink)
    expect(link.attributes('href')).toBe('/video/2')
    await wrapper.setProps({ items: [items[1]!, items[0]!] })
    expect(wrapper.get('[data-testid="video-hero-title"]').text()).toBe('视频 2')
    await wrapper.get('[data-testid="video-hero-previous"]').trigger('click')
    expect(link.attributes('href')).toBe('/video/9007199254740993')
    await wrapper.setProps({ items: [items[2]!] })
    expect(link.attributes('href')).toBe('/video/3')
    expect(wrapper.find('[data-testid="video-hero-next"]').exists()).toBe(false)
    await wrapper.setProps({ items: [] })
    expect(wrapper.find('section').exists()).toBe(false)
  })

  it('pauses rotation until both hover and keyboard focus have left, then releases its timer', async () => {
    vi.useFakeTimers()
    const wrapper = mount(VideoFeatureCarousel, { props: { items }, global })
    const hero = wrapper.get('section')
    await vi.advanceTimersByTimeAsync(5000)
    expect(wrapper.get('[data-testid="video-hero-title"]').text()).toBe('视频 2')
    await hero.trigger('pointerenter', { pointerType: 'mouse' })
    await hero.trigger('keydown', { key: 'Tab' })
    await hero.trigger('pointerleave')
    await vi.advanceTimersByTimeAsync(6000)
    expect(wrapper.get('[data-testid="video-hero-title"]').text()).toBe('视频 2')
    await hero.trigger('focusout', { relatedTarget: wrapper.get('[data-testid="video-hero-next"]').element })
    await vi.advanceTimersByTimeAsync(6000)
    expect(wrapper.get('[data-testid="video-hero-title"]').text()).toBe('视频 2')
    await hero.trigger('focusout', { relatedTarget: document.body })
    await vi.advanceTimersByTimeAsync(5000)
    expect(wrapper.get('[data-testid="video-hero-title"]').text()).toBe('视频 3')
    wrapper.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('responds to reduced motion and page visibility changes without disabling manual navigation', async () => {
    vi.useFakeTimers()
    const media = new EventTarget() as EventTarget & { matches: boolean }
    media.matches = false
    const query = vi.spyOn(window, 'matchMedia').mockReturnValue(media as unknown as MediaQueryList)
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
    try {
      const wrapper = mount(VideoFeatureCarousel, { props: { items }, global })
      media.matches = true
      media.dispatchEvent(new Event('change'))
      await vi.advanceTimersByTimeAsync(6000)
      expect(wrapper.get('[data-testid="video-hero-title"]').text()).toBe('视频 1')
      await wrapper.get('[data-testid="video-hero-next"]').trigger('click')
      expect(wrapper.get('[data-testid="video-hero-title"]').text()).toBe('视频 2')
      hidden.mockReturnValue(true)
      document.dispatchEvent(new Event('visibilitychange'))
      media.matches = false
      media.dispatchEvent(new Event('change'))
      await vi.advanceTimersByTimeAsync(6000)
      expect(wrapper.get('[data-testid="video-hero-title"]').text()).toBe('视频 2')
      hidden.mockReturnValue(false)
      document.dispatchEvent(new Event('visibilitychange'))
      await vi.advanceTimersByTimeAsync(5000)
      expect(wrapper.get('[data-testid="video-hero-title"]').text()).toBe('视频 3')
      wrapper.unmount()
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      query.mockRestore()
      hidden.mockRestore()
    }
  })

  it('handles a late error from the outgoing cover without failing the newly selected image', async () => {
    const wrapper = mount(VideoFeatureCarousel, { props: { items }, global })
    const outgoing = wrapper.get('[data-testid="video-hero-cover"]')
    await wrapper.get('[data-testid="video-hero-next"]').trigger('click')
    await outgoing.trigger('error')
    expect(wrapper.get('[data-testid="video-hero-cover"]').attributes('src')).toBe('/cover-2.jpg')
    await wrapper.get('[data-testid="video-hero-previous"]').trigger('click')
    expect(wrapper.get('[data-testid="video-hero-empty-cover"]').isVisible()).toBe(true)
    expect(wrapper.find('[data-testid="video-hero-cover"]').exists()).toBe(false)
    await wrapper.setProps({ items: [{ ...items[0]!, coverUrl: '/replaced-cover.jpg', duration: '' }] })
    expect(wrapper.get('[data-testid="video-hero-cover"]').attributes('src')).toBe('/replaced-cover.jpg')
    expect(wrapper.find('[data-testid="video-hero-duration"]').exists()).toBe(false)
  })

  it('does not start rotating while showing a skeleton', async () => {
    vi.useFakeTimers()
    const wrapper = mount(VideoFeatureCarousel, { props: { items, loading: true }, global })
    expect(wrapper.get('[data-testid="video-hero-skeleton-carousel"]').attributes('aria-busy')).toBe('true')
    await vi.advanceTimersByTimeAsync(6000)
    await wrapper.setProps({ loading: false })
    expect(wrapper.get('[data-testid="video-hero-link"]').attributes('href')).toBe('/video/9007199254740993')
    await vi.advanceTimersByTimeAsync(5000)
    expect(wrapper.get('[data-testid="video-hero-link"]').attributes('href')).toBe('/video/2')
  })
})
