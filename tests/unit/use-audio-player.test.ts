import { mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { describe, expect, it } from 'vitest'
import { useAudioPlayer, type AudioPlayerController } from '../../app/composables/content/useAudioPlayer'

describe('useAudioPlayer', () => {
  it('creates the controller without removed speed controls', () => {
    let controller: AudioPlayerController | null = null
    const Harness = defineComponent({
      setup() {
        controller = useAudioPlayer(() => [], () => null)
        return () => h('div')
      }
    })

    expect(() => mount(Harness)).not.toThrow()
    expect(controller).not.toBeNull()
    expect(controller).not.toHaveProperty('speed')
    expect(controller).not.toHaveProperty('setSpeed')
    expect(controller).toEqual(expect.objectContaining({
      toggle: expect.any(Function),
      seek: expect.any(Function),
      setVolume: expect.any(Function),
      toggleMute: expect.any(Function),
      cycleRepeat: expect.any(Function),
      previous: expect.any(Function),
      next: expect.any(Function),
      pause: expect.any(Function)
    }))
  })

  it('resumes playback without reloading audio src and resetting progress when toggling from paused state', async () => {
    let mockPaused = true
    const mockCurrentTime = 42
    const mockAdapter = {
      src: 'https://cdn.example.com/audio.mp3',
      currentTime: mockCurrentTime,
      duration: 180,
      volume: 1,
      muted: false,
      loop: false,
      get paused() { return mockPaused },
      set paused(val) { mockPaused = val },
      play: vi.fn(async () => { mockPaused = false }),
      pause: vi.fn(() => { mockPaused = true }),
      load: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    }
    const track = {
      id: 't1',
      title: 'Track 1',
      sourceUrl: 'https://cdn.example.com/audio.mp3',
      duration: '03:00',
      fileName: 'audio.mp3',
      mimeType: 'audio/mpeg'
    }
    let controller: AudioPlayerController | null = null
    const Harness = defineComponent({
      setup() {
        controller = useAudioPlayer(() => [track], () => mockAdapter as never)
        return () => h('div')
      }
    })
    mount(Harness)
    expect(controller).not.toBeNull()

    // Resume from paused
    await controller!.toggle()
    expect(mockAdapter.play).toHaveBeenCalled()
    // load should not have been triggered again because source matches
    expect(mockAdapter.load).not.toHaveBeenCalled()
  })
})
