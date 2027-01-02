import { defineComponent, nextTick, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useMascotRuntime, type UseMascotRuntimeOptions } from '../../app/composables/mascot/useMascotRuntime'
import type { LoadedMascotAssets, MascotRendererOptions } from '../../app/features/mascot/engine/types'

const engineState = vi.hoisted(() => ({
  disposalOrder: [] as string[],
  loadCubismCore: vi.fn<(baseUrl?: string) => Promise<Record<string, unknown>>>(),
  loadCubismPlayback: vi.fn<(baseUrl?: string) => Promise<new (opts: Record<string, unknown>) => Record<string, unknown>>>(),
  loadMascotAssets: vi.fn<(url: string, opts?: { signal?: AbortSignal, quality?: string }) => Promise<LoadedMascotAssets>>(),
  cubismCoreModelCtor: vi.fn(),
  rendererCtor: vi.fn(),
  rendererResize: vi.fn<(w: number, h: number, dpr?: number) => void>(),
  rendererRender: vi.fn<(values: Record<string, number>) => void>(),
  rendererDispose: vi.fn<(loseContext?: boolean) => void>(),
  modelDispose: vi.fn<() => void>(),
  assetsRelease: vi.fn<() => void>(),
  behaviorStep: vi.fn<(dt: number, options?: Record<string, unknown>) => Record<string, number>>(),
  behaviorSay: vi.fn<(text: string, priority?: number) => boolean>(),
  behaviorGesture: vi.fn<(name: string) => void>(),
  behaviorStop: vi.fn<() => void>(),
  behaviorIsBusy: false,
  rendererOptionsReceived: undefined as MascotRendererOptions | undefined
}))

vi.mock('../../app/features/mascot/engine/cubismCore', () => {
  class MockCubismCoreModel {
    parameters = [{ id: 'ParamAngleX', min: -30, max: 30, default: 0, repeat: false }]

    constructor(...args: unknown[]) {
      engineState.cubismCoreModelCtor(...args)
    }

    dispose() {
      engineState.disposalOrder.push('coreModel.dispose')
      engineState.modelDispose()
    }
  }

  return {
    CubismCoreModel: MockCubismCoreModel,
    loadCubismCore: engineState.loadCubismCore,
    loadCubismPlayback: engineState.loadCubismPlayback
  }
})

vi.mock('../../app/features/mascot/engine/assets', () => ({
  loadMascotAssets: engineState.loadMascotAssets
}))

vi.mock('../../app/features/mascot/engine/webglRenderer', () => {
  class MockMascotWebGLRenderer {
    constructor(
      canvas: HTMLCanvasElement,
      model: unknown,
      images: unknown,
      surfaces: unknown,
      options?: MascotRendererOptions
    ) {
      engineState.rendererOptionsReceived = options
      engineState.rendererCtor(canvas, model, images, surfaces, options)
    }

    resize = engineState.rendererResize
    render = engineState.rendererRender
    dispose(loseContext?: boolean) {
      engineState.disposalOrder.push(`renderer.dispose(${String(loseContext)})`)
      engineState.rendererDispose(loseContext)
    }
  }

  return {
    MascotWebGLRenderer: MockMascotWebGLRenderer
  }
})

vi.mock('../../app/features/mascot/engine/behavior', () => {
  class MockMascotBehaviorController {
    values: Record<string, number> = { ParamAngleX: 0 }
    target = { x: 0, y: 0 }

    get isBusy() {
      return engineState.behaviorIsBusy
    }

    step(dt: number, options?: Record<string, unknown>) {
      return engineState.behaviorStep(dt, options) ?? this.values
    }

    say(text: string, priority?: number) {
      return engineState.behaviorSay(text, priority)
    }

    gesture(name: string) {
      engineState.behaviorGesture(name)
    }

    stop() {
      engineState.behaviorStop()
    }
  }

  return {
    MascotBehaviorController: MockMascotBehaviorController
  }
})

