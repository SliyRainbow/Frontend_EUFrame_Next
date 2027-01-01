import { defineComponent, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  computeMascotGazeTarget,
  useMascotPointerTracking,
  type MascotPointerTarget
} from '../../app/composables/mascot/useMascotPointerTracking'

interface MockMediaQueryList {
  matches: boolean
  media: string
  onchange: ((this: MediaQueryList, ev: MediaQueryListEvent) => unknown) | null
  addListener: ReturnType<typeof vi.fn<() => void>>
  removeListener: ReturnType<typeof vi.fn<() => void>>
  addEventListener: ReturnType<typeof vi.fn<(type: string, listener: EventListener) => void>>
  removeEventListener: ReturnType<typeof vi.fn<(type: string, listener: EventListener) => void>>
  dispatchEvent: ReturnType<typeof vi.fn<() => boolean>>
  setMatches: (value: boolean) => void
}

function createMockMatchMedia(initialMatches: boolean): MockMediaQueryList {
  const listeners = new Set<EventListener>()
  const mql: MockMediaQueryList = {
    matches: initialMatches,
    media: '(prefers-reduced-motion: reduce)',
    onchange: null,
    addListener: vi.fn<() => void>(),
    removeListener: vi.fn<() => void>(),
    addEventListener: vi.fn<(type: string, listener: EventListener) => void>((type, listener) => {
      if (type === 'change') listeners.add(listener)
    }),
    removeEventListener: vi.fn<(type: string, listener: EventListener) => void>((type, listener) => {
      if (type === 'change') listeners.delete(listener)
    }),
    dispatchEvent: vi.fn<() => boolean>(() => true),
    setMatches(value: boolean) {
      mql.matches = value
      const event = new Event('change')
      for (const listener of listeners) {
        listener(event)
      }
    }
  }
  return mql
}

function createPointerMoveEvent(clientX: number, clientY: number, pointerType = 'mouse'): PointerEvent {
  const event = new Event('pointermove') as PointerEvent
  Object.defineProperty(event, 'clientX', { value: clientX })
  Object.defineProperty(event, 'clientY', { value: clientY })
  Object.defineProperty(event, 'pointerType', { value: pointerType })
  return event
}

