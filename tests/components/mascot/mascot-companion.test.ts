import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetNuxtAppMock, resetNuxtImportMocks, setMockRoute } from '#imports'
import MascotCompanion from '../../../app/components/mascot/MascotCompanion.vue'

const engineMocks = vi.hoisted(() => ({
  loadCubismCore: vi.fn<() => Promise<unknown>>(() => Promise.reject(new Error('webgl unavailable'))),
  loadCubismPlayback: vi.fn<() => Promise<unknown>>(() => Promise.reject(new Error('webgl unavailable'))),
  loadMascotAssets: vi.fn<() => Promise<unknown>>(() => Promise.reject(new Error('webgl unavailable'))),
  rendererSetSign: vi.fn<(value: unknown, focused?: boolean) => void>(),
  rendererSetSignAlpha: vi.fn<(alpha: number) => void>(),
  rendererSetPeekHover: vi.fn<(amount: number) => void>(),
  rendererResize: vi.fn<(w: number, h: number, dpr?: number) => void>(),
  rendererRender: vi.fn<(values: Record<string, number>) => void>(),
  rendererDispose: vi.fn<(loseContext?: boolean) => void>()
}))

vi.mock('../../../app/features/mascot/engine/cubismCore', () => ({
  CubismCoreModel: vi.fn(function MockCubismCoreModel() {
    return {
      parameters: [],
      dispose: vi.fn<() => void>()
    }
  }),
  loadCubismCore: engineMocks.loadCubismCore,
  loadCubismPlayback: engineMocks.loadCubismPlayback
}))

vi.mock('../../../app/features/mascot/engine/assets', () => ({
  loadMascotAssets: engineMocks.loadMascotAssets
}))

vi.mock('../../../app/features/mascot/engine/webglRenderer', () => ({
  MascotWebGLRenderer: vi.fn(function MockMascotWebGLRenderer() {
    return {
      setSign: engineMocks.rendererSetSign,
      setSignAlpha: engineMocks.rendererSetSignAlpha,
      setPeekHover: engineMocks.rendererSetPeekHover,
      resize: engineMocks.rendererResize,
      render: engineMocks.rendererRender,
      characterBounds: () => null,
      signBounds: () => null,
      dispose: engineMocks.rendererDispose
    }
  })
}))

vi.mock('../../../app/features/mascot/engine/behavior', () => ({
  MascotBehaviorController: vi.fn(function MockMascotBehaviorController() {
    return {
      values: {},
      isBusy: false,
      target: { x: 0, y: 0 },
      step: vi.fn<() => void>(),
      say: vi.fn<() => void>(),
      gesture: vi.fn<() => void>(),
      stop: vi.fn<() => void>()
    }
  })
}))

const MASCOT_PREFS_KEY = 'euframe-mascot-prefs-v3'

const global = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    MascotAssistantPopover: { template: '<div data-testid="mascot-assistant-popover-stub" />' }
  }
}

