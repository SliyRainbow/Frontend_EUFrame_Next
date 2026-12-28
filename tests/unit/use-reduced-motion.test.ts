import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import { prefersReducedMotion, useReducedMotion } from '../../app/composables/ui/useReducedMotion'

describe('prefersReducedMotion', () => {
  it('returns true when window.matchMedia matches reduced motion', () => {
    const matchMedia = vi.fn(() => ({ matches: true }))
    vi.stubGlobal('matchMedia', matchMedia)

    expect(prefersReducedMotion()).toBe(true)
    expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)')
  })

  it('returns false when window.matchMedia does not match reduced motion', () => {
    const matchMedia = vi.fn(() => ({ matches: false }))
    vi.stubGlobal('matchMedia', matchMedia)

    expect(prefersReducedMotion()).toBe(false)
    expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)')
  })

  it('returns false when window.matchMedia is unavailable', () => {
    vi.stubGlobal('matchMedia', undefined)

    expect(prefersReducedMotion()).toBe(false)
  })

  it('returns false safely during SSR when window is undefined', () => {
    vi.stubGlobal('window', undefined)

    expect(prefersReducedMotion()).toBe(false)
  })
})

describe('useReducedMotion', () => {
  it('tracks media query changes and removes its listener on unmount', () => {
    let listener: (() => void) | null = null
    const media = {
      matches: true,
      addEventListener: vi.fn((event: string, cb: () => void) => {
        if (event === 'change') listener = cb
      }),
      removeEventListener: vi.fn((event: string, cb: () => void) => {
        if (event === 'change' && listener === cb) listener = null
      })
    }
    vi.stubGlobal('matchMedia', vi.fn(() => media))

    let state!: ReturnType<typeof useReducedMotion>
    const Harness = defineComponent({
      setup() {
        state = useReducedMotion()
        return () => h('div', String(state.value))
      }
    })

    const wrapper = mount(Harness)
    expect(state.value).toBe(true)
    expect(media.addEventListener).toHaveBeenCalledWith('change', expect.any(Function))

    media.matches = false
    listener?.()
    expect(state.value).toBe(false)

    wrapper.unmount()
    expect(media.removeEventListener).toHaveBeenCalledWith('change', expect.any(Function))
  })
})
