import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { useMediaQuery } from '../../app/composables/ui/useMediaQuery'
import { useReviewInspector } from '../../app/composables/admin/useReviewInspector'
import { useContentCardGap } from '../../app/features/content/presentation/cardLayout'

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

describe('useMediaQuery', () => {
  it('starts as false before mount (SSR-safe) and syncs on mount', () => {
    const media = createMockMediaQuery(true)
    const matchMedia = vi.fn<(query: string) => MockMediaQueryList>(() => media)
    vi.stubGlobal('matchMedia', matchMedia)

    let beforeMountValue: boolean | undefined
    let state!: ReturnType<typeof useMediaQuery>
    const Harness = defineComponent({
      setup() {
        state = useMediaQuery('(min-width: 1024px)')
        beforeMountValue = state.value
        return () => h('div', String(state.value))
      }
    })

    const wrapper = mount(Harness)
    expect(beforeMountValue).toBe(false)
    expect(matchMedia).toHaveBeenCalledWith('(min-width: 1024px)')
    expect(state.value).toBe(true)

    wrapper.unmount()
  })

  it('updates on change events, invokes onChange callback, and cleans up on unmount', () => {
    const media = createMockMediaQuery(false)
    vi.stubGlobal('matchMedia', vi.fn<(query: string) => MockMediaQueryList>(() => media))

    const onChange = vi.fn<(matches: boolean) => void>()
    let state!: ReturnType<typeof useMediaQuery>
    const Harness = defineComponent({
      setup() {
        state = useMediaQuery('(max-width: 780px)', onChange)
        return () => h('div', String(state.value))
      }
    })

    const wrapper = mount(Harness)
    expect(state.value).toBe(false)
    expect(onChange).not.toHaveBeenCalled()
    expect(media.addEventListener).toHaveBeenCalledWith('change', expect.any(Function))

    const registeredListener = media.getListener()
    expect(registeredListener).toBeTypeOf('function')

    media.trigger(true)
    expect(state.value).toBe(true)
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenLastCalledWith(true)

    media.trigger(false)
    expect(state.value).toBe(false)
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(onChange).toHaveBeenLastCalledWith(false)

    wrapper.unmount()
    expect(media.removeEventListener).toHaveBeenCalledWith('change', registeredListener)
    expect(media.getListener()).toBeNull()
  })

  it('returns false safely without throwing when window.matchMedia is missing', () => {
    vi.stubGlobal('matchMedia', undefined)

    let state!: ReturnType<typeof useMediaQuery>
    const Harness = defineComponent({
      setup() {
        state = useMediaQuery('(max-width: 639px)')
        return () => h('div', String(state.value))
      }
    })

    const wrapper = mount(Harness)
    expect(state.value).toBe(false)
    expect(() => wrapper.unmount()).not.toThrow()
  })

  it('returns false safely without throwing when window.matchMedia returns undefined', () => {
    vi.stubGlobal('matchMedia', vi.fn<(query: string) => undefined>(() => undefined))

    let state!: ReturnType<typeof useMediaQuery>
    const Harness = defineComponent({
      setup() {
        state = useMediaQuery('(max-width: 639px)')
        return () => h('div', String(state.value))
      }
    })

    const wrapper = mount(Harness)
    expect(state.value).toBe(false)
    expect(() => wrapper.unmount()).not.toThrow()
  })
})

describe('useReviewInspector media integration', () => {
  it('tracks compact layout and closes inspectorOpen on viewport or subject changes', async () => {
    const media = createMockMediaQuery(true)
    vi.stubGlobal('matchMedia', vi.fn<(query: string) => MockMediaQueryList>(() => media))

    const subjectId = ref('subject-1')
    let result!: ReturnType<typeof useReviewInspector>
    const Harness = defineComponent({
      setup() {
        result = useReviewInspector(() => subjectId.value)
        return () => h('div', String(result.compact.value))
      }
    })

    const wrapper = mount(Harness)
    expect(result.compact.value).toBe(true)
    expect(result.inspectorOpen.value).toBe(false)

    result.inspectorOpen.value = true
    media.trigger(false)
    expect(result.compact.value).toBe(false)
    expect(result.inspectorOpen.value).toBe(false)

    result.inspectorOpen.value = true
    subjectId.value = 'subject-2'
    await nextTick()
    expect(result.inspectorOpen.value).toBe(false)

    wrapper.unmount()
    expect(media.getListener()).toBeNull()
  })
})

describe('useContentCardGap media integration', () => {
  it('returns 16px by default and switches to 12px on compact viewports', () => {
    const media = createMockMediaQuery(true)
    vi.stubGlobal('matchMedia', vi.fn<(query: string) => MockMediaQueryList>(() => media))

    let beforeMountGap: number | undefined
    let gap!: ReturnType<typeof useContentCardGap>
    const Harness = defineComponent({
      setup() {
        gap = useContentCardGap()
        beforeMountGap = gap.value
        return () => h('div', String(gap.value))
      }
    })

    const wrapper = mount(Harness)
    expect(beforeMountGap).toBe(16)
    expect(gap.value).toBe(12)

    media.trigger(false)
    expect(gap.value).toBe(16)

    wrapper.unmount()
    expect(media.getListener()).toBeNull()
  })
})