describe('MascotCompanion fallback accessibility', () => {
  const originalRequestIdleCallback = window.requestIdleCallback
  const originalMatchMedia = window.matchMedia

  beforeEach(() => {
    resetNuxtAppMock()
    resetNuxtImportMocks()
    setMockRoute({ path: '/' })
    localStorage.clear()
    localStorage.setItem(MASCOT_PREFS_KEY, JSON.stringify({ collapsed: false }))

    Object.defineProperty(window, 'requestIdleCallback', {
      configurable: true,
      writable: true,
      value: (cb: IdleRequestCallback) => {
        cb({ didTimeout: false, timeRemaining: () => 50 })
        return 1
      }
    })
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn(() => ({
        matches: false,
        media: '',
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn()
      }))
    })
  })

  afterEach(() => {
    localStorage.clear()
    Object.defineProperty(window, 'requestIdleCallback', {
      configurable: true,
      writable: true,
      value: originalRequestIdleCallback
    })
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: originalMatchMedia
    })
    vi.restoreAllMocks()
  })

  it('renders a native mascot-character-hit button in expanded fallback mode without a click handler on the fallback img', async () => {
    const wrapper = mount(MascotCompanion, { global })
    await flushPromises()
    await flushPromises()

    const fallbackImg = wrapper.get('img.mascot-dock__fallback')
    const hitBtn = wrapper.get('[data-testid="mascot-character-hit"]')

    expect(hitBtn.element.tagName).toBe('BUTTON')
    expect(hitBtn.attributes('type')).toBe('button')
    expect(hitBtn.attributes('aria-label')).toBeTruthy()
    expect(hitBtn.classes()).toContain('mascot-dock__hit--fallback')
    expect(wrapper.find('[data-testid="mascot-sign-hit"]').exists()).toBe(false)

    // Clicking the fallback <img> directly does not trigger handleCharacterTap
    expect(wrapper.find('[data-testid="mascot-speech-bubble"]').exists()).toBe(false)
    await fallbackImg.trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="mascot-speech-bubble"]').exists()).toBe(false)

    // Activating the native mascot-character-hit button triggers handleCharacterTap and shows the speech bubble
    await hitBtn.trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="mascot-speech-bubble"]').exists()).toBe(true)

    wrapper.unmount()
  })
})

function createScrollableAppContent(metrics: { scrollHeight: number, clientHeight: number, scrollTop: number }) {
  const main = document.createElement('main')
  main.dataset.testid = 'app-content'
  const state = { ...metrics }

  Object.defineProperty(main, 'scrollHeight', {
    configurable: true,
    get: () => state.scrollHeight
  })
  Object.defineProperty(main, 'clientHeight', {
    configurable: true,
    get: () => state.clientHeight
  })
  Object.defineProperty(main, 'scrollTop', {
    configurable: true,
    get: () => state.scrollTop,
    set: (value: number) => {
      state.scrollTop = value
    }
  })

  document.body.appendChild(main)
  return { main, state }
}

