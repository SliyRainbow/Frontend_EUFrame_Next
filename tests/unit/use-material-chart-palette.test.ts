import { defineComponent, h, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useMaterialChartPalette } from '../../app/composables/ui/useMaterialChartPalette'

interface MockMediaQueryList {
  matches: boolean
  addEventListener: ReturnType<typeof vi.fn<(event: string, cb: () => void) => void>>
  removeEventListener: ReturnType<typeof vi.fn<(event: string, cb: () => void) => void>>
  trigger: (nextMatches: boolean) => void
  getListener: () => (() => void) | null
}

function createMockMediaQuery(initialMatches: boolean): MockMediaQueryList {
  let listener: (() => void) | null = null
  const media: MockMediaQueryList = {
    matches: initialMatches,
    addEventListener: vi.fn<(event: string, cb: () => void) => void>((event, cb) => {
      if (event === 'change') listener = cb
    }),
    removeEventListener: vi.fn<(event: string, cb: () => void) => void>((event, cb) => {
      if (event === 'change' && listener === cb) listener = null
    }),
    trigger(nextMatches: boolean) {
      media.matches = nextMatches
      listener?.()
    },
    getListener() {
      return listener
    }
  }
  return media
}

describe('useMaterialChartPalette', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('reads initial reducedMotion state, reacts to media query changes, and cleans up on unmount', async () => {
    const media = createMockMediaQuery(true)
    const matchMedia = vi.fn<(query: string) => MockMediaQueryList>(() => media)
    vi.stubGlobal('matchMedia', matchMedia)

    const rafCallbacks: FrameRequestCallback[] = []
    let nextRafId = 1
    vi.stubGlobal('requestAnimationFrame', vi.fn<(cb: FrameRequestCallback) => number>((cb) => {
      rafCallbacks.push(cb)
      return nextRafId++
    }))
    vi.stubGlobal('cancelAnimationFrame', vi.fn<(id: number) => void>())

    let palette!: ReturnType<typeof useMaterialChartPalette>
    const Harness = defineComponent({
      setup() {
        palette = useMaterialChartPalette()
        return () => h('div', String(palette.value?.reducedMotion ?? 'null'))
      }
    })

    const wrapper = mount(Harness)
    expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)')
    expect(palette.value?.reducedMotion).toBe(true)

    // Drain any frame scheduled by initial reducedMotion watcher flush
    await nextTick()
    while (rafCallbacks.length > 0) {
      rafCallbacks.shift()?.(0)
    }
    expect(palette.value?.reducedMotion).toBe(true)

    // Toggle reduced motion off
    media.trigger(false)
    await nextTick()
    expect(rafCallbacks.length).toBeGreaterThan(0)
    while (rafCallbacks.length > 0) {
      rafCallbacks.shift()?.(0)
    }
    expect(palette.value?.reducedMotion).toBe(false)

    // Toggle reduced motion back on
    media.trigger(true)
    await nextTick()
    expect(rafCallbacks.length).toBeGreaterThan(0)
    while (rafCallbacks.length > 0) {
      rafCallbacks.shift()?.(0)
    }
    expect(palette.value?.reducedMotion).toBe(true)

    const registeredListener = media.getListener()
    expect(registeredListener).toBeTypeOf('function')

    wrapper.unmount()
    expect(media.removeEventListener).toHaveBeenCalledWith('change', registeredListener)
    expect(media.getListener()).toBeNull()
  })

  it('defaults reducedMotion to false without throwing when window.matchMedia is unavailable', () => {
    vi.stubGlobal('matchMedia', undefined)

    let palette!: ReturnType<typeof useMaterialChartPalette>
    const Harness = defineComponent({
      setup() {
        palette = useMaterialChartPalette()
        return () => h('div', String(palette.value?.reducedMotion ?? 'null'))
      }
    })

    const wrapper = mount(Harness)
    expect(palette.value?.reducedMotion).toBe(false)
    expect(() => wrapper.unmount()).not.toThrow()
  })
})
