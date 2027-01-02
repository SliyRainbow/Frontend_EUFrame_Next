/**
 * 五类详情页共用的页头只展示标题、类型、发布日期、浏览与点赞。
 * 加载占位及长标题展开行为保持一致，测试标识按页面前缀生成。
 */
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import ContentDetailHeader from '../../../app/components/content/detail/ContentDetailHeader.vue'

const global = { stubs: { UIcon: { props: ['name'], template: '<i :data-icon="name" />' } } }

describe('ContentDetailHeader', () => {
  it('keeps the full title in the heading and the metadata in its own row', () => {
    const wrapper = mount(ContentDetailHeader, {
      props: { testIdPrefix: 'gallery-detail', type: 'GALLERY', title: '【设定集】马国记忆吉祥物', publishedAt: '2026/02/28', views: '152', likes: '3' },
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
    expect(wrapper.find('[data-testid="gallery-detail-summary"]').exists()).toBe(false)
  })

  it.each(['VIDEO', 'MUSIC', 'GALLERY', 'LITERATURE', 'GAME'] as const)('limits %s header metadata to the four base fields', (type) => {
    const wrapper = mount(ContentDetailHeader, {
      props: { testIdPrefix: 'content-detail', type, title: '星光旅行', publishedAt: '2026/11/18', views: '9', likes: '0' },
      global
    })

    const meta = wrapper.get('[data-testid="content-detail-metadata"]').element
    expect(Array.from(meta.children, child => child.textContent)).toEqual([type, '2026/11/18', '9', '0'])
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
    let rectSpy: ReturnType<typeof vi.spyOn>
    let rafSpy: ReturnType<typeof vi.spyOn>
    let cafSpy: ReturnType<typeof vi.spyOn>
    let nextFrameId = 1
    const pendingFrames = new Map<number, FrameRequestCallback>()
    const observed = new Set<Element>()

    async function flushAnimationFrame() {
      await nextTick()
      const callbacks = [...pendingFrames.values()]
      pendingFrames.clear()
      for (const callback of callbacks) callback(16)
      await nextTick()
    }

    beforeEach(() => {
      rowWidth = 300
      textWidth = 700
      nextFrameId = 1
      pendingFrames.clear()
      observed.clear()
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => rowWidth)
      rectSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ width: textWidth } as DOMRect))
      rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback: FrameRequestCallback) => {
        const id = nextFrameId++
        pendingFrames.set(id, callback)
        return id
      })
      cafSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id: number) => {
        pendingFrames.delete(id)
      })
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
      await flushAnimationFrame()
      expect(wrapper.find('button').exists()).toBe(false)

      // A loaded font can change the text width without changing the container.
      textWidth = 700
      resize()
      await flushAnimationFrame()
      const button = wrapper.get('[data-testid="video-detail-title-toggle"]')
      expect(button.attributes('aria-expanded')).toBe('false')
      expect(button.attributes('aria-controls')).toBe(wrapper.get('h1').attributes('id'))
      await button.trigger('click')
      expect(button.attributes('aria-expanded')).toBe('true')

      rowWidth = 400
      resize()
      await flushAnimationFrame()
      expect(button.attributes('aria-expanded')).toBe('true')
      rowWidth = 800
      resize()
      await flushAnimationFrame()
      expect(wrapper.find('button').exists()).toBe(false)
      rowWidth = 300
      resize()
      await flushAnimationFrame()
      expect(wrapper.get('[data-testid="video-detail-title-toggle"]').attributes('aria-expanded')).toBe('false')
    })

    it('starts collapsed for a different title and reattaches after loading', async () => {
      const wrapper = mount(ContentDetailHeader, { props: { testIdPrefix: 'video-detail', type: 'VIDEO', title: 'First title' }, global })
      await flushAnimationFrame()
      await wrapper.get('[data-testid="video-detail-title-toggle"]').trigger('click')
      await wrapper.setProps({ title: 'Second title' })
      await flushAnimationFrame()
      expect(wrapper.get('[data-testid="video-detail-title-toggle"]').attributes('aria-expanded')).toBe('false')
      await wrapper.get('[data-testid="video-detail-title-toggle"]').trigger('click')
      await wrapper.setProps({ loading: true })
      await flushAnimationFrame()
      expect(observed.size).toBe(0)
      expect(wrapper.find('button').exists()).toBe(false)
      await wrapper.setProps({ loading: false })
      await flushAnimationFrame()
      expect(wrapper.get('[data-testid="video-detail-title-toggle"]').attributes('aria-expanded')).toBe('false')
      expect(observed.has(wrapper.get('[data-testid="video-detail-title-row"]').element)).toBe(true)
      wrapper.unmount()
      expect(observed.size).toBe(0)
    })

    it('coalesces burst ResizeObserver callbacks and loading transitions into one layout read per frame', async () => {
      const wrapper = mount(ContentDetailHeader, { props: { testIdPrefix: 'video-detail', type: 'VIDEO', title: 'Long title', loading: true }, global })
      await flushAnimationFrame()
      rectSpy.mockClear()
      rafSpy.mockClear()

      // Transitioning out of loading triggers both post-flush watchers; burst ResizeObserver events in the same frame also coalesce.
      await wrapper.setProps({ loading: false })
      resize()
      resize()
      resize()
      expect(rafSpy).toHaveBeenCalledTimes(1)
      expect(rectSpy).not.toHaveBeenCalled()

      await flushAnimationFrame()
      expect(rectSpy).toHaveBeenCalledTimes(1)
      const toggle = wrapper.get('[data-testid="video-detail-title-toggle"]')
      expect(toggle.attributes('aria-expanded')).toBe('false')
      await toggle.trigger('click')
      expect(toggle.attributes('aria-expanded')).toBe('true')

      // Another burst of ResizeObserver events in the next frame performs only one measurement.
      rectSpy.mockClear()
      rafSpy.mockClear()
      rowWidth = 400
      resize()
      rowWidth = 350
      resize()
      rowWidth = 320
      resize()
      expect(rafSpy).toHaveBeenCalledTimes(1)
      expect(rectSpy).not.toHaveBeenCalled()

      await flushAnimationFrame()
      expect(rectSpy).toHaveBeenCalledTimes(1)
      expect(wrapper.get('[data-testid="video-detail-title-toggle"]').attributes('aria-expanded')).toBe('true')
    })

    it('cancels any pending animation frame on unmount without reading layout', () => {
      const wrapper = mount(ContentDetailHeader, { props: { testIdPrefix: 'video-detail', type: 'VIDEO', title: 'Long title' }, global })
      expect(pendingFrames.size).toBe(1)
      const pendingId = [...pendingFrames.keys()][0]

      wrapper.unmount()
      expect(cafSpy).toHaveBeenCalledWith(pendingId)
      expect(pendingFrames.size).toBe(0)
      expect(rectSpy).not.toHaveBeenCalled()
    })

    it('registers a passive window resize listener when ResizeObserver is unavailable', async () => {
      vi.stubGlobal('ResizeObserver', undefined)
      const addSpy = vi.spyOn(window, 'addEventListener')
      const removeSpy = vi.spyOn(window, 'removeEventListener')

      const wrapper = mount(ContentDetailHeader, { props: { testIdPrefix: 'video-detail', type: 'VIDEO', title: 'Long title' }, global })
      const resizeCall = addSpy.mock.calls.find(([event]) => String(event) === 'resize')
      expect(resizeCall).toBeDefined()
      expect(resizeCall?.[2]).toEqual({ passive: true })

      await flushAnimationFrame()
      rectSpy.mockClear()
      rafSpy.mockClear()

      window.dispatchEvent(new Event('resize'))
      window.dispatchEvent(new Event('resize'))
      expect(rafSpy).toHaveBeenCalledTimes(1)
      expect(rectSpy).not.toHaveBeenCalled()

      await flushAnimationFrame()
      expect(rectSpy).toHaveBeenCalledTimes(1)

      wrapper.unmount()
      expect(removeSpy).toHaveBeenCalledWith('resize', resizeCall?.[1])
    })

    it('falls back synchronously when requestAnimationFrame is unavailable', async () => {
      vi.stubGlobal('requestAnimationFrame', undefined)
      const wrapper = mount(ContentDetailHeader, { props: { testIdPrefix: 'video-detail', type: 'VIDEO', title: 'Long title' }, global })
      expect(rectSpy).toHaveBeenCalledTimes(1)
      await nextTick()
      expect(wrapper.get('[data-testid="video-detail-title-toggle"]').attributes('aria-expanded')).toBe('false')
    })
  })
})
