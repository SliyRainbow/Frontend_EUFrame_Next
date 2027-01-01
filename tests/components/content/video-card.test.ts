import { mount } from '@vue/test-utils'
import VideoCard from '../../../app/components/content/cards/VideoCard.vue'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to" :data-href="to"><slot /></a>' }
  }
}

const sample = {
  id: 'video-1',
  title: '视频标题示例 一段较长的标题用于检测两行截断处理',
  uploader: 'UP_主01',
  avatarHue: 200,
  plays: '12.3万',
  danmaku: '469',
  duration: '08:42',
  relativeTime: '23 小时前',
  followed: true,
  thumbHue: 200,
  tags: [],
  coverUrl: null
}

describe('VideoCard', () => {
  it('renders 16:9 thumbnail with duration badge and stats in the content area', () => {
    const wrapper = mount(VideoCard, { props: { data: sample }, global })
    const thumb = wrapper.get('[data-testid="video-card-thumb"]')
    expect(thumb.classes()).toContain('aspect-video')
    // pt-2 才是用户实际看到的值：以前类上写 pt-3，却被 main.css 里按 testid 的全局规则
    // 覆盖成 .5rem——测试钉住的是一个从没生效过的类。现在内边距只写在组件里
    expect(wrapper.get('[data-testid="video-card-content"]').classes()).toEqual(expect.arrayContaining(['px-4', 'pb-4', 'pt-2']))
    expect(wrapper.get('[data-testid="video-card-duration"]').text()).toBe('08:42')
    expect(thumb.find('[data-testid="video-card-stats"]').exists()).toBe(false)
    const stats = wrapper.get('[data-testid="video-card-stats"]')
    expect(stats.classes()).toContain('ml-auto')
    expect(stats.text()).toContain('12.3万')
    expect(stats.text()).toContain('469')
  })

  it('draws no duration badge when the duration is unknown', () => {
    // 空串会画出一颗没字的黑色小药丸，假的 00:00 更糟——都不如不画
    const wrapper = mount(VideoCard, { props: { data: { ...sample, duration: '' } }, global })

    expect(wrapper.find('[data-testid="video-card-duration"]').exists()).toBe(false)
  })

  it('renders a single-line title with its full text available', () => {
    const wrapper = mount(VideoCard, { props: { data: sample }, global })
    const title = wrapper.get('[data-testid="video-card-title"]')
    expect(title.text()).toContain('视频标题示例')
    expect(title.classes()).toContain('truncate')
    expect(title.attributes('title')).toBe(sample.title)
    expect(title.classes()).toContain('font-semibold')
  })

  it('uses one title line for short titles as well', () => {
    const wrapper = mount(VideoCard, { props: { data: { ...sample, title: '短标题' } }, global })
    const title = wrapper.get('[data-testid="video-card-title"]')

    expect(title.classes()).toContain('leading-5')
    expect(title.classes()).not.toContain('h-10')
  })

  it('renders uploader with ellipsis truncation and omits publish date in meta row', () => {
    const wrapper = mount(VideoCard, { props: { data: sample }, global })
    const meta = wrapper.get('[data-testid="video-card-meta"]')
    expect(meta.text()).toContain('UP_主01')
    expect(meta.text()).not.toContain('23 小时前')
    expect(meta.get('.content-card-meta__name').classes()).toEqual(expect.arrayContaining(['min-w-0', 'truncate']))
  })

  it('shows followed badge when data.followed is true', () => {
    const wrapper = mount(VideoCard, { props: { data: sample }, global })
    expect(wrapper.find('[data-testid="video-card-followed"]').exists()).toBe(true)
  })

  it('hides followed badge when data.followed is false', () => {
    const wrapper = mount(VideoCard, { props: { data: { ...sample, followed: false } }, global })
    expect(wrapper.find('[data-testid="video-card-followed"]').exists()).toBe(false)
  })

  it('renders real cover image when coverUrl is available', () => {
    const wrapper = mount(VideoCard, { props: { data: { ...sample, coverUrl: '/covers/video-1.jpg' } }, global })
    const cover = wrapper.get('[data-testid="video-card-cover"]')

    expect(cover.attributes('src')).toBe('/covers/video-1.jpg')
    expect(cover.classes()).toEqual(expect.arrayContaining(['h-full', 'w-full', 'object-cover']))
  })

  it('renders a quiet placeholder instead of a saturated gradient when coverUrl is missing', () => {
    const wrapper = mount(VideoCard, { props: { data: sample }, global })
    const style = wrapper.get('[data-testid="video-card-thumb"]').attributes('style') ?? ''

    expect(wrapper.find('[data-testid="video-card-cover"]').exists()).toBe(false)
    // 与其它分区共用同一个空封面，而不是各画各的
    const emptyCover = wrapper.get('[data-testid="content-cover-placeholder"]')
    expect(emptyCover.classes()).not.toContain('bg-slate-100')
    expect(emptyCover.find('[name="i-lucide-film"]').exists()).toBe(true)
    expect(style).not.toContain('hsl(')
  })

  it('provides a primary link to the video detail route', () => {
    const wrapper = mount(VideoCard, { props: { data: sample }, global })
    const card = wrapper.get('[data-testid="video-card-link"]')

    expect(card.element.tagName.toLowerCase()).toBe('a')
    expect(card.attributes('href')).toBe('/video/video-1')
  })

  it('encodes ids that contain unsafe characters when building the detail href', () => {
    const wrapper = mount(VideoCard, { props: { data: { ...sample, id: 'video 1/2' } }, global })
    expect(wrapper.get('[data-testid="video-card-link"]').attributes('href')).toBe('/video/video%201%2F2')
  })

  it('renders a real avatar image when avatarUrl is provided', () => {
    const wrapper = mount(VideoCard, {
      props: { data: { ...sample, avatarUrl: 'https://cdn.local/u7.png' } },
      global
    })
    const avatar = wrapper.get('[data-testid="video-card-avatar"]')

    expect(avatar.attributes('src')).toBe('https://cdn.local/u7.png')
    expect(avatar.classes()).toEqual(expect.arrayContaining(['rounded-full', 'object-cover']))
    expect(wrapper.find('[data-testid="video-card-avatar-fallback"]').exists()).toBe(false)
  })

  it('renders the i-lucide-user fallback icon when avatarUrl is missing', () => {
    const wrapper = mount(VideoCard, { props: { data: sample }, global })

    expect(wrapper.find('[data-testid="video-card-avatar"]').exists()).toBe(false)
    const fallback = wrapper.get('[data-testid="video-card-avatar-fallback"]')
    expect(fallback.html()).toContain('i-lucide-user')
  })

  it('hides the rank badge by default and shows a padded MD-tonal badge inside the thumb when rank is set', () => {
    const plain = mount(VideoCard, { props: { data: sample }, global })
    expect(plain.find('[data-testid="video-card-rank"]').exists()).toBe(false)

    const ranked = mount(VideoCard, { props: { data: sample, rank: 3 }, global })
    const badge = ranked.get('[data-testid="video-card-rank"]')
    expect(badge.text()).toBe('03')
    // 与 MusicMiniCard 同一套 MD tonal 徽章规范：封面容器内左上、毛玻璃面、tabular 数字
    expect(badge.classes()).toEqual(expect.arrayContaining(['absolute', 'left-2', 'top-2', 'backdrop-blur']))
    expect(ranked.get('[data-testid="video-card-thumb"]').find('[data-testid="video-card-rank"]').exists()).toBe(true)
  })

  it('falls back on broken cover and avatar images and recovers when URLs change', async () => {
    const widthSpy = vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(800)
    try {
      const initial = { ...sample, coverUrl: '/covers/broken.jpg', avatarUrl: '/avatars/broken.png' }
      const wrapper = mount(VideoCard, { props: { data: initial }, global })

      await wrapper.get('[data-testid="video-card-cover"]').trigger('error')
      await wrapper.get('[data-testid="video-card-avatar"]').trigger('error')
      expect(wrapper.find('[data-testid="video-card-cover"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="content-cover-placeholder"]').exists()).toBe(true)
      expect(wrapper.find('[data-testid="video-card-avatar"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="video-card-avatar-fallback"]').exists()).toBe(true)

      await wrapper.setProps({ data: { ...initial, coverUrl: '/covers/fixed.jpg', avatarUrl: '/avatars/fixed.png' } })
      expect(wrapper.get('[data-testid="video-card-cover"]').attributes('src')).toBe('/covers/fixed.jpg')
      expect(wrapper.get('[data-testid="video-card-avatar"]').attributes('src')).toBe('/avatars/fixed.png')
    } finally {
      widthSpy.mockRestore()
    }
  })
})
