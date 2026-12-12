import { mount } from '@vue/test-utils'
import { defineComponent } from 'vue'
import { useFallingIconBurst } from '../../app/composables/ui/useFallingIconBurst'

describe('useFallingIconBurst', () => {
  it('pulses bursting keys for the configured duration and cleans up timers', async () => {
    vi.useFakeTimers()
    const Host = defineComponent({
      setup() {
        return useFallingIconBurst({ burstDurationMs: 220 })
      },
      template: '<button type="button" :data-burst="String(burstingKeys.has(\'recommended\'))" @click="triggerBurst(\'recommended\')" />'
    })

    const wrapper = mount(Host)
    expect(wrapper.attributes('data-burst')).toBe('false')

    await wrapper.trigger('click')
    expect(wrapper.attributes('data-burst')).toBe('true')

    await vi.advanceTimersByTimeAsync(220)
    expect(wrapper.attributes('data-burst')).toBe('false')
    vi.useRealTimers()
  })

  it('spawns a centered falling particle and steps gravity + fade over animation frames', () => {
    const rafCallbacks: FrameRequestCallback[] = []
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb)
      return rafCallbacks.length
    })

    let burst!: ReturnType<typeof useFallingIconBurst>
    const Host = defineComponent({
      setup() {
        burst = useFallingIconBurst({ iconSizePx: 20 })
        return burst
      },
      template: '<span :ref="el => setTargetRef(\'recommended\', el)" />'
    })

    const wrapper = mount(Host, { attachTo: document.body })
    vi.spyOn(wrapper.element as HTMLElement, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      top: 50,
      width: 18,
      height: 18
    } as DOMRect)

    burst.spawnFallingIcon('recommended', 'i-mdi-creation')

    expect(burst.fallingIcons.value).toHaveLength(1)
    expect(burst.fallingIcons.value[0]).toMatchObject({
      key: 'recommended',
      icon: 'i-mdi-creation',
      x: 99,
      y: 49,
      opacity: 1
    })

    // Step initial frame + 50ms frames (delta is clamped to 0.05s per frame) past 0.95s lifetime
    rafCallbacks.shift()?.(1000)
    for (let step = 1; step <= 10; step++) {
      rafCallbacks.shift()?.(1000 + step * 50)
    }
    expect(burst.fallingIcons.value).toHaveLength(1)
    expect(burst.fallingIcons.value[0]!.opacity).toBeLessThan(1)

    for (let step = 11; step <= 20; step++) {
      rafCallbacks.shift()?.(1000 + step * 50)
    }
    expect(burst.fallingIcons.value).toHaveLength(0)
    wrapper.unmount()
  })
})
