/**
 * 全屏播放：打开时才出现；桌面端始终挂载右侧歌词舞台（纯音乐回退展示「纯音乐，请欣赏」），
 * 移动端仅在有歌词时开放「封面 / 歌词」切换；Esc、收起按钮与作者胶囊均可优雅关闭。
 */
import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import MusicImmersiveOverlay from '../../../app/components/content/music/MusicImmersiveOverlay.vue'
import { fakeMusicRuntime, type FakeMusicRuntime } from '../../fixtures/music-player'

const mockState = vi.hoisted(() => ({ runtime: null as FakeMusicRuntime | null }))
vi.mock('../../../app/composables/music/useMusicPlayer', () => ({ useMusicPlayer: () => mockState.runtime }))

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<i :data-icon="name" />' },
    NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
    MusicLyricsPanel: { props: ['trackId', 'source'], template: '<div data-testid="lyrics-stub" :data-track="trackId" :data-has-source="Boolean(source)" />' },
    Transition: false
  }
}

describe('MusicImmersiveOverlay', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    mockState.runtime = fakeMusicRuntime(undefined, { artist: '小马乐队', album: '测试作品' })
  })

  it('appears only while open and shows the track, its place in the album and only real credits', async () => {
    const runtime = mockState.runtime!
    const wrapper = mount(MusicImmersiveOverlay, { global, attachTo: document.body })
    expect(wrapper.find('[data-testid="music-immersive-overlay"]').exists()).toBe(false)

    runtime.immersiveOpen.value = true
    await wrapper.vm.$nextTick()
    const overlay = wrapper.get('[data-testid="music-immersive-overlay"]')
    expect(overlay.get('[data-testid="music-immersive-title"]').text()).toBe('当前曲目')
    expect(overlay.text()).toContain('第 1 / 2 首')
    // 专辑名与作品标题相同，不重复写
    expect(overlay.text()).toContain('小马乐队')
    expect(overlay.text()).not.toContain('小马乐队 · 测试作品')
    // 无歌词纯音乐场景：桌面端右侧歌词舞台照常挂载以渲染「纯音乐，请欣赏」，但移动端不展示空切换标签
    expect(overlay.get('[data-testid="lyrics-stub"]').attributes('data-has-source')).toBe('false')
    expect(overlay.find('[data-testid="music-immersive-pane-tabs"]').exists()).toBe(false)
    expect(overlay.find('[data-testid="music-immersive-cover-switch"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('shows the lyrics of the playing track and switches between mobile cover and lyrics views cleanly', async () => {
    const runtime = fakeMusicRuntime(undefined, { lyricsByTrackId: { a: { format: 'lrc', content: '[00:01.00]晨光' } } })
    runtime.immersiveOpen.value = true
    mockState.runtime = runtime
    const wrapper = mount(MusicImmersiveOverlay, { global })
    const overlay = wrapper.get('[data-testid="music-immersive-overlay"]')
    expect(overlay.get('[data-testid="lyrics-stub"]').attributes('data-track')).toBe('a')
    // 默认停在第一屏封面态（不带 is-lyrics-pane），分段滑块亦停在左侧封面位
    expect(overlay.find('.music-full__body').classes()).toContain('has-mobile-lyrics')
    expect(overlay.find('.music-full__body').classes()).not.toContain('is-lyrics-pane')
    expect(overlay.get('[data-testid="music-immersive-pane-tabs"]').classes()).not.toContain('is-lyrics')
    expect(overlay.find('.music-full__tab-indicator').exists()).toBe(true)

    await overlay.get('[data-testid="music-immersive-tab-lyrics"]').trigger('click')
    expect(overlay.find('.music-full__body').classes()).toContain('is-lyrics-pane')
    expect(overlay.get('[data-testid="music-immersive-pane-tabs"]').classes()).toContain('is-lyrics')

    await overlay.get('[data-testid="music-immersive-lyrics-header"]').trigger('click')
    expect(overlay.find('.music-full__body').classes()).not.toContain('is-lyrics-pane')
    expect(overlay.get('[data-testid="music-immersive-pane-tabs"]').classes()).not.toContain('is-lyrics')
    wrapper.unmount()
  })

  it('closes from the button, the Escape key and the publisher profile pill', async () => {
    const runtime = mockState.runtime!
    runtime.immersiveOpen.value = true
    const wrapper = mount(MusicImmersiveOverlay, { global, attachTo: document.body })

    await wrapper.get('[data-testid="music-immersive-close"]').trigger('click')
    expect(runtime.immersiveOpen.value).toBe(false)

    runtime.immersiveOpen.value = true
    await wrapper.vm.$nextTick()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(runtime.immersiveOpen.value).toBe(false)

    runtime.immersiveOpen.value = true
    await wrapper.vm.$nextTick()
    const author = wrapper.get('[data-testid="music-immersive-author"]')
    expect(author.attributes('href')).toBe('/user/42')
    expect(author.text()).toContain('叨叨jess')
    await author.trigger('click')
    expect(runtime.immersiveOpen.value).toBe(false)
    wrapper.unmount()
  })

  it('drives the global player from its controls', async () => {
    const runtime = mockState.runtime!
    runtime.immersiveOpen.value = true
    const wrapper = mount(MusicImmersiveOverlay, { global })

    await wrapper.get('[data-testid="music-play-toggle"]').trigger('click')
    await wrapper.get('[data-testid="music-next"]').trigger('click')
    expect(runtime.player.toggle).toHaveBeenCalled()
    expect(runtime.player.next).toHaveBeenCalled()
    wrapper.unmount()
  })

  it('toggles the album track queue in immersive mode and dismisses it on Escape before closing the overlay', async () => {
    const runtime = mockState.runtime!
    runtime.immersiveOpen.value = true
    const wrapper = mount(MusicImmersiveOverlay, {
      global: { stubs: { ...global.stubs, Transition: true } },
      attachTo: document.body
    })

    expect(wrapper.find('[data-testid="music-immersive-queue"]').exists()).toBe(false)
    const queueToggle = wrapper.get('[data-testid="music-immersive-queue-toggle"]')
    expect(queueToggle.element.tagName).toBe('BUTTON')
    expect(queueToggle.attributes('aria-expanded')).toBe('false')
    expect(queueToggle.attributes('aria-controls')).toBe('music-immersive-queue')

    await queueToggle.trigger('click')
    expect(queueToggle.attributes('aria-expanded')).toBe('true')
    // 展开歌单以独立侧边/底部浮层挂载，通过 .music-full__stage.is-queue-open 同步过渡右侧留白
    expect(wrapper.get('.music-full__stage').classes()).toContain('is-queue-open')
    const queue = wrapper.get('[data-testid="music-immersive-queue"]')
    const items = queue.findAll('[data-testid="music-track-queue"] li > button')
    expect(items).toHaveLength(2)
    await items[1]!.trigger('click')
    expect(runtime.player.selectTrack).toHaveBeenCalledWith('b')

    await wrapper.get('[data-testid="music-immersive-queue-close"]').trigger('click')
    expect(wrapper.find('[data-testid="music-immersive-queue"]').exists()).toBe(false)

    await queueToggle.trigger('click')
    expect(wrapper.find('[data-testid="music-immersive-queue"]').exists()).toBe(true)

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="music-immersive-queue"]').exists()).toBe(false)
    expect(runtime.immersiveOpen.value).toBe(true)

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await wrapper.vm.$nextTick()
    expect(runtime.immersiveOpen.value).toBe(false)
    wrapper.unmount()
  })

  it('focuses close button on open, traps Tab across md-icon-button controls, and restores opener focus on close', async () => {
    const runtime = mockState.runtime!
    const opener = document.createElement('button')
    opener.textContent = 'Expand player'
    document.body.appendChild(opener)
    opener.focus()

    const wrapper = mount(MusicImmersiveOverlay, { global, attachTo: document.body })
    try {
      runtime.immersiveOpen.value = true
      await wrapper.vm.$nextTick()
      await wrapper.vm.$nextTick()

      const overlay = wrapper.get('[data-testid="music-immersive-overlay"]').element as HTMLElement
      const closeBtn = wrapper.get('[data-testid="music-immersive-close"]').element as HTMLElement
      const volumeSlider = wrapper.get('[data-testid="music-volume"]').element as HTMLElement

      const rect = { x: 0, y: 0, width: 40, height: 40, top: 0, right: 40, bottom: 40, left: 0, toJSON: () => ({}) } as DOMRect
      const rectList = Object.assign([rect], { item: (i: number) => (i === 0 ? rect : null) }) as unknown as DOMRectList
      for (const el of overlay.querySelectorAll('*')) {
        Object.defineProperty(el, 'getClientRects', { configurable: true, value: () => rectList })
      }

      const closeFocus = vi.spyOn(closeBtn, 'focus').mockImplementation(() => {
        Object.defineProperty(document, 'activeElement', { configurable: true, value: closeBtn })
      })
      const volumeFocus = vi.spyOn(volumeSlider, 'focus').mockImplementation(() => {
        Object.defineProperty(document, 'activeElement', { configurable: true, value: volumeSlider })
      })

      // Shift+Tab from first control (close md-icon-button) wraps to last control (volume md-slider).
      Object.defineProperty(document, 'activeElement', { configurable: true, value: closeBtn })
      const shiftTab = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true })
      overlay.dispatchEvent(shiftTab)
      expect(shiftTab.defaultPrevented).toBe(true)
      expect(volumeFocus).toHaveBeenCalledTimes(1)

      // Tab from last control wraps back to first control (close md-icon-button).
      const tabFromLast = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
      overlay.dispatchEvent(tabFromLast)
      expect(tabFromLast.defaultPrevented).toBe(true)
      expect(closeFocus).toHaveBeenCalledTimes(1)

      // Restore native activeElement descriptor and close via Escape: focus returns to opener.
      delete (document as unknown as Record<string, unknown>).activeElement
      overlay.focus()
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      await wrapper.vm.$nextTick()
      await wrapper.vm.$nextTick()

      expect(runtime.immersiveOpen.value).toBe(false)
      expect(document.activeElement).toBe(opener)
    } finally {
      delete (document as unknown as Record<string, unknown>).activeElement
      wrapper.unmount()
      opener.remove()
    }
  })
})
