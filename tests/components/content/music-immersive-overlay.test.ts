/**
 * 全屏播放：打开时才出现；有歌词才分栏显示歌词；Esc、收起按钮关闭；「查看作品」去作品页并收起；按钮接全站播放器。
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
    MusicLyricsPanel: { props: ['trackId'], template: '<div data-testid="lyrics-stub" :data-track="trackId" />' },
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
    expect(overlay.find('[data-testid="lyrics-stub"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('shows the lyrics of the playing track beside the cover when it has them', async () => {
    const runtime = fakeMusicRuntime(undefined, { lyricsByTrackId: { a: { format: 'lrc', content: '[00:01.00]晨光' } } })
    runtime.immersiveOpen.value = true
    mockState.runtime = runtime
    const wrapper = mount(MusicImmersiveOverlay, { global })
    expect(wrapper.get('[data-testid="lyrics-stub"]').attributes('data-track')).toBe('a')
  })

  it('closes from the button, the Escape key and the link to the release', async () => {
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
    const link = wrapper.get('[data-testid="music-immersive-detail"]')
    expect(link.attributes('href')).toBe('/music/9')
    await link.trigger('click')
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
  })
})