function createMockAssets(): LoadedMascotAssets {
  return {
    moc: new ArrayBuffer(8),
    motion: {},
    physics: {},
    images: [],
    manifest: {
      schema: 1,
      id: 'sg1',
      version: '1.0.0',
      runtime: 'cubism-core',
      mocVersion: 4,
      bounds: [0, 0, 1, 1],
      surfaces: {},
      files: {
        moc: { path: 'model.moc3', bytes: 8, sha256: 'abc' },
        motion: { path: 'motion.json', bytes: 2, sha256: 'abc' },
        physics: { path: 'physics.json', bytes: 2, sha256: 'abc' },
        textures: [],
        texturesLow: []
      }
    },
    release() {
      engineState.disposalOrder.push('loadedAssets.release')
      engineState.assetsRelease()
    }
  }
}

function setDocumentHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    get: () => hidden
  })
}

describe('useMascotRuntime', () => {
  const originalMatchMedia = window.matchMedia
  const originalRaf = window.requestAnimationFrame
  const originalCancelRaf = window.cancelAnimationFrame
  const originalDpr = window.devicePixelRatio

  let rafQueue: Map<number, FrameRequestCallback>
  let nextRafId: number

  function flushOneFrame(now: number) {
    const batch = [...rafQueue.entries()]
    rafQueue.clear()
    for (const [, cb] of batch) {
      cb(now)
    }
  }

  function mountRuntime(overrides: Partial<UseMascotRuntimeOptions> = {}) {
    let runtime!: ReturnType<typeof useMascotRuntime>
    const reducedMotion = overrides.reducedMotion ?? ref(false)
    const Host = defineComponent({
      setup() {
        const stageEl = ref<HTMLElement | null>(null)
        const canvasEl = ref<HTMLCanvasElement | null>(null)
        runtime = useMascotRuntime({
          stageEl,
          canvasEl,
          reducedMotion,
          getTargetFps: () => 30,
          ...overrides
        })
        return { stageEl, canvasEl }
      },
      template: '<div ref="stageEl" data-testid="stage"><canvas ref="canvasEl" data-testid="canvas" /></div>'
    })

    const wrapper = mount(Host)
    const stageEl = wrapper.get('[data-testid="stage"]').element as HTMLElement
    Object.defineProperty(stageEl, 'clientWidth', { configurable: true, value: 200 })
    Object.defineProperty(stageEl, 'clientHeight', { configurable: true, value: 260 })
    return { wrapper, runtime, stageEl }
  }

  beforeEach(() => {
    vi.useFakeTimers()
    setDocumentHidden(false)

    engineState.disposalOrder = []
    engineState.behaviorIsBusy = false
    engineState.rendererOptionsReceived = undefined

    engineState.loadCubismCore.mockReset().mockResolvedValue({})
    engineState.loadCubismPlayback.mockReset().mockResolvedValue(
      function MockPlayback() {
        return {}
      } as unknown as new (opts: Record<string, unknown>) => Record<string, unknown>
    )
    engineState.loadMascotAssets.mockReset().mockImplementation(async () => createMockAssets())
    engineState.cubismCoreModelCtor.mockReset()
    engineState.rendererCtor.mockReset()
    engineState.rendererResize.mockReset()
    engineState.rendererRender.mockReset()
    engineState.rendererDispose.mockReset()
    engineState.modelDispose.mockReset()
    engineState.assetsRelease.mockReset()
    engineState.behaviorStep.mockReset().mockReturnValue({ ParamAngleX: 0 })
    engineState.behaviorSay.mockReset().mockReturnValue(true)
    engineState.behaviorGesture.mockReset()
    engineState.behaviorStop.mockReset()

    rafQueue = new Map()
    nextRafId = 1

    Object.defineProperty(window, 'devicePixelRatio', {
      configurable: true,
      writable: true,
      value: 1.5
    })
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(() => true)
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
    setDocumentHidden(false)
    Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: originalMatchMedia })
    Object.defineProperty(window, 'requestAnimationFrame', { configurable: true, writable: true, value: originalRaf })
    Object.defineProperty(window, 'cancelAnimationFrame', { configurable: true, writable: true, value: originalCancelRaf })
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, writable: true, value: originalDpr })
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('loads Cubism runtime, runs 24-frame warm-up, sizes canvas with resolveDpr, invokes lifecycle hooks, and disposes in exact order on unmount', async () => {
    const onReady = vi.fn()
    const onBeforeRender = vi.fn()
    const onAfterRender = vi.fn()

    const { wrapper, runtime } = mountRuntime({
      rendererOptions: { boundsFit: 'full' },
      resolveDpr: () => 2.25,
      onReady,
      onBeforeRender,
      onAfterRender
    })

    expect(runtime.phase.value).toBe('idle')
    await runtime.load()
    await flushPromises()

    expect(runtime.phase.value).toBe('ready')
    expect(engineState.rendererOptionsReceived).toEqual({ boundsFit: 'full' })
    expect(engineState.behaviorStep).toHaveBeenCalledTimes(24)
    expect(onReady).toHaveBeenCalledTimes(1)
    expect(engineState.rendererResize).toHaveBeenCalledWith(200, 260, 2.25)
    expect(onBeforeRender).toHaveBeenCalledTimes(1)
    expect(engineState.rendererRender).toHaveBeenCalledTimes(1)
    expect(onAfterRender).toHaveBeenCalledTimes(1)
    expect(rafQueue.size).toBe(1)

    wrapper.unmount()

    expect(runtime.isDisposed()).toBe(true)
    expect(rafQueue.size).toBe(0)
    expect(engineState.disposalOrder).toEqual([
      'renderer.dispose(true)',
      'coreModel.dispose',
      'loadedAssets.release'
    ])
  })

  it('aborts in-flight asset loading on unmount and releases late-resolving assets without constructing WebGL resources', async () => {
    let resolveAssets!: (assets: LoadedMascotAssets) => void
    let capturedSignal: AbortSignal | undefined

    engineState.loadMascotAssets.mockImplementation((_url, opts) => {
      capturedSignal = opts?.signal
      return new Promise<LoadedMascotAssets>((resolve) => {
        resolveAssets = resolve
      })
    })

    const { wrapper, runtime } = mountRuntime()
    const loadPromise = runtime.load()
    await nextTick()

    expect(runtime.phase.value).toBe('loading')
    expect(capturedSignal?.aborted).toBe(false)

    wrapper.unmount()
    expect(capturedSignal?.aborted).toBe(true)

    resolveAssets(createMockAssets())
    await loadPromise
    await flushPromises()

    expect(engineState.assetsRelease).toHaveBeenCalledTimes(1)
    expect(engineState.cubismCoreModelCtor).not.toHaveBeenCalled()
    expect(engineState.rendererCtor).not.toHaveBeenCalled()
    expect(runtime.phase.value).toBe('loading')
  })

  it('steps once without continuous loop under reduced motion and reacts to reducedMotion toggles', async () => {
    const reducedMotion = ref(true)
    const beforePhysicsStep = vi.fn()
    const stepOptions = vi.fn((reduced: boolean) => ({
      tracking: !reduced,
      trackingStrength: 0.85,
      physicsScale: 1,
      reducedMotion: reduced
    }))

    const { wrapper, runtime } = mountRuntime({
      reducedMotion,
      beforePhysicsStep,
      stepOptions
    })

    await runtime.load()
    await flushPromises()

    // Initial load draws once and schedules no continuous RAF
    expect(runtime.phase.value).toBe('ready')
    expect(engineState.rendererRender).toHaveBeenCalledTimes(1)
    expect(rafQueue.size).toBe(0)

    engineState.behaviorStep.mockClear()
    engineState.rendererRender.mockClear()

    // Explicit wake under reduced motion draws a single frame and does not reschedule
    runtime.wakeLoop()
    expect(rafQueue.size).toBe(1)
    flushOneFrame(100)
    expect(beforePhysicsStep).toHaveBeenCalledWith(1 / 60, true)
    expect(engineState.behaviorStep).toHaveBeenCalledWith(1 / 60, {
      tracking: false,
      trackingStrength: 0.85,
      physicsScale: 1,
      reducedMotion: true
    })
    expect(engineState.rendererRender).toHaveBeenCalledTimes(1)
    expect(rafQueue.size).toBe(0)

    // Disabling reduced motion wakes and resumes continuous animation
    reducedMotion.value = false
    await nextTick()
    expect(rafQueue.size).toBe(1)
    flushOneFrame(120)
    expect(rafQueue.size).toBe(1)

    // Re-enabling reduced motion stops continuous loop and schedules a single static frame
    reducedMotion.value = true
    await nextTick()
    expect(rafQueue.size).toBe(1)
    flushOneFrame(140)
    expect(rafQueue.size).toBe(0)

    wrapper.unmount()
  })

  it('pauses animation and stops behavior on visibilitychange hidden, then resumes on visible', async () => {
    const { wrapper, runtime } = mountRuntime()
    await runtime.load()
    await flushPromises()

    expect(rafQueue.size).toBe(1)

    setDocumentHidden(true)
    document.dispatchEvent(new Event('visibilitychange'))

    expect(engineState.behaviorStop).toHaveBeenCalledTimes(1)
    expect(rafQueue.size).toBe(0)

    // Wake attempts while hidden are ignored
    runtime.wakeLoop()
    expect(rafQueue.size).toBe(0)

    setDocumentHidden(false)
    document.dispatchEvent(new Event('visibilitychange'))
    expect(rafQueue.size).toBe(1)

    wrapper.unmount()
  })

  it('throttles idle frames with idleTimer below idleThresholdFps and honors shouldForceRender', async () => {
    let targetFps = 12
    let forceRender = false

    const { wrapper, runtime } = mountRuntime({
      getTargetFps: () => targetFps,
      idleThresholdFps: 24,
      shouldForceRender: () => forceRender
    })

    await runtime.load()
    await flushPromises()
    engineState.rendererRender.mockClear()

    // First active frame renders at now=100 and schedules idleTimer because fps (12) < idleThresholdFps (24)
    vi.spyOn(performance, 'now').mockReturnValue(100)
    flushOneFrame(100)
    expect(engineState.rendererRender).toHaveBeenCalledTimes(1)
    expect(rafQueue.size).toBe(0)

    // Advancing timer fires idleTimer -> schedules next RAF
    vi.advanceTimersByTime(100)
    expect(rafQueue.size).toBe(1)

    // Within 1000/12ms window, normal frame skips render unless shouldForceRender returns true
    engineState.rendererRender.mockClear()
    forceRender = false
    targetFps = 12
    vi.spyOn(performance, 'now').mockReturnValue(120)
    flushOneFrame(120)
    expect(engineState.rendererRender).not.toHaveBeenCalled()

    // With shouldForceRender = true, frame renders immediately even inside throttle window
    forceRender = true
    runtime.wakeLoop()
    vi.spyOn(performance, 'now').mockReturnValue(130)
    flushOneFrame(130)
    expect(engineState.rendererRender).toHaveBeenCalledTimes(1)

    wrapper.unmount()
  })

  it('transitions to fallback on load error and on runtime render/step error', async () => {
    // 1. Load failure
    engineState.loadMascotAssets.mockRejectedValueOnce(new Error('network error'))
    const first = mountRuntime()
    await first.runtime.load()
    await flushPromises()
    expect(first.runtime.phase.value).toBe('fallback')
    expect(rafQueue.size).toBe(0)
    first.wrapper.unmount()

    // 2. Runtime step failure during frame loop
    const second = mountRuntime()
    await second.runtime.load()
    await flushPromises()
    expect(second.runtime.phase.value).toBe('ready')
    expect(rafQueue.size).toBe(1)

    engineState.behaviorStep.mockImplementationOnce(() => {
      throw new Error('webgl context lost')
    })
    flushOneFrame(100)

    expect(second.runtime.phase.value).toBe('fallback')
    expect(rafQueue.size).toBe(0)
    second.wrapper.unmount()
  })

  it('coalesces window resize events into a single rAF that calls syncSize and drawFrame only when ready', async () => {
    const addListenerSpy = vi.spyOn(window, 'addEventListener')
    const { wrapper, runtime, stageEl } = mountRuntime({
      reducedMotion: ref(true),
      resolveDpr: () => 2
    })

    const resizeRegistration = addListenerSpy.mock.calls.find(([type]) => String(type) === 'resize')
    expect(resizeRegistration).toBeDefined()
    expect(resizeRegistration?.[2]).toEqual({ passive: true })

    // While idle (not ready), resize schedules a single rAF and skips drawFrame
    window.dispatchEvent(new Event('resize'))
    window.dispatchEvent(new Event('resize'))
    expect(rafQueue.size).toBe(1)

    flushOneFrame(10)
    expect(engineState.rendererResize).not.toHaveBeenCalled()
    expect(engineState.rendererRender).not.toHaveBeenCalled()

    await runtime.load()
    await flushPromises()
    engineState.rendererResize.mockClear()
    engineState.rendererRender.mockClear()
    expect(rafQueue.size).toBe(0)

    // Multiple resize events within one frame coalesce into a single syncSize + drawFrame
    Object.defineProperty(stageEl, 'clientWidth', { configurable: true, value: 320 })
    Object.defineProperty(stageEl, 'clientHeight', { configurable: true, value: 420 })
    window.dispatchEvent(new Event('resize'))
    window.dispatchEvent(new Event('resize'))
    window.dispatchEvent(new Event('resize'))
    expect(rafQueue.size).toBe(1)

    flushOneFrame(20)
    expect(engineState.rendererResize).toHaveBeenCalledTimes(1)
    expect(engineState.rendererResize).toHaveBeenCalledWith(320, 420, 2)
    expect(engineState.rendererRender).toHaveBeenCalledTimes(1)

    // After transitioning to fallback, resize still skips drawFrame
    engineState.rendererResize.mockClear()
    engineState.rendererRender.mockClear()
    engineState.behaviorStep.mockImplementationOnce(() => {
      throw new Error('render failure')
    })
    runtime.wakeLoop()
    flushOneFrame(30)
    expect(runtime.phase.value).toBe('fallback')

    window.dispatchEvent(new Event('resize'))
    expect(rafQueue.size).toBe(1)
    flushOneFrame(40)
    expect(engineState.rendererRender).not.toHaveBeenCalled()

    wrapper.unmount()
  })

  it('preserves synchronous requestAnimationFrame guard so subsequent resize events are not blocked', async () => {
    const { wrapper, runtime } = mountRuntime({
      reducedMotion: ref(true)
    })

    await runtime.load()
    await flushPromises()
    engineState.rendererResize.mockClear()
    engineState.rendererRender.mockClear()

    Object.defineProperty(window, 'requestAnimationFrame', {
      configurable: true,
      writable: true,
      value: vi.fn<(cb: FrameRequestCallback) => number>((cb) => {
        cb(50)
        return 99
      })
    })

    window.dispatchEvent(new Event('resize'))
    window.dispatchEvent(new Event('resize'))

    expect(engineState.rendererResize).toHaveBeenCalledTimes(2)
    expect(engineState.rendererRender).toHaveBeenCalledTimes(2)

    wrapper.unmount()
  })

  it('cancels pending resize rAF and removes window resize listener on dispose', async () => {
    const removeListenerSpy = vi.spyOn(window, 'removeEventListener')
    const cancelRafSpy = vi.mocked(window.cancelAnimationFrame)

    const { wrapper, runtime } = mountRuntime({
      reducedMotion: ref(true)
    })

    await runtime.load()
    await flushPromises()
    engineState.rendererResize.mockClear()
    engineState.rendererRender.mockClear()
    cancelRafSpy.mockClear()

    window.dispatchEvent(new Event('resize'))
    expect(rafQueue.size).toBe(1)
    const pendingFrameId = [...rafQueue.keys()][0]!

    runtime.dispose()

    expect(cancelRafSpy).toHaveBeenCalledWith(pendingFrameId)
    expect(rafQueue.size).toBe(0)
    expect(removeListenerSpy.mock.calls.some(([type]) => String(type) === 'resize')).toBe(true)

    // Subsequent resize events after dispose do not schedule rAF or render
    window.dispatchEvent(new Event('resize'))
    expect(rafQueue.size).toBe(0)
    expect(engineState.rendererResize).not.toHaveBeenCalled()
    expect(engineState.rendererRender).not.toHaveBeenCalled()

    wrapper.unmount()
  })
})