describe('useMascotPointerTracking', () => {
  const originalMatchMedia = window.matchMedia
  const originalResizeObserver = globalThis.ResizeObserver
  const originalRaf = window.requestAnimationFrame
  const originalCancelRaf = window.cancelAnimationFrame
  const originalInnerWidth = window.innerWidth
  const originalInnerHeight = window.innerHeight

  let mql: MockMediaQueryList
  let rafQueue: Map<number, FrameRequestCallback>
  let nextRafId: number
  let resizeCallbacks: Array<ResizeObserverCallback>
  let resizeDisconnectSpy: ReturnType<typeof vi.fn<() => void>>

  function flushAnimationFrame(now = 16) {
    const entries = [...rafQueue.entries()]
    rafQueue.clear()
    for (const [, cb] of entries) {
      cb(now)
    }
  }

  beforeEach(() => {
    mql = createMockMatchMedia(false)
    rafQueue = new Map()
    nextRafId = 1
    resizeCallbacks = []
    resizeDisconnectSpy = vi.fn<() => void>()

    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 1200 })
    Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: 800 })
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn<(query: string) => MockMediaQueryList>(() => mql)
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

    class MockResizeObserver implements ResizeObserver {
      constructor(cb: ResizeObserverCallback) {
        resizeCallbacks.push(cb)
      }

      observe() {}
      unobserve() {}
      disconnect() {
        resizeDisconnectSpy()
      }
    }
    globalThis.ResizeObserver = MockResizeObserver
  })

  afterEach(() => {
    Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: originalMatchMedia })
    Object.defineProperty(window, 'requestAnimationFrame', { configurable: true, writable: true, value: originalRaf })
    Object.defineProperty(window, 'cancelAnimationFrame', { configurable: true, writable: true, value: originalCancelRaf })
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: originalInnerWidth })
    Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: originalInnerHeight })
    globalThis.ResizeObserver = originalResizeObserver
    vi.restoreAllMocks()
  })

  it('computes identical gaze targets and +30deg peek-tilt projection clamped to [-1, 1]', () => {
    const rect = { left: 100, top: 200, width: 200, height: 250 }
    const expanded = computeMascotGazeTarget(604, 295, rect, 1200, 800, false)
    // faceX = 200, faceY = 295, denomX = 504, denomY = 336
    expect(expanded.x).toBeCloseTo((604 - 200) / 504, 6)
    expect(expanded.y).toBeCloseTo(0, 6)

    const cos30 = Math.cos((30 * Math.PI) / 180)
    const sin30 = Math.sin((30 * Math.PI) / 180)
    const peeking = computeMascotGazeTarget(400, 150, rect, 1200, 800, true)
    const rawX = (400 - (100 + 200 * 0.62)) / 504
    const rawY = (200 + 250 * 0.38 - 150) / 336
    expect(peeking.x).toBeCloseTo(rawX * cos30 - rawY * sin30, 6)
    expect(peeking.y).toBeCloseTo(rawX * sin30 + rawY * cos30, 6)

    const clamped = computeMascotGazeTarget(99999, -99999, rect, 1200, 800, false)
    expect(clamped).toEqual({ x: 1, y: 1 })
  })

  it('coalesces 200 pointermove events to 0 getBoundingClientRect calls and at most 1 gaze update per frame', async () => {
    const enabled = ref(false)
    const onTarget = vi.fn<(target: MascotPointerTarget) => void>()
    const onLeave = vi.fn<() => void>()
    const rectSpy = vi.fn<() => DOMRect>(() => ({
      left: 100,
      top: 200,
      width: 200,
      height: 250,
      right: 300,
      bottom: 450,
      x: 100,
      y: 200,
      toJSON: () => ({})
    }))

    const Host = defineComponent({
      setup() {
        const stageEl = ref<HTMLElement | null>(null)
        useMascotPointerTracking({
          stageEl,
          enabled,
          onTarget,
          onLeave
        })
        return { stageEl }
      },
      template: '<div ref="stageEl" data-testid="stage" />'
    })

    const wrapper = mount(Host)
    const stage = wrapper.get('[data-testid="stage"]').element as HTMLElement
    stage.getBoundingClientRect = rectSpy

    // Before enabled, pointermove does nothing and no rect read occurs
    window.dispatchEvent(createPointerMoveEvent(400, 300))
    flushAnimationFrame()
    expect(rectSpy).toHaveBeenCalledTimes(0)
    expect(onTarget).toHaveBeenCalledTimes(0)

    // Activate tracking -> 1 initial measurement
    enabled.value = true
    await nextTick()
    expect(rectSpy).toHaveBeenCalledTimes(1)
    rectSpy.mockClear()

    // Dispatch 200 steady pointermove events in the same frame
    for (let i = 0; i < 200; i++) {
      window.dispatchEvent(createPointerMoveEvent(200 + i * 2, 295))
    }
    expect(rafQueue.size).toBe(1)
    expect(onTarget).toHaveBeenCalledTimes(0)
    expect(rectSpy).toHaveBeenCalledTimes(0)

    flushAnimationFrame()
    expect(rectSpy).toHaveBeenCalledTimes(0)
    expect(onTarget).toHaveBeenCalledTimes(1)
    const expected = computeMascotGazeTarget(200 + 199 * 2, 295, { left: 100, top: 200, width: 200, height: 250 }, 1200, 800, false)
    expect(onTarget).toHaveBeenLastCalledWith(expected)

    // Touch pointers are ignored
    onTarget.mockClear()
    window.dispatchEvent(createPointerMoveEvent(500, 100, 'touch'))
    expect(rafQueue.size).toBe(0)
    flushAnimationFrame()
    expect(onTarget).toHaveBeenCalledTimes(0)

    // Pointer leave cancels pending RAF and invokes onLeave
    window.dispatchEvent(createPointerMoveEvent(500, 100))
    expect(rafQueue.size).toBe(1)
    document.dispatchEvent(new Event('pointerleave'))
    expect(rafQueue.size).toBe(0)
    expect(onLeave).toHaveBeenCalledTimes(1)

    wrapper.unmount()
    expect(resizeDisconnectSpy).toHaveBeenCalledTimes(1)
  })

  it('does not attach pointermove under reduced motion and dynamically toggles with media query changes', async () => {
    mql = createMockMatchMedia(true)
    const addListenerSpy = vi.spyOn(window, 'addEventListener')
    const removeListenerSpy = vi.spyOn(window, 'removeEventListener')
    const enabled = ref(true)
    const onTarget = vi.fn<(target: MascotPointerTarget) => void>()

    const Host = defineComponent({
      setup() {
        const stageEl = ref<HTMLElement | null>(null)
        useMascotPointerTracking({ stageEl, enabled, onTarget })
        return { stageEl }
      },
      template: '<div ref="stageEl" data-testid="stage" />'
    })

    const wrapper = mount(Host)
    const stage = wrapper.get('[data-testid="stage"]').element as HTMLElement
    stage.getBoundingClientRect = vi.fn<() => DOMRect>(() => ({
      left: 0,
      top: 0,
      width: 200,
      height: 200,
      right: 200,
      bottom: 200,
      x: 0,
      y: 0,
      toJSON: () => ({})
    }))
    await nextTick()

    const pointerMoveAdds = addListenerSpy.mock.calls.filter(([type]) => String(type) === 'pointermove')
    expect(pointerMoveAdds).toHaveLength(0)

    for (let i = 0; i < 50; i++) {
      window.dispatchEvent(createPointerMoveEvent(300 + i, 200))
    }
    flushAnimationFrame()
    expect(onTarget).toHaveBeenCalledTimes(0)

    // Switch reduced motion off -> attaches listener
    mql.setMatches(false)
    await nextTick()
    expect(addListenerSpy.mock.calls.filter(([type]) => String(type) === 'pointermove')).toHaveLength(1)

    window.dispatchEvent(createPointerMoveEvent(400, 100))
    flushAnimationFrame()
    expect(onTarget).toHaveBeenCalledTimes(1)

    // Switch reduced motion back on -> detaches listener
    mql.setMatches(true)
    await nextTick()
    expect(removeListenerSpy.mock.calls.filter(([type]) => String(type) === 'pointermove')).toHaveLength(1)

    onTarget.mockClear()
    window.dispatchEvent(createPointerMoveEvent(500, 100))
    flushAnimationFrame()
    expect(onTarget).toHaveBeenCalledTimes(0)

    wrapper.unmount()
  })

  it('invalidates cached rect on ResizeObserver, window resize, transitionend, peeking toggle, sidebar transition, and optional scroll', async () => {
    const enabled = ref(true)
    const peeking = ref(false)
    const onTarget = vi.fn<(target: MascotPointerTarget) => void>()
    let currentLeft = 100
    const rectSpy = vi.fn<() => DOMRect>(() => ({
      left: currentLeft,
      top: 200,
      width: 200,
      height: 250,
      right: currentLeft + 200,
      bottom: 450,
      x: currentLeft,
      y: 200,
      toJSON: () => ({})
    }))

    const Host = defineComponent({
      setup() {
        const stageEl = ref<HTMLElement | null>(null)
        useMascotPointerTracking({
          stageEl,
          enabled,
          peeking,
          invalidateOnScroll: true,
          invalidateOnSidebarTransition: true,
          onTarget
        })
        return { stageEl }
      },
      template: '<div ref="stageEl" data-testid="stage" />'
    })

    const wrapper = mount(Host)
    const stage = wrapper.get('[data-testid="stage"]').element as HTMLElement
    stage.getBoundingClientRect = rectSpy
    await nextTick()
    rectSpy.mockClear()

    // 1. Window resize invalidates cache
    currentLeft = 300
    window.dispatchEvent(new Event('resize'))
    window.dispatchEvent(createPointerMoveEvent(400, 295))
    flushAnimationFrame()
    expect(rectSpy).toHaveBeenCalledTimes(1)
    expect(onTarget).toHaveBeenLastCalledWith({ x: 0, y: 0 })

    // 2. ResizeObserver invalidates cache
    rectSpy.mockClear()
    currentLeft = 500
    resizeCallbacks.forEach(cb => cb([], {} as ResizeObserver))
    window.dispatchEvent(createPointerMoveEvent(600, 295))
    flushAnimationFrame()
    expect(rectSpy).toHaveBeenCalledTimes(1)
    expect(onTarget).toHaveBeenLastCalledWith({ x: 0, y: 0 })

    // 3. Stage transitionend invalidates cache
    rectSpy.mockClear()
    currentLeft = 200
    stage.dispatchEvent(new Event('transitionend'))
    window.dispatchEvent(createPointerMoveEvent(300, 295))
    flushAnimationFrame()
    expect(rectSpy).toHaveBeenCalledTimes(1)
    expect(onTarget).toHaveBeenLastCalledWith({ x: 0, y: 0 })

    // 4. Sidebar transition end invalidates cache
    rectSpy.mockClear()
    currentLeft = 64
    window.dispatchEvent(new CustomEvent('euframe:sidebar-transition-end'))
    window.dispatchEvent(createPointerMoveEvent(164, 295))
    flushAnimationFrame()
    expect(rectSpy).toHaveBeenCalledTimes(1)
    expect(onTarget).toHaveBeenLastCalledWith({ x: 0, y: 0 })

    // 5. Scroll invalidates cache
    rectSpy.mockClear()
    currentLeft = 240
    window.dispatchEvent(new Event('scroll'))
    window.dispatchEvent(createPointerMoveEvent(340, 295))
    flushAnimationFrame()
    expect(rectSpy).toHaveBeenCalledTimes(1)
    expect(onTarget).toHaveBeenLastCalledWith({ x: 0, y: 0 })

    // 6. Peeking toggle invalidates cache
    rectSpy.mockClear()
    peeking.value = true
    await nextTick()
    window.dispatchEvent(createPointerMoveEvent(364, 295))
    flushAnimationFrame()
    expect(rectSpy).toHaveBeenCalledTimes(1)

    wrapper.unmount()
  })
})
