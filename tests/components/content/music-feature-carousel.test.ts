import { mount } from '@vue/test-utils'
import MusicFeatureCarousel from '../../../app/components/content/music/MusicFeatureCarousel.vue'
import type { MusicTrackData } from '../../../app/types/music'
import ContentCardTags from '../../../app/components/content/common/ContentCardTags.vue'

const items: MusicTrackData[] = Array.from({ length: 6 }, (_, index) => ({
  id: String(index + 1), rank: index + 1, title: `音乐 ${index + 1}`, author: '发布者', artist: '艺人',
  album: '', summary: '', duration: '', coverHue: 0, coverUrl: '/cover.png', tags: [], date: '', views: '1', likes: '0'
}))
const global = { stubs: { NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' }, UIcon: true } }

describe('MusicFeatureCarousel', () => {
  beforeEach(() => vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false))
  afterEach(() => vi.restoreAllMocks())

  it('keeps music tag interaction separate from rotation and collapses tags for a new work', async () => {
    vi.useFakeTimers()
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
    const wrapper = mount(MusicFeatureCarousel, { props: { items: [
      { ...items[0]!, tags: ['C++ & MLP', '同人', '专辑', '配乐', '社区', '友情'] },
      { ...items[1]!, tags: ['歌曲'] }
    ] }, global, attachTo: document.body })
    try {
      expect(wrapper.find('a a').exists()).toBe(false)
      await wrapper.get('[data-testid="content-card-tags-more"]').trigger('click')
      const tagLink = wrapper.get('[data-testid="content-card-tags"] a')
      ;(tagLink.element as HTMLAnchorElement).focus()
      await tagLink.trigger('keydown', { key: 'ArrowRight' })
      expect(wrapper.get('[data-testid="music-carousel-title"]').text()).toBe('音乐 1')
      ;(tagLink.element as HTMLAnchorElement).blur()
      await wrapper.get('section').trigger('mouseleave')
      await vi.advanceTimersByTimeAsync(16000)
      expect(wrapper.get('[data-testid="music-carousel-title"]').text()).toBe('音乐 1')
      await wrapper.get('[data-testid="music-carousel-next"]').trigger('click')
      expect(wrapper.getComponent(ContentCardTags).props('tags')).toEqual(['歌曲'])
      expect(wrapper.get('[data-testid="content-card-tags"]').attributes('data-expanded')).toBe('false')
    } finally { wrapper.unmount() }
  })

  it('keeps publisher names, avatars and engagement metrics synchronized with the selected music and handles failed avatars', async () => {
    const wrapper = mount(MusicFeatureCarousel, {
      props: {
        items: [
          { ...items[0]!, avatarUrl: '/publisher.jpg', duration: '03:45', views: '1.2万', likes: '328' },
          { ...items[1]!, author: '另一位发布者', avatarUrl: '/other-publisher.jpg', views: '86', likes: '9' },
          items[2]!
        ]
      },
      global
    })
    try {
      const publisher = () => wrapper.get('[data-testid="music-carousel-publisher"]')
      expect(publisher().text()).toBe('发布者')
      expect(publisher().get('img').attributes('src')).toBe('/publisher.jpg')
      expect(wrapper.get('[data-testid="music-carousel-duration"]').text()).toBe('03:45')
      expect(wrapper.get('[data-testid="music-carousel-views"]').text()).toBe('1.2万')
      expect(wrapper.get('[data-testid="music-carousel-likes"]').text()).toBe('328')
      await wrapper.get('[data-testid="music-carousel-next"]').trigger('click')
      expect(publisher().text()).toBe('另一位发布者')
      expect(publisher().get('img').attributes('src')).toBe('/other-publisher.jpg')
      expect(wrapper.find('[data-testid="music-carousel-duration"]').exists()).toBe(false)
      expect(wrapper.get('[data-testid="music-carousel-views"]').text()).toBe('86')
      expect(wrapper.get('[data-testid="music-carousel-likes"]').text()).toBe('9')
      await publisher().get('img').trigger('error')
      expect(publisher().find('[data-testid="content-publisher-avatar-fallback"]').exists()).toBe(true)
      await wrapper.get('[data-testid="music-carousel-next"]').trigger('click')
      expect(publisher().text()).toBe('发布者')
      expect(publisher().find('[data-testid="content-publisher-avatar-fallback"]').exists()).toBe(true)
      expect(wrapper.get('[data-testid="music-carousel-views"]').text()).toBe('1')
      expect(wrapper.get('[data-testid="music-carousel-likes"]').text()).toBe('0')
    } finally { wrapper.unmount() }
  })

  it('keeps focus on the active work when keyboard navigation replaces its link', async () => {
    const wrapper = mount(MusicFeatureCarousel, { props: { items }, global, attachTo: document.body })
    try {
      const link = wrapper.get('[data-testid="music-carousel-cover-link"]')
      ;(link.element as HTMLAnchorElement).focus()
      await link.trigger('keydown', { key: 'ArrowLeft' })
      const activeLink = wrapper.get('[data-testid="music-carousel-cover-link"]')
      expect(activeLink.attributes('href')).toBe('/music/5')
      expect(document.activeElement).toBe(activeLink.element)
    } finally {
      wrapper.unmount()
    }
  })

  it('cycles up to five works and keeps the current work when feed order changes', async () => {
    const wrapper = mount(MusicFeatureCarousel, { props: { items }, global })
    expect(wrapper.findAll('[data-testid="music-carousel-slide"]')).toHaveLength(5)
    const positions = () => wrapper.findAll('[data-testid="music-carousel-slide"]').map(slide => slide.attributes('data-position'))
    expect(positions()).toEqual(['active', 'next', 'next-outer', 'previous-outer', 'previous'])
    await wrapper.get('[data-testid="music-carousel-next"]').trigger('click')
    expect(positions()).toEqual(['previous', 'active', 'next', 'next-outer', 'previous-outer'])
    expect(wrapper.get('[data-testid="music-carousel-title"]').text()).toBe('音乐 2')
    expect(wrapper.get('[data-testid="music-carousel-cover-link"]').attributes('href')).toBe('/music/2')
    expect(wrapper.get('[data-testid="music-carousel-listen"]').attributes('href')).toBe('/music/2')
    expect(wrapper.get('[data-testid="music-carousel-listen"]').text()).toBe('聆听音乐')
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

  it('keeps recommendation text hidden through the latest resize and clears the state when the feed changes', async () => {
    vi.useFakeTimers()
    const wrapper = mount(MusicFeatureCarousel, { props: { items }, global })
    try {
      const root = wrapper.get('section')
      expect(root.attributes('data-turning')).toBeUndefined()
      await wrapper.get('[data-testid="music-carousel-next"]').trigger('click')
      expect(root.attributes('data-turning')).toBe('true')
      await vi.advanceTimersByTimeAsync(300)
      await wrapper.get('[data-testid="music-carousel-next"]').trigger('click')
      await vi.advanceTimersByTimeAsync(200)
      expect(root.attributes('data-turning')).toBe('true')
      await vi.advanceTimersByTimeAsync(300)
      expect(root.attributes('data-turning')).toBeUndefined()
      await wrapper.get('[data-testid="music-carousel-next"]').trigger('click')
      await wrapper.setProps({ items: [items[0]!] })
      expect(root.attributes('data-turning')).toBeUndefined()
      expect(wrapper.get('[data-testid="music-carousel-title"]').text()).toBe('音乐 1')
    } finally {
      wrapper.unmount()
      expect(vi.getTimerCount()).toBe(0)
      vi.useRealTimers()
    }
  })

  it('rotates automatically, pauses on hover, resumes and disposes its timer', async () => {
    vi.useFakeTimers()
    const wrapper = mount(MusicFeatureCarousel, { props: { items }, global })
    await vi.advanceTimersByTimeAsync(8000)
    expect(wrapper.get('[data-testid="music-carousel-title"]').text()).toBe('音乐 2')
    await wrapper.get('section').trigger('pointerenter', { pointerType: 'mouse' })
    await vi.advanceTimersByTimeAsync(9000)
    expect(wrapper.get('[data-testid="music-carousel-title"]').text()).toBe('音乐 2')
    await wrapper.get('section').trigger('pointerleave')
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
      await wrapper.get('section').trigger('keydown', { key: 'Tab' })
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
      expect(wrapper.get('section').attributes('data-turning')).toBeUndefined()
      wrapper.unmount()
      expect(vi.getTimerCount()).toBe(0)
    } finally { media.mockRestore(); vi.useRealTimers() }
  })
})
