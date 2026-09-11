import { mount } from '@vue/test-utils'
import { computed, nextTick, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import MusicImmersiveOverlay from '../../../app/components/content/music/MusicImmersiveOverlay.vue'
import type { MusicPlayerQueueMeta, MusicPlayerRuntime } from '../../../app/runtime/music-player.client'
import type { AudioPlayerController } from '../../../app/composables/content/useAudioPlayer'
import type { MusicPlayableItem } from '../../../app/features/content/model/music-detail'

const mockState = vi.hoisted(() => ({ runtime: null as MusicPlayerRuntime | null }))

vi.mock('../../../app/composables/music/useMusicPlayer', () => ({
  useMusicPlayer: () => mockState.runtime
}))

function makeRuntime(): MusicPlayerRuntime {
  const meta = ref<MusicPlayerQueueMeta | null>({
    articleId: '9',
    title: '测试作品',
    artist: '测试艺术家',
    album: '测试专辑',
    coverUrl: '',
    lyricsByTrackId: {}
  })
  const player = {
    activeIndex: ref(0),
    activeId: ref('a'),
    activeTrack: ref<MusicPlayableItem | null>({ id: 'a', title: '当前曲目', sourceUrl: 'https://cdn.example.test/a.mp3', duration: '200', fileName: 'a.mp3', mimeType: 'audio/mpeg' }),
    playing: ref(false),
    currentTime: ref(0),
    duration: ref(180),
    volume: ref(1),
    muted: ref(false),
    repeat: ref<'off' | 'all' | 'one'>('off'),
    error: ref(''),
    loading: ref(false),
    toggle: vi.fn(),
    seek: vi.fn(),
    setVolume: vi.fn(),
    toggleMute: vi.fn(),
    cycleRepeat: vi.fn(),
    previous: vi.fn(),
    next: vi.fn()
  } as unknown as AudioPlayerController
  return {
    player,
    queue: ref([
      { id: 'a', title: '曲目 a', sourceUrl: 'https://cdn.example.test/a.mp3', duration: '200', fileName: 'a.mp3', mimeType: 'audio/mpeg' },
      { id: 'b', title: '曲目 b', sourceUrl: 'https://cdn.example.test/b.mp3', duration: '200', fileName: 'b.mp3', mimeType: 'audio/mpeg' }
    ]),
    meta,
    immersiveOpen: ref(false),
    activeLyrics: computed(() => null),
    ensureQueue: vi.fn(),
    play: vi.fn(),
    stop: vi.fn()
  } as MusicPlayerRuntime
}

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :name="name" />' },
    MusicLyricsPanel: true,
    MusicRecordDisc: true
  }
}

describe('MusicImmersiveOverlay', () => {
  beforeEach(() => {
    mockState.runtime = null
  })

  it('renders only while open with queue metadata', async () => {
    const runtime = makeRuntime()
    mockState.runtime = runtime
    const wrapper = mount(MusicImmersiveOverlay, { global })
    expect(wrapper.find('[data-testid="music-immersive-overlay"]').exists()).toBe(false)
    runtime.immersiveOpen.value = true
    await nextTick()
    expect(wrapper.find('[data-testid="music-immersive-overlay"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('当前曲目')
    expect(wrapper.text()).toContain('测试艺术家 · 测试专辑')
    expect(wrapper.text()).toContain('1 / 2')
  })

  it('closes on the close button and the Escape key', async () => {
    const runtime = makeRuntime()
    runtime.immersiveOpen.value = true
    mockState.runtime = runtime
    const wrapper = mount(MusicImmersiveOverlay, { global, attachTo: document.body })
    await wrapper.get('[data-testid="music-immersive-close"]').trigger('click')
    expect(runtime.immersiveOpen.value).toBe(false)

    runtime.immersiveOpen.value = true
    await nextTick()
    await wrapper.get('[data-testid="music-immersive-overlay"]').trigger('keydown', { key: 'Escape' })
    expect(runtime.immersiveOpen.value).toBe(false)
    wrapper.unmount()
  })

  it('wires transport controls to the global player', async () => {
    const runtime = makeRuntime()
    runtime.immersiveOpen.value = true
    mockState.runtime = runtime
    const wrapper = mount(MusicImmersiveOverlay, { global })
    await wrapper.get('[data-testid="immersive-play-toggle"]').trigger('click')
    expect(runtime.player.toggle).toHaveBeenCalled()
    const seek = wrapper.get('[data-testid="immersive-seek"]')
    await seek.setValue('42')
    expect(runtime.player.seek).toHaveBeenCalledWith(42)
  })
})