describe('MascotCompanion scroll sign coalescing and reduced motion', () => {
  const originalRequestIdleCallback = window.requestIdleCallback
  const originalMatchMedia = window.matchMedia
  let reducedMotionMatches = false
  let nextFrameId = 1
  let queuedFrames = new Map<number, FrameRequestCallback>()

  function flushSingleFrameBatch(now: number) {
    const batch = [...queuedFrames.entries()]
    queuedFrames.clear()
    for (const [, cb] of batch) {
      cb(now)
    }
  }

  beforeEach(() => {
    resetNuxtAppMock()
    resetNuxtImportMocks()
    setMockRoute({ path: '/' })
    document.body.innerHTML = ''
    localStorage.clear()
    localStorage.setItem(MASCOT_PREFS_KEY, JSON.stringify({ collapsed: false }))
    reducedMotionMatches = false
    nextFrameId = 1
    queuedFrames = new Map()

    engineMocks.rendererSetSign.mockClear()
    engineMocks.rendererRender.mockClear()
    engineMocks.rendererDispose.mockClear()
    engineMocks.loadCubismCore.mockResolvedValue({})
    engineMocks.loadCubismPlayback.mockResolvedValue(function MockPlayback() {
      return {}
    })
    engineMocks.loadMascotAssets.mockResolvedValue({
      moc: new ArrayBuffer(8),
      motion: {},
      physics: {},
      images: [],
      manifest: { bounds: [0, 0, 1, 1], surfaces: {} },
      release: vi.fn<() => void>()
    })

    Object.defineProperty(window, 'requestIdleCallback', {
      configurable: true,
      writable: true,
      value: (cb: IdleRequestCallback) => {
        cb({ didTimeout: false, timeRemaining: () => 50 })
        return 1
      }
    })
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn((query: string) => ({
        matches: query.includes('prefers-reduced-motion') ? reducedMotionMatches : false,
        media: query,
        onchange: null,
        addListener: vi.fn<() => void>(),
        removeListener: vi.fn<() => void>(),
        addEventListener: vi.fn<() => void>(),
        removeEventListener: vi.fn<() => void>(),
        dispatchEvent: vi.fn<() => boolean>(() => false)
      }))
    })
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextFrameId++
      queuedFrames.set(id, cb)
      return id
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      queuedFrames.delete(id)
    })
  })

  afterEach(() => {
    document.body.innerHTML = ''
    localStorage.clear()
    Object.defineProperty(window, 'requestIdleCallback', {
      configurable: true,
      writable: true,
      value: originalRequestIdleCallback
    })
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: originalMatchMedia
    })
    vi.restoreAllMocks()
  })

  it('skips renderer.setSign and synchronous render while scrollProgress stays below threshold and wakes RAF on quantized change', async () => {
    const { main, state } = createScrollableAppContent({
      scrollHeight: 2200,
      clientHeight: 200,
      scrollTop: 0
    })

    const wrapper = mount(MascotCompanion, { global })
    await flushPromises()
    await flushPromises()

    // Initial mount draws the first frame, sets the initial sign once, and starts the RAF loop
    expect(engineMocks.rendererSetSign).toHaveBeenCalledTimes(1)
    expect(engineMocks.rendererRender).toHaveBeenCalledTimes(1)
    expect(queuedFrames.size).toBe(1)
    engineMocks.rendererSetSign.mockClear()
    engineMocks.rendererRender.mockClear()

    // Scroll below 0.45 threshold: 0 -> 200 -> 400 -> 800 (0.40) triggers zero setSign calls
    let now = 16
    for (const scrollTop of [200, 400, 800]) {
      state.scrollTop = scrollTop
      main.dispatchEvent(new Event('scroll'))
      flushSingleFrameBatch(now)
      now += 16
      await flushPromises()
    }
    expect(engineMocks.rendererSetSign).not.toHaveBeenCalled()

    // Scroll past 0.45 threshold (1000 / 2000 = 0.50): raw scroll event does NOT call setSign or render synchronously
    engineMocks.rendererRender.mockClear()
    state.scrollTop = 1000
    main.dispatchEvent(new Event('scroll'))
    expect(engineMocks.rendererSetSign).not.toHaveBeenCalled()
    expect(engineMocks.rendererRender).not.toHaveBeenCalled()

    // Flushing the RAF batch runs the scroll callback (which updates signState) and renders on the loop tick without extra synchronous renders
    const renderCallsBeforeFlush = engineMocks.rendererRender.mock.calls.length
    flushSingleFrameBatch(now + 40)
    await flushPromises()
    expect(engineMocks.rendererSetSign).toHaveBeenCalledTimes(1)
    // At most one render occurred during the animation frame (zero extra synchronous drawSingleFrame from the watcher)
    expect(engineMocks.rendererRender.mock.calls.length - renderCallsBeforeFlush).toBeLessThanOrEqual(1)

    // Next RAF renders the updated sign
    flushSingleFrameBatch(now + 80)
    expect(engineMocks.rendererRender.mock.calls.length).toBeGreaterThanOrEqual(1)

    wrapper.unmount()
  })

  it('updates sign cleanly on a single woken RAF frame in reduced-motion mode without starting continuous animation', async () => {
    reducedMotionMatches = true
    const { main, state } = createScrollableAppContent({
      scrollHeight: 2200,
      clientHeight: 200,
      scrollTop: 0
    })

    const wrapper = mount(MascotCompanion, { global })
    await flushPromises()
    await flushPromises()

    // Reduced-motion mode draws initial frame and schedules no continuous animation
    expect(engineMocks.rendererSetSign).toHaveBeenCalledTimes(1)
    expect(engineMocks.rendererRender).toHaveBeenCalledTimes(1)
    expect(queuedFrames.size).toBe(0)
    engineMocks.rendererSetSign.mockClear()
    engineMocks.rendererRender.mockClear()

    // Scroll past 0.45 threshold
    state.scrollTop = 1200 // 0.60
    main.dispatchEvent(new Event('scroll'))
    flushSingleFrameBatch(16)
    await flushPromises()

    expect(engineMocks.rendererSetSign).toHaveBeenCalledTimes(1)
    expect(engineMocks.rendererRender).not.toHaveBeenCalled()
    expect(queuedFrames.size).toBe(1)

    // Woken RAF draws once and does NOT schedule another frame
    flushSingleFrameBatch(32)
    expect(engineMocks.rendererRender).toHaveBeenCalledTimes(1)
    expect(queuedFrames.size).toBe(0)

    wrapper.unmount()
  })

  it('coalesces window resize events onto a single RAF with a passive listener and cancels pending resize RAF on unmount', async () => {
    reducedMotionMatches = true
    const addListenerSpy = vi.spyOn(window, 'addEventListener')
    const cancelSpy = vi.mocked(window.cancelAnimationFrame)

    const wrapper = mount(MascotCompanion, { global })
    await flushPromises()
    await flushPromises()

    expect(addListenerSpy).toHaveBeenCalledWith('resize', expect.any(Function), { passive: true })

    const stageEl = wrapper.get<HTMLElement>('[data-testid="mascot-stage"]').element
    Object.defineProperty(stageEl, 'clientWidth', { configurable: true, value: 180 })
    Object.defineProperty(stageEl, 'clientHeight', { configurable: true, value: 240 })

    engineMocks.rendererResize.mockClear()
    engineMocks.rendererRender.mockClear()
    expect(queuedFrames.size).toBe(0)

    // Burst 5 resize events within one frame -> zero synchronous resize/render, 1 queued RAF
    for (let i = 0; i < 5; i += 1) {
      window.dispatchEvent(new Event('resize'))
    }
    expect(engineMocks.rendererResize).not.toHaveBeenCalled()
    expect(engineMocks.rendererRender).not.toHaveBeenCalled()
    expect(queuedFrames.size).toBe(1)

    // Flushing the single RAF performs exactly one resize and one render
    flushSingleFrameBatch(16)
    expect(engineMocks.rendererResize).toHaveBeenCalledTimes(1)
    expect(engineMocks.rendererRender).toHaveBeenCalledTimes(1)
    expect(queuedFrames.size).toBe(0)

    // Schedule another resize frame and unmount before it runs -> pending RAF is canceled
    engineMocks.rendererResize.mockClear()
    engineMocks.rendererRender.mockClear()
    window.dispatchEvent(new Event('resize'))
    expect(queuedFrames.size).toBe(1)
    const pendingResizeFrameId = [...queuedFrames.keys()][0]!

    wrapper.unmount()
    expect(cancelSpy).toHaveBeenCalledWith(pendingResizeFrameId)
    expect(queuedFrames.size).toBe(0)
    expect(engineMocks.rendererResize).not.toHaveBeenCalled()
    expect(engineMocks.rendererRender).not.toHaveBeenCalled()
  })

  it('mounts MascotAssistantPopover lazily on first open and keeps it latched on close for exit transitions', async () => {
    const wrapper = mount(MascotCompanion, { global })
    await flushPromises()
    await flushPromises()

    // Closed initially -> async popover is not mounted yet
    expect(wrapper.find('[data-testid="mascot-assistant-popover-stub"]').exists()).toBe(false)

    // Opening mounts the popover lazily
    const toggle = wrapper.get('[data-testid="mascot-ask-toggle"]')
    await toggle.trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="mascot-assistant-popover-stub"]').exists()).toBe(true)

    // Closing keeps the popover mounted (latched) so <Transition> exit animations can run
    await toggle.trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="mascot-assistant-popover-stub"]').exists()).toBe(true)

    wrapper.unmount()
  })
})
