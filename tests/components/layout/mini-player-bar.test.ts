/**
 * 全站迷你播放条：没放过歌不出现；默认收成贴边的封面（在放时带标记），点开有曲名与播放、下一首、收起、关闭；
 * 点曲名打开全屏播放；进度条跟着播放走。
 */
import { mount } from '@vue/test-utils'
import { resetNuxtImportMocks } from '#imports'
import MiniPlayerBar from '../../../app/components/layout/MiniPlayerBar.vue'
import { fakeMusicRuntime, musicTrack, type FakeMusicRuntime } from '../../fixtures/music-player'

const mockState = vi.hoisted(() => ({ runtime: null as FakeMusicRuntime | null }))
vi.mock('../../../app/composables/music/useMusicPlayer', () => ({ useMusicPlayer: () => mockState.runtime }))

const global = { stubs: { UIcon: { props: ['name'], template: '<i :data-icon="name" />' }, Transition: false } }

describe('MiniPlayerBar', () => {
  beforeEach(() => {
    resetNuxtImportMocks()
    mockState.runtime = fakeMusicRuntime(undefined, { artist: '小马乐队' })
  })

  it('stays away until something has been played', () => {
    mockState.runtime!.meta.value = null
    expect(mount(MiniPlayerBar, { global }).find('[data-testid="mini-player-bar"]').exists()).toBe(false)
  })

  it('starts tucked against the edge with the cover, marked while playing', async () => {
    const runtime = mockState.runtime!
    const wrapper = mount(MiniPlayerBar, { global })

    expect(wrapper.find('[data-testid="mini-player-open"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="mini-player-toggle"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="mini-player-playing"]').exists()).toBe(false)
    runtime.player.playing.value = true
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="mini-player-playing"]').exists()).toBe(true)
  })

  it('opens into the track, the controls and the progress, and tucks away again', async () => {
    const runtime = mockState.runtime!
    runtime.player.currentTime.value = 30
    runtime.player.duration.value = 120
    const wrapper = mount(MiniPlayerBar, { global })
    await wrapper.get('[data-testid="mini-player-open"]').trigger('click')

    expect(wrapper.get('[data-testid="mini-player-expand"]').text()).toContain('当前曲目')
    expect(wrapper.get('[data-testid="mini-player-expand"]').text()).toContain('小马乐队')
    // 没注册的 md-linear-progress 上 value 是普通属性
    expect(wrapper.get('[data-testid="mini-player-progress"]').attributes('value')).toBe('0.25')
    await wrapper.get('[data-testid="mini-player-toggle"]').trigger('click')
    await wrapper.get('[data-testid="mini-player-next"]').trigger('click')
    expect(runtime.player.toggle).toHaveBeenCalled()
    expect(runtime.player.next).toHaveBeenCalled()

    await wrapper.get('[data-testid="mini-player-collapse"]').trigger('click')
    expect(wrapper.find('[data-testid="mini-player-open"]').exists()).toBe(true)
  })

  it('opens the full-screen player from the track and stops everything from close', async () => {
    const runtime = mockState.runtime!
    const wrapper = mount(MiniPlayerBar, { global })
    await wrapper.get('[data-testid="mini-player-open"]').trigger('click')

    await wrapper.get('[data-testid="mini-player-expand"]').trigger('click')
    expect(runtime.immersiveOpen.value).toBe(true)
    await wrapper.get('[data-testid="mini-player-close"]').trigger('click')
    expect(runtime.stop).toHaveBeenCalled()
  })

  it('has no next button for a single track', async () => {
    mockState.runtime = fakeMusicRuntime([musicTrack('a', '独曲')])
    const wrapper = mount(MiniPlayerBar, { global })
    await wrapper.get('[data-testid="mini-player-open"]').trigger('click')
    expect(wrapper.find('[data-testid="mini-player-next"]').exists()).toBe(false)
  })
})
