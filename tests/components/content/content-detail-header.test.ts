/**
 * 五类详情页共用的页头：标题、类型角标、日期、浏览与点赞一行排开，各类的补充信息接在后面；
 * 加载中是同样位置的骨架。测试标识按页面前缀生成，各页原有的 video-detail-title 等标识不变。
 */
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import ContentDetailHeader from '../../../app/components/content/detail/ContentDetailHeader.vue'

const global = { stubs: { UIcon: { props: ['name'], template: '<i :data-icon="name" />' } } }

describe('ContentDetailHeader', () => {
  it('keeps the full title in the heading and the metadata in its own row, then the summary', () => {
    const wrapper = mount(ContentDetailHeader, {
      props: { testIdPrefix: 'gallery-detail', type: 'GALLERY', title: '【设定集】马国记忆吉祥物', publishedAt: '2026/02/28', views: '152', likes: '3', summary: '欢迎二创' },
      global
    })

    const title = wrapper.get('[data-testid="gallery-detail-title"]')
    expect(title.element.tagName).toBe('H1')
    expect(title.text()).toBe('【设定集】马国记忆吉祥物')
    expect(title.classes()).toContain('truncate')
    const meta = wrapper.get('[data-testid="gallery-detail-metadata"]').element
    expect(meta.textContent).toContain('GALLERY')
    expect(meta.textContent).toContain('2026/02/28')
    expect(meta.querySelector('[data-icon="i-lucide-eye"]')?.parentElement?.textContent).toBe('152')
    expect(meta.querySelector('[data-icon="i-lucide-thumbs-up"]')?.parentElement?.textContent).toBe('3')
    expect(wrapper.get('[data-testid="gallery-detail-summary"]').text()).toBe('欢迎二创')
  })

  it('appends what only one kind of work has after the likes', () => {
    const wrapper = mount(ContentDetailHeader, {
      props: { testIdPrefix: 'literature-detail', type: 'LITERATURE', title: '长夜', views: '9' },
      slots: { meta: '<span data-testid="extra">27,577 字</span>' },
      global
    })

    const meta = wrapper.get('[data-testid="literature-detail-metadata"]').element
    expect(meta.lastElementChild?.getAttribute('data-testid')).toBe('extra')
  })

  it('leaves out what the work does not have', () => {
    const wrapper = mount(ContentDetailHeader, { props: { testIdPrefix: 'video-detail', type: 'VIDEO', title: '新作' }, global })

    expect(wrapper.find('time').exists()).toBe(false)
    expect(wrapper.find('[data-icon="i-lucide-eye"]').exists()).toBe(false)
    expect(wrapper.find('[data-icon="i-lucide-thumbs-up"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="video-detail-summary"]').exists()).toBe(false)
  })

  it('shows a skeleton in the same place while the work loads', () => {
    const wrapper = mount(ContentDetailHeader, { props: { testIdPrefix: 'music-detail', type: 'MUSIC', loading: true }, global })

    const skeleton = wrapper.get('[data-testid="music-detail-title-skeleton"]')
    expect(skeleton.attributes('aria-hidden')).toBe('true')
    expect(skeleton.findAll('.animate-pulse')).toHaveLength(4)
    expect(wrapper.find('h1').exists()).toBe(false)
  })

  describe('title disclosure', () => {
    let rowWidth = 300
    let textWidth = 700
    let resize: () => void
    const observed = new Set<Element>()

    beforeEach(() => {
      rowWidth = 300
      textWidth = 700
      observed.clear()
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => rowWidth)
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ width: textWidth } as DOMRect))
      vi.stubGlobal('ResizeObserver', class {
        constructor(callback: () => void) { resize = callback }
        observe(element: Element) { observed.add(element) }
        disconnect() { observed.clear() }
      })
    })
    afterEach(() => vi.restoreAllMocks())

    it('only offers expansion for overflow and resets when the title fits again', async () => {
      textWidth = 200
      const wrapper = mount(ContentDetailHeader, { props: { testIdPrefix: 'video-detail', type: 'VIDEO', title: 'Title' }, global })
      await nextTick()
      expect(wrapper.find('button').exists()).toBe(false)

      // A loaded font can change the text width without changing the container.
      textWidth = 700
      resize()
      await nextTick()
      const button = wrapper.get('[data-testid="video-detail-title-toggle"]')
      expect(button.attributes('aria-expanded')).toBe('false')
      expect(button.attributes('aria-controls')).toBe(wrapper.get('h1').attributes('id'))
      await button.trigger('click')
      expect(button.attributes('aria-expanded')).toBe('true')

      rowWidth = 400
      resize()
      await nextTick()
      expect(button.attributes('aria-expanded')).toBe('true')
      rowWidth = 800
      resize()
      await nextTick()
      expect(wrapper.find('button').exists()).toBe(false)
      rowWidth = 300
      resize()
      await nextTick()
      expect(wrapper.get('[data-testid="video-detail-title-toggle"]').attributes('aria-expanded')).toBe('false')
    })

    it('starts collapsed for a different title and reattaches after loading', async () => {
      const wrapper = mount(ContentDetailHeader, { props: { testIdPrefix: 'video-detail', type: 'VIDEO', title: 'First title' }, global })
      await nextTick()
      await wrapper.get('[data-testid="video-detail-title-toggle"]').trigger('click')
      await wrapper.setProps({ title: 'Second title' })
      expect(wrapper.get('[data-testid="video-detail-title-toggle"]').attributes('aria-expanded')).toBe('false')
      await wrapper.get('[data-testid="video-detail-title-toggle"]').trigger('click')
      await wrapper.setProps({ loading: true })
      expect(observed.size).toBe(0)
      expect(wrapper.find('button').exists()).toBe(false)
      await wrapper.setProps({ loading: false })
      expect(wrapper.get('[data-testid="video-detail-title-toggle"]').attributes('aria-expanded')).toBe('false')
      expect(observed.has(wrapper.get('[data-testid="video-detail-title-row"]').element)).toBe(true)
      wrapper.unmount()
      expect(observed.size).toBe(0)
    })
  })
})
