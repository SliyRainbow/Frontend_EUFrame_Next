import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetNuxtAppMock, resetNuxtImportMocks, setMockRoute } from '#imports'
import MascotCompanion from '../../../app/components/mascot/MascotCompanion.vue'
import MascotMaintenanceStage from '../../../app/components/mascot/MascotMaintenanceStage.vue'
import type { MascotPointerTarget } from '../../../app/composables/mascot/useMascotPointerTracking'

const engineState = vi.hoisted(() => ({
  renderCalls: 0,
  resizeCalls: 0,
  targetAssignments: [] as MascotPointerTarget[],
  lastTarget: { x: 0, y: 0 } as MascotPointerTarget
}))

vi.mock('../../../app/features/mascot/engine/cubismCore', () => {
  class MockCubismCoreModel {
    parameters = [{ id: 'ParamAngleX', min: -30, max: 30, default: 0 }]
    dispose = vi.fn<() => void>()
  }
  class MockCubismPlayback {
    model = {
      apply: vi.fn<() => void>(),
      values: vi.fn<() => Record<string, number>>(() => ({ ParamAngleX: 0 }))
    }

    physics = null
    step = vi.fn<() => Record<string, number>>(() => ({ ParamAngleX: 0 }))
  }
  return {
    CubismCoreModel: MockCubismCoreModel,
    loadCubismCore: vi.fn<() => Promise<Record<string, unknown>>>(async () => ({})),
    loadCubismPlayback: vi.fn<() => Promise<typeof MockCubismPlayback>>(async () => MockCubismPlayback)
  }
})

vi.mock('../../../app/features/mascot/engine/assets', () => ({
  loadMascotAssets: vi.fn<() => Promise<Record<string, unknown>>>(async () => ({
    moc: new ArrayBuffer(8),
    images: [],
    motion: {},
    physics: null,
    manifest: { bounds: {}, surfaces: {} },
    release: vi.fn<() => void>()
  }))
}))

vi.mock('../../../app/features/mascot/engine/webglRenderer', () => {
  class MockMascotWebGLRenderer {
    resize = vi.fn<() => void>(() => {
      engineState.resizeCalls++
    })

    setSignAlpha = vi.fn<() => void>()
    setPeekHover = vi.fn<() => void>()
    setSign = vi.fn<() => void>()
    render = vi.fn<() => void>(() => {
      engineState.renderCalls++
    })

    characterBounds = vi.fn(() => ({
      x: 20,
      y: 20,
      width: 120,
      height: 160,
      hull: [[20, 20], [140, 20], [140, 180], [20, 180]] as Array<[number, number]>
    }))

    signBounds = vi.fn(() => ({
      x: 40,
      y: 120,
      width: 80,
      height: 50,
      quad: [[40, 120], [120, 120], [120, 170], [40, 170]] as Array<[number, number]>
    }))

    dispose = vi.fn<() => void>()
  }
  return {
    MascotWebGLRenderer: MockMascotWebGLRenderer
  }
})

vi.mock('../../../app/features/mascot/engine/behavior', () => {
  class MockMascotBehaviorController {
    values: Record<string, number> = { ParamAngleX: 0 }
    private _target: MascotPointerTarget = { x: 0, y: 0 }
    isBusy = false

    get target(): MascotPointerTarget {
      return this._target
    }

    set target(value: MascotPointerTarget) {
      this._target = value
      engineState.lastTarget = value
      engineState.targetAssignments.push(value)
    }

    say = vi.fn<() => boolean>(() => true)
    gesture = vi.fn<() => void>()
    stop = vi.fn<() => void>()
    step = vi.fn<() => Record<string, number>>(() => this.values)
  }
  return {
    MascotBehaviorController: MockMascotBehaviorController
  }
})

const MASCOT_PREFS_KEY = 'euframe-mascot-prefs-v3'

const companionGlobal = {
  stubs: {
    UIcon: { props: ['name'], template: '<span :data-icon="name" />' },
    MascotAssistantPopover: { template: '<div data-testid="mascot-assistant-popover-stub" />' }
  }
}

function createPointerMoveEvent(clientX: number, clientY: number, pointerType = 'mouse'): PointerEvent {
  const event = new Event('pointermove') as PointerEvent
  Object.defineProperty(event, 'clientX', { value: clientX })
  Object.defineProperty(event, 'clientY', { value: clientY })
  Object.defineProperty(event, 'pointerType', { value: pointerType })
  return event
}

