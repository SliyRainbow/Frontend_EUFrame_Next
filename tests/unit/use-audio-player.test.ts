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
})
