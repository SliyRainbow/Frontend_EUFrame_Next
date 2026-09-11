import { mount } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import MiniPlayerBar from '../../../app/components/layout/MiniPlayerBar.vue'
import type { MusicPlayerQueueMeta, MusicPlayerRuntime } from '../../../app/runtime/music-player.client'
import type { AudioPlayerController } from '../../../app/composables/content/useAudioPlayer'
import type { MusicPlayableItem } from '../../../app/features/content/model/music-detail'

const mockState = vi.hoisted(() => ({ runtime: null as MusicPlayerRuntime | null }))

vi.mock('../../../app/composables/music/useMusicPlayer', () => ({
  useMusicPlayer: () => mockState.runtime
}))

function makePlayer(overrides: Partial<AudioPlayerController> = {}): AudioPlayerController {
  return {
    activeIndex: ref(0),
    activeId: ref('a'),
    activeTrack: ref<MusicPlayableItem | null>({ id: 'a', title: '当前曲目', sourceUrl: 'https://cdn.example.test/a.mp3', duration: '200', fileName: 'a.mp3', mimeType: 'audio/mpeg' }),
    playing: ref(false),
    currentTime: ref(30),
    duration: ref(100),
    volume: ref(1),
    muted: ref(false),
    repeat: ref<'off' | 'all' | 'one'>('off'),
    error: ref(''),
    loading: ref(false),
    toggle: vi.fn(),
    playIndex: vi.fn(),
    selectTrack: vi.fn(),
    seek: vi.fn(),
    setVolume: vi.fn(),
    toggleMute: vi.fn(),
    cycleRepeat: vi.fn(),
    previous: vi.fn(),
    next: vi.fn(),
    pause: vi.fn(),
    ...overrides
  } as AudioPlayerController
}

function makeRuntime(overrides: Partial<MusicPlayerRuntime> = {}): MusicPlayerRuntime {
  const meta = ref<MusicPlayerQueueMeta | null>({
    articleId: '9',
    title: '测试作品',
    artist: '测试艺术家',
    album: '测试专辑',
    coverUrl: '',
    lyricsByTrackId: {}
  })
  const queue = ref<MusicPlayableItem[]>([
    { id: 'a', title: '曲目 a', sourceUrl: 'https://cdn.example.test/a.mp3', duration: '200', fileName: 'a.mp3', mimeType: 'audio/mpeg' },
    { id: 'b', title: '曲目 b', sourceUrl: 'https://cdn.example.test/b.mp3', duration: '200', fileName: 'b.mp3', mimeType: 'audio/mpeg' }
  ])
  const runtime = {
    player: makePlayer(),
    queue,
    meta,
    immersiveOpen: ref(false),
    activeLyrics: ref(null),
    ensureQueue: vi.fn(),
    play: vi.fn(),
    stop: vi.fn(),
    ...overrides
  } as MusicPlayerRuntime
  return runtime
}

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    NuxtLink: {
      props: ['to'],
      template: '<a :href="typeof to === \'string\' ? to : \'#\'"><slot /></a>'
    }
  }
}

describe('MiniPlayerBar', () => {
  beforeEach(() => {
    mockState.runtime = null
  })

  it('stays hidden while no queue metadata exists', () => {
    const runtime = makeRuntime()
    runtime.meta.value = null
    mockState.runtime = runtime
    const wrapper = mount(MiniPlayerBar, { global })
    expect(wrapper.find('[data-testid="mini-player-bar"]').exists()).toBe(false)
  })

  it('renders track info, detail link and controls once a queue is loaded', () => {
    const runtime = makeRuntime()
    mockState.runtime = runtime
    const wrapper = mount(MiniPlayerBar, { global })
    const bar = wrapper.get('[data-testid="mini-player-bar"]')
    expect(bar.text()).toContain('当前曲目')
    expect(bar.text()).toContain('测试艺术家')
    expect(wrapper.findAll('a[href="/music/9"]')).toHaveLength(1)
    expect(wrapper.findAll('[data-testid="mini-player-previous"]')).toHaveLength(1)
    expect(wrapper.findAll('[data-testid="mini-player-next"]')).toHaveLength(1)
  })

  it('maps progress percentage and transport actions to the global player', async () => {
    const runtime = makeRuntime()
    mockState.runtime = runtime
    const wrapper = mount(MiniPlayerBar, { global })
    expect(wrapper.get('[data-testid="mini-player-progress"]').attributes('style')).toContain('30%')
    await wrapper.get('[data-testid="mini-player-toggle"]').trigger('click')
    expect(runtime.player.toggle).toHaveBeenCalled()
    await wrapper.get('[data-testid="mini-player-next"]').trigger('click')
    expect(runtime.player.next).toHaveBeenCalled()
  })

  it('opens the immersive overlay and stops playback from the action buttons', async () => {
    const runtime = makeRuntime()
    mockState.runtime = runtime
    const wrapper = mount(MiniPlayerBar, { global })
    await wrapper.get('[data-testid="mini-player-expand"]').trigger('click')
    expect(runtime.immersiveOpen.value).toBe(true)
    await wrapper.get('[data-testid="mini-player-close"]').trigger('click')
    expect(runtime.stop).toHaveBeenCalled()
  })

  it('reflects the paused state through the toggle aria label', async () => {
    const runtime = makeRuntime()
    runtime.player.playing.value = true
    mockState.runtime = runtime
    const wrapper = mount(MiniPlayerBar, { global })
    expect(wrapper.get('[data-testid="mini-player-toggle"]').attributes('aria-label')).toBe('暂停')
    runtime.player.playing.value = false
    await nextTick()
    expect(wrapper.get('[data-testid="mini-player-toggle"]').attributes('aria-label')).toBe('播放')
  })
})