function createRect(left: number, top: number, width = 180, height = 240): DOMRect {
  return {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
    toJSON: () => ({})
  }
}

describe('Mascot components pointer tracking regressions', () => {
  const originalRequestIdleCallback = window.requestIdleCallback
  const originalMatchMedia = window.matchMedia
  const originalRaf = window.requestAnimationFrame
  const originalCancelRaf = window.cancelAnimationFrame
  const originalInnerWidth = window.innerWidth
  const originalInnerHeight = window.innerHeight

  let reducedMotionMatches = false
  let rafQueue: Map<number, FrameRequestCallback>
  let nextRafId: number

  function flushOneFrame(now = 100) {
    const entries = [...rafQueue.entries()]
    rafQueue.clear()
    for (const [, cb] of entries) {
      cb(now)
    }
  }

  beforeEach(() => {
    resetNuxtAppMock()
    resetNuxtImportMocks()
    setMockRoute({ path: '/' })
    localStorage.clear()
    localStorage.setItem(MASCOT_PREFS_KEY, JSON.stringify({ collapsed: false }))

    engineState.renderCalls = 0
    engineState.resizeCalls = 0
    engineState.targetAssignments = []
    engineState.lastTarget = { x: 0, y: 0 }
    reducedMotionMatches = false
    rafQueue = new Map()
    nextRafId = 1

    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1200 })
    Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: 800 })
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
      value: vi.fn<(query: string) => MediaQueryList>(query => ({
        matches: query.includes('prefers-reduced-motion') ? reducedMotionMatches : false,
        media: query,
        onchange: null,
        addListener: vi.fn<() => void>(),
        removeListener: vi.fn<() => void>(),
        addEventListener: vi.fn<() => void>(),
        removeEventListener: vi.fn<() => void>(),
        dispatchEvent: vi.fn<() => boolean>(() => true)
      }))
    })
    Object.defineProperty(window, 'requestAnimationFrame', {
      configurable: true,
      writable: true,
      value: vi.fn<(cb: FrameRequestCallback) => number>((cb) => {
        const id = nextRafId++
        rafQueue.set(id, cb)
        return id
      })
    })
    Object.defineProperty(window, 'cancelAnimationFrame', {
      configurable: true,
      writable: true,
      value: vi.fn<(id: number) => void>((id) => {
        rafQueue.delete(id)
      })
    })
  })

  afterEach(() => {
    localStorage.clear()
    Object.defineProperty(window, 'requestIdleCallback', { configurable: true, writable: true, value: originalRequestIdleCallback })
    Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: originalMatchMedia })
    Object.defineProperty(window, 'requestAnimationFrame', { configurable: true, writable: true, value: originalRaf })
    Object.defineProperty(window, 'cancelAnimationFrame', { configurable: true, writable: true, value: originalCancelRaf })
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: originalInnerWidth })
    Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: originalInnerHeight })
    vi.restoreAllMocks()
  })

  it('MascotCompanion performs 0 getBoundingClientRect calls during a 200-event pointermove burst and updates target at most once per frame', async () => {
    const rectSpy = vi.fn<() => DOMRect>(() => createRect(264, 500, 180, 240))
    const wrapper = mount(MascotCompanion, { global: companionGlobal })
    const stageEl = wrapper.get('[data-testid="mascot-stage"]').element as HTMLElement
    stageEl.getBoundingClientRect = rectSpy

    await flushPromises()
    await flushPromises()
    flushOneFrame(100)

    rectSpy.mockClear()
    engineState.targetAssignments = []

    for (let i = 0; i < 200; i++) {
      window.dispatchEvent(createPointerMoveEvent(400 + i, 300))
    }

    expect(rectSpy).toHaveBeenCalledTimes(0)
    expect(engineState.targetAssignments).toHaveLength(0)

    flushOneFrame(116)
    expect(rectSpy).toHaveBeenCalledTimes(0)
    expect(engineState.targetAssignments).toHaveLength(1)

    // Sidebar collapse transition invalidates cached stage rect
    rectSpy.mockImplementation(() => createRect(80, 500, 180, 240))
    window.dispatchEvent(new CustomEvent('euframe:sidebar-transition-end'))
    window.dispatchEvent(createPointerMoveEvent(170, 500 + 240 * 0.38))
    flushOneFrame(132)
    expect(rectSpy).toHaveBeenCalledTimes(1)
    expect(engineState.lastTarget.x).toBeCloseTo(0, 6)
    expect(engineState.lastTarget.y).toBeCloseTo(0, 6)

    wrapper.unmount()
  })

  it('MascotCompanion attaches 0 pointermove listeners and performs 0 WebGL renders during pointer sweeps under reduced motion, coalescing non-pointer wakes onto 1 RAF', async () => {
    reducedMotionMatches = true
    const addListenerSpy = vi.spyOn(window, 'addEventListener')
    const wrapper = mount(MascotCompanion, { global: companionGlobal })
    const stageEl = wrapper.get('[data-testid="mascot-stage"]').element as HTMLElement
    stageEl.getBoundingClientRect = vi.fn<() => DOMRect>(() => createRect(264, 500, 180, 240))

    await flushPromises()
    await flushPromises()

    expect(addListenerSpy.mock.calls.filter(([type]) => String(type) === 'pointermove')).toHaveLength(0)
    engineState.renderCalls = 0
    engineState.targetAssignments = []
    rafQueue.clear()

    for (let i = 0; i < 200; i++) {
      window.dispatchEvent(createPointerMoveEvent(300 + i, 250))
    }
    flushOneFrame(200)

    expect(engineState.renderCalls).toBe(0)
    expect(engineState.targetAssignments).toHaveLength(0)

    // Non-pointer reduced-motion wakes (character tap + collapse toggle) coalesce onto a single pending RAF
    await wrapper.get('[data-testid="mascot-character-hit"]').trigger('click')
    await wrapper.get('[data-testid="mascot-collapse-button"]').trigger('click')
    await flushPromises()

    expect(engineState.renderCalls).toBe(0)
    expect(rafQueue.size).toBe(1)

    flushOneFrame(216)
    expect(engineState.renderCalls).toBe(1)
    // Reduced motion does not schedule a continuous loop
    expect(rafQueue.size).toBe(0)

    wrapper.unmount()
  })

  it('MascotMaintenanceStage caches stage rect across 200 pointermove events, invalidates on scroll, and skips pointer redraws under reduced motion', async () => {
    const rectSpy = vi.fn<() => DOMRect>(() => createRect(400, 300, 200, 250))
    const wrapper = mount(MascotMaintenanceStage, {
      props: {
        signTitle: '维护中',
        signSubtitle: '稍候片刻',
        label: '维护看板娘'
      }
    })
    const stageEl = wrapper.get('[data-testid="maintenance-mascot-stage"]').element as HTMLElement
    stageEl.getBoundingClientRect = rectSpy

    await flushPromises()
    await flushPromises()
    flushOneFrame(100)

    rectSpy.mockClear()
    engineState.targetAssignments = []

    for (let i = 0; i < 200; i++) {
      window.dispatchEvent(createPointerMoveEvent(500 + i, 395))
    }
    expect(rectSpy).toHaveBeenCalledTimes(0)
    expect(engineState.targetAssignments).toHaveLength(0)

    flushOneFrame(116)
    expect(rectSpy).toHaveBeenCalledTimes(0)
    expect(engineState.targetAssignments).toHaveLength(1)

    // Scroll invalidates cached rect for flow-positioned maintenance stage
    rectSpy.mockImplementation(() => createRect(400, 100, 200, 250))
    window.dispatchEvent(new Event('scroll'))
    window.dispatchEvent(createPointerMoveEvent(500, 100 + 250 * 0.38))
    flushOneFrame(132)
    expect(rectSpy).toHaveBeenCalledTimes(1)
    expect(engineState.lastTarget.x).toBeCloseTo(0, 6)
    expect(engineState.lastTarget.y).toBeCloseTo(0, 6)

    wrapper.unmount()

    // Now verify reduced motion on MascotMaintenanceStage
    reducedMotionMatches = true
    const addListenerSpy = vi.spyOn(window, 'addEventListener')
    const reducedWrapper = mount(MascotMaintenanceStage, {
      props: {
        signTitle: '维护中',
        signSubtitle: '稍候片刻',
        label: '维护看板娘'
      }
    })
    const reducedStage = reducedWrapper.get('[data-testid="maintenance-mascot-stage"]').element as HTMLElement
    reducedStage.getBoundingClientRect = vi.fn<() => DOMRect>(() => createRect(400, 300, 200, 250))

    await flushPromises()
    await flushPromises()

    expect(addListenerSpy.mock.calls.filter(([type]) => String(type) === 'pointermove')).toHaveLength(0)
    engineState.renderCalls = 0
    engineState.targetAssignments = []
    rafQueue.clear()

    for (let i = 0; i < 200; i++) {
      window.dispatchEvent(createPointerMoveEvent(450 + i, 280))
    }
    flushOneFrame(300)
    expect(engineState.renderCalls).toBe(0)
    expect(engineState.targetAssignments).toHaveLength(0)

    // Non-pointer reduced-motion wakes (tap + sign prop update) coalesce onto 1 RAF
    await reducedWrapper.get('[data-testid="maintenance-mascot-stage"]').trigger('click')
    await reducedWrapper.setProps({ signSubtitle: '即将恢复' })
    await flushPromises()

    expect(engineState.renderCalls).toBe(0)
    expect(rafQueue.size).toBe(1)

    flushOneFrame(316)
    expect(engineState.renderCalls).toBe(1)
    expect(rafQueue.size).toBe(0)

    reducedWrapper.unmount()
  })

  it('MascotMaintenanceStage coalesces window resize bursts onto a single rAF with a passive listener and cancels pending frames on unmount', async () => {
    reducedMotionMatches = true
    const addListenerSpy = vi.spyOn(window, 'addEventListener')
    const cancelSpy = vi.mocked(window.cancelAnimationFrame)

    const wrapper = mount(MascotMaintenanceStage, {
      props: {
        signTitle: '维护中',
        signSubtitle: '稍候片刻',
        label: '维护看板娘'
      }
    })
    const stageEl = wrapper.get<HTMLElement>('[data-testid="maintenance-mascot-stage"]').element
    stageEl.getBoundingClientRect = vi.fn<() => DOMRect>(() => createRect(400, 300, 200, 250))

    await flushPromises()
    await flushPromises()

    expect(addListenerSpy).toHaveBeenCalledWith('resize', expect.any(Function), { passive: true })

    engineState.resizeCalls = 0
    engineState.renderCalls = 0
    expect(rafQueue.size).toBe(0)

    // Burst multiple resize events within one frame -> zero synchronous resize/render, 1 queued rAF
    for (let i = 0; i < 10; i++) {
      window.dispatchEvent(new Event('resize'))
    }
    expect(engineState.resizeCalls).toBe(0)
    expect(engineState.renderCalls).toBe(0)
    expect(rafQueue.size).toBe(1)

    // Flushing the single rAF performs exactly one resize and one render
    flushOneFrame(16)
    expect(engineState.resizeCalls).toBe(1)
    expect(engineState.renderCalls).toBe(1)
    expect(rafQueue.size).toBe(0)

    // Schedule another resize frame and unmount before it runs -> pending rAF is canceled and never runs after unmount
    engineState.resizeCalls = 0
    engineState.renderCalls = 0
    window.dispatchEvent(new Event('resize'))
    expect(rafQueue.size).toBe(1)
    const pendingResizeFrameId = [...rafQueue.keys()][0]!

    wrapper.unmount()
    expect(cancelSpy).toHaveBeenCalledWith(pendingResizeFrameId)
    expect(rafQueue.size).toBe(0)

    window.dispatchEvent(new Event('resize'))
    flushOneFrame(32)
    expect(engineState.resizeCalls).toBe(0)
    expect(engineState.renderCalls).toBe(0)
  })

  it('MascotMaintenanceStage does not leave resizeFrame stuck when requestAnimationFrame executes synchronously', async () => {
    reducedMotionMatches = true
    Object.defineProperty(window, 'requestAnimationFrame', {
      configurable: true,
      writable: true,
      value: vi.fn<(cb: FrameRequestCallback) => number>((cb) => {
        cb(16)
        return 42
      })
    })

    const wrapper = mount(MascotMaintenanceStage, {
      props: {
        signTitle: '维护中',
        signSubtitle: '稍候片刻',
        label: '维护看板娘'
      }
    })
    const stageEl = wrapper.get<HTMLElement>('[data-testid="maintenance-mascot-stage"]').element
    stageEl.getBoundingClientRect = vi.fn<() => DOMRect>(() => createRect(400, 300, 200, 250))

    await flushPromises()
    await flushPromises()

    engineState.resizeCalls = 0
    engineState.renderCalls = 0

    window.dispatchEvent(new Event('resize'))
    window.dispatchEvent(new Event('resize'))

    expect(engineState.resizeCalls).toBe(2)
    expect(engineState.renderCalls).toBe(2)

    wrapper.unmount()
  })
})
