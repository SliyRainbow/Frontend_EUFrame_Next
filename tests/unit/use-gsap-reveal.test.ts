import { defineComponent, effectScope, h, nextTick, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { useGsapReveal, type GsapRevealContainer } from '../../app/composables/ui/useGsapReveal'

const gsapMock = {
  fromTo: vi.fn(),
  set: vi.fn(),
  killTweensOf: vi.fn()
}

let loadedGsap: typeof gsapMock | null = null
const loadGsapMock = vi.fn(async () => {
  loadedGsap = gsapMock
  return gsapMock
})

vi.mock('../../app/utils/gsap', () => ({
  getLoadedGsap: () => loadedGsap,
  loadGsap: () => loadGsapMock()
}))

function createContainer(childClasses: string[] = ['item', 'item']) {
  const container = document.createElement('div')
  const children = childClasses.map((cls) => {
    const child = document.createElement('div')
    if (cls) child.className = cls
    container.appendChild(child)
    return child
  })
  return { container, children }
}

describe('useGsapReveal', () => {
  beforeEach(() => {
    loadedGsap = null
    gsapMock.fromTo.mockReset()
    gsapMock.set.mockReset()
    gsapMock.killTweensOf.mockReset()
    loadGsapMock.mockReset()
    loadGsapMock.mockImplementation(async () => {
      loadedGsap = gsapMock
      return gsapMock
    })
    vi.stubGlobal('matchMedia', vi.fn(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    })))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('animates matched targets with default vertical options and clears inline props on completion', async () => {
    let rafCallback: FrameRequestCallback | null = null
    vi.stubGlobal('requestAnimationFrame', vi.fn((cb: FrameRequestCallback) => {
      rafCallback = cb
      return 1
    }))

    const { container, children } = createContainer(['card-list-item', 'card-list-item'])
    const nested = document.createElement('div')
    nested.className = 'card-list-item'
    children[0]!.appendChild(nested)

    const containerRef = ref<GsapRevealContainer>({ $el: container })
    const scope = effectScope()
    const state = scope.run(() => useGsapReveal(containerRef, {
      selector: ':scope > .card-list-item'
    }))!

    await state.reveal()

    expect(loadGsapMock).toHaveBeenCalledTimes(1)
    expect(state.entering.value).toBe(true)
    expect(gsapMock.fromTo).toHaveBeenCalledTimes(1)
    expect(gsapMock.fromTo).toHaveBeenCalledWith(
      children,
      { autoAlpha: 0, y: 14 },
      expect.objectContaining({
        autoAlpha: 1,
        y: 0,
        duration: 0.42,
        stagger: 0.035,
        ease: 'power3.out',
        onComplete: expect.any(Function)
      })
    )

    // Subsequent calls are no-ops after the initial one-shot reveal.
    await state.reveal()
    expect(gsapMock.fromTo).toHaveBeenCalledTimes(1)

    const toVars = gsapMock.fromTo.mock.calls[0]![2] as { onComplete: () => void }
    toVars.onComplete()
    expect(state.entering.value).toBe(false)
    expect(gsapMock.set).not.toHaveBeenCalled()

    rafCallback?.(performance.now())
    expect(gsapMock.set).toHaveBeenCalledWith(children, { clearProps: 'opacity,transform,visibility' })

    scope.stop()
  })

  it('supports horizontal offset, delay, and direct children when selector is omitted', async () => {
    const { container, children } = createContainer(['', ''])
    const containerRef = ref<GsapRevealContainer>(container)
    const scope = effectScope()
    const state = scope.run(() => useGsapReveal(containerRef, {
      x: 24,
      delay: 0.4
    }))!

    await state.reveal()

    expect(gsapMock.fromTo).toHaveBeenCalledWith(
      children,
      { autoAlpha: 0, x: 24 },
      expect.objectContaining({
        autoAlpha: 1,
        x: 0,
        delay: 0.4,
        duration: 0.42,
        stagger: 0.035,
        ease: 'power3.out'
      })
    )
    const fromVars = gsapMock.fromTo.mock.calls[0]![1] as Record<string, unknown>
    expect(fromVars).not.toHaveProperty('y')

    scope.stop()
  })

  it('bypasses GSAP loading and tweens when prefers-reduced-motion is enabled', async () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    })))

    const { container } = createContainer(['item', 'item'])
    const containerRef = ref<GsapRevealContainer>(container)
    const scope = effectScope()
    const state = scope.run(() => useGsapReveal(containerRef))!

    await state.reveal()

    expect(loadGsapMock).not.toHaveBeenCalled()
    expect(gsapMock.fromTo).not.toHaveBeenCalled()
    expect(state.entering.value).toBe(false)

    scope.stop()
  })

  it('kills active tweens and clears props automatically on component unmount', async () => {
    const { container, children } = createContainer(['item', 'item'])
    const containerRef = ref<GsapRevealContainer>(container)

    let revealFn!: () => Promise<void>
    const Harness = defineComponent({
      setup() {
        const { entering, reveal } = useGsapReveal(containerRef)
        revealFn = reveal
        return () => h('div', { 'data-entering': String(entering.value) })
      }
    })

    const wrapper = mount(Harness)
    await revealFn()
    expect(gsapMock.fromTo).toHaveBeenCalledTimes(1)

    wrapper.unmount()

    expect(gsapMock.killTweensOf).toHaveBeenCalledWith(children)
    expect(gsapMock.set).toHaveBeenCalledWith(children, { clearProps: 'opacity,transform,visibility' })
  })

  it('cancels active reveal when reactive reducedMotion switches to true', async () => {
    const { container, children } = createContainer(['item'])
    const containerRef = ref<GsapRevealContainer>(container)
    const reducedMotion = ref(false)
    const scope = effectScope()
    const state = scope.run(() => useGsapReveal(containerRef, { reducedMotion }))!

    await state.reveal()
    expect(state.entering.value).toBe(true)

    reducedMotion.value = true
    await nextTick()

    expect(state.entering.value).toBe(false)
    expect(gsapMock.killTweensOf).toHaveBeenCalledWith(children)
    expect(gsapMock.set).toHaveBeenCalledWith(children, { clearProps: 'opacity,transform,visibility' })

    scope.stop()
  })

  it('aborts cleanly if scope is disposed while GSAP is still loading', async () => {
    let resolveLoad!: (mod: typeof gsapMock) => void
    loadGsapMock.mockImplementation(() => new Promise<typeof gsapMock>((resolve) => {
      resolveLoad = resolve
    }))

    const { container } = createContainer(['item'])
    const containerRef = ref<GsapRevealContainer>(container)
    const scope = effectScope()
    const state = scope.run(() => useGsapReveal(containerRef))!

    const pending = state.reveal()
    await flushPromises()
    expect(loadGsapMock).toHaveBeenCalledTimes(1)

    scope.stop()
    loadedGsap = gsapMock
    resolveLoad(gsapMock)
    await pending

    expect(gsapMock.fromTo).not.toHaveBeenCalled()
    expect(state.entering.value).toBe(false)
  })

  it('resets entering state when loadGsap fails and respects enabled=false', async () => {
    loadGsapMock.mockRejectedValueOnce(new Error('chunk failed'))
    const { container } = createContainer(['item'])
    const containerRef = ref<GsapRevealContainer>(container)

    const disabledScope = effectScope()
    const disabledState = disabledScope.run(() => useGsapReveal(containerRef, { enabled: false }))!
    await disabledState.reveal()
    expect(loadGsapMock).not.toHaveBeenCalled()
    expect(disabledState.entering.value).toBe(false)
    disabledScope.stop()

    const failingScope = effectScope()
    const failingState = failingScope.run(() => useGsapReveal(containerRef))!
    await failingState.reveal()
    expect(loadGsapMock).toHaveBeenCalledTimes(1)
    expect(gsapMock.fromTo).not.toHaveBeenCalled()
    expect(failingState.entering.value).toBe(false)
    failingScope.stop()
  })
})
