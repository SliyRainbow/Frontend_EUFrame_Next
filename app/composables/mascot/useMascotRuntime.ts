/**
 * 看板娘共享 Live2D/Cubism 运行时 Composable：
 * - 统一管理模型阶段（`phase`）、Cubism Core/Playback 与资源并发加载、`AbortController` 取消与 24 帧物理预热；
 * - 负责按 DPR 同步画布尺寸、固定步长（`1/60`）物理积分、按目标帧率节流（`requestAnimationFrame` + `idleTimer`）；
 * - 监听页面可见性（`visibilitychange`）、窗口尺寸变化（`resize`）与减少动态效果偏好，异常自动降级至 `fallback`，卸载时严格按序释放 WebGL 与 Cubism 资源。
 */
import { nextTick, onBeforeUnmount, onMounted, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import { loadMascotAssets } from '../../features/mascot/engine/assets'
import { MascotBehaviorController } from '../../features/mascot/engine/behavior'
import { CubismCoreModel, loadCubismCore, loadCubismPlayback } from '../../features/mascot/engine/cubismCore'
import type {
  LoadedMascotAssets,
  MascotGesture,
  MascotPhase,
  MascotRendererOptions
} from '../../features/mascot/engine/types'
import { MascotWebGLRenderer } from '../../features/mascot/engine/webglRenderer'
import type { MascotPointerTarget } from './useMascotPointerTracking'

const DEFAULT_MANIFEST_URL = '/mascot/model/manifest.json'
const DEFAULT_VENDOR_BASE_URL = '/mascot/vendor/'
const FIXED_STEP_SECONDS = 1 / 60
const MAX_FRAME_DT_SECONDS = 0.12
const WARMUP_STEPS = 24

export interface MascotBehaviorStepOptions {
  tracking?: boolean
  trackingStrength?: number
  physicsScale?: number
  reducedMotion?: boolean
  curious?: boolean
}

export interface MascotRuntimeFpsContext {
  now: number
  lastInteractedAt: number
  isBusy: boolean
}

export interface MascotRuntimeReadyContext {
  renderer: MascotWebGLRenderer
  behavior: MascotBehaviorController
}

export interface UseMascotRuntimeOptions {
  stageEl: Ref<HTMLElement | null>
  canvasEl: Ref<HTMLCanvasElement | null>
  reducedMotion: MaybeRefOrGetter<boolean>
  canAnimate?: MaybeRefOrGetter<boolean>
  manifestUrl?: string
  vendorBaseUrl?: string
  rendererOptions?: MascotRendererOptions
  resolveDpr?: () => number
  getTargetFps: (context: MascotRuntimeFpsContext) => number
  idleThresholdFps?: number
  stepOptions?: (reduced: boolean) => MascotBehaviorStepOptions
  beforePhysicsStep?: (dt: number, reduced: boolean) => void
  onBeforeRender?: (renderer: MascotWebGLRenderer, behavior: MascotBehaviorController) => void
  onAfterRender?: (renderer: MascotWebGLRenderer, behavior: MascotBehaviorController) => void
  shouldForceRender?: () => boolean
  onReady?: (context: MascotRuntimeReadyContext) => void
}

export function useMascotRuntime(options: UseMascotRuntimeOptions) {
  const manifestUrl = options.manifestUrl ?? DEFAULT_MANIFEST_URL
  const vendorBaseUrl = options.vendorBaseUrl ?? DEFAULT_VENDOR_BASE_URL
  const idleThresholdFps = options.idleThresholdFps ?? 24

  const phase = ref<MascotPhase>('idle')

  let loadedAssets: LoadedMascotAssets | null = null
  let coreModel: CubismCoreModel | null = null
  let renderer: MascotWebGLRenderer | null = null
  let behavior: MascotBehaviorController | null = null
  let loadAbort: AbortController | null = null
  let rafId = 0
  let resizeFrame = 0
  let idleTimer: ReturnType<typeof setTimeout> | null = null
  let lastFrameTime = 0
  let physicsAccumulator = 0
  let lastRenderAt = 0
  let lastInteractedAt = 0
  let disposed = false

  function isReducedMotion(): boolean {
    return Boolean(toValue(options.reducedMotion))
  }

  function shouldAnimate(): boolean {
    return (
      !disposed
      && phase.value === 'ready'
      && (options.canAnimate === undefined ? true : Boolean(toValue(options.canAnimate)))
      && typeof document !== 'undefined'
      && !document.hidden
    )
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId)
      rafId = 0
    }
    if (idleTimer) {
      clearTimeout(idleTimer)
      idleTimer = null
    }
    lastFrameTime = 0
    physicsAccumulator = 0
    lastRenderAt = 0
  }

  function syncSize() {
    if (!renderer || !options.stageEl.value) return
    const width = options.stageEl.value.clientWidth || options.stageEl.value.getBoundingClientRect().width
    const height = options.stageEl.value.clientHeight || options.stageEl.value.getBoundingClientRect().height
    if (width > 0 && height > 0) {
      const dpr = options.resolveDpr
        ? options.resolveDpr()
        : Math.min((typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1, 2)
      renderer.resize(width, height, dpr)
    }
  }

  function drawFrame() {
    if (!renderer || !behavior) return
    options.onBeforeRender?.(renderer, behavior)
    renderer.render(behavior.values)
    options.onAfterRender?.(renderer, behavior)
  }

  function resolveStepOptions(reduced: boolean): MascotBehaviorStepOptions {
    if (options.stepOptions) {
      return options.stepOptions(reduced)
    }
    return {
      tracking: !reduced,
      trackingStrength: 1,
      physicsScale: 1,
      reducedMotion: reduced
    }
  }

  function scheduleNextTick() {
    if (!shouldAnimate()) return
    const now = performance.now()
    const fps = options.getTargetFps({
      now,
      lastInteractedAt,
      isBusy: Boolean(behavior?.isBusy)
    })
    const delay = 1000 / fps - (now - lastRenderAt)
    if (fps < idleThresholdFps && delay > 2) {
      idleTimer = setTimeout(() => {
        idleTimer = null
        if (shouldAnimate()) rafId = requestAnimationFrame(runFrame)
      }, delay)
    } else {
      rafId = requestAnimationFrame(runFrame)
    }
  }

  function runFrame(now: number) {
    rafId = 0
    if (!shouldAnimate() || !renderer || !behavior) return
    const reduced = isReducedMotion()

    if (reduced) {
      try {
        options.beforePhysicsStep?.(FIXED_STEP_SECONDS, true)
        behavior.step(FIXED_STEP_SECONDS, resolveStepOptions(true))
        drawFrame()
        lastRenderAt = now
      } catch {
        phase.value = 'fallback'
        stopLoop()
      }
      return
    }

    const dt = lastFrameTime ? Math.min(MAX_FRAME_DT_SECONDS, (now - lastFrameTime) / 1000) : FIXED_STEP_SECONDS
    lastFrameTime = now
    physicsAccumulator += dt

    try {
      options.beforePhysicsStep?.(dt, false)
      while (physicsAccumulator >= FIXED_STEP_SECONDS) {
        behavior.step(FIXED_STEP_SECONDS, resolveStepOptions(false))
        physicsAccumulator -= FIXED_STEP_SECONDS
      }
      const fps = options.getTargetFps({
        now,
        lastInteractedAt,
        isBusy: behavior.isBusy
      })
      const forceRender = options.shouldForceRender?.() ?? false
      if (forceRender || !lastRenderAt || now - lastRenderAt >= 1000 / fps - 1) {
        drawFrame()
        lastRenderAt = now
      }
      scheduleNextTick()
    } catch {
      phase.value = 'fallback'
      stopLoop()
    }
  }

  function wakeLoop() {
    if (!shouldAnimate()) return
    if (idleTimer) {
      clearTimeout(idleTimer)
      idleTimer = null
    }
    if (!rafId) rafId = requestAnimationFrame(runFrame)
  }

  function markInteracted(now = performance.now()) {
    lastInteractedAt = now
  }

  function setTarget(target: MascotPointerTarget) {
    if (behavior) {
      behavior.target = target
    }
  }

  function say(text: string, priority?: number): boolean {
    return behavior?.say(text, priority) ?? false
  }

  function gesture(name: MascotGesture) {
    behavior?.gesture(name)
  }

  function isLoadingOrReady(): boolean {
    return phase.value === 'loading' || phase.value === 'ready'
  }

  async function load() {
    if (disposed || isLoadingOrReady()) return
    await nextTick()
    const canvas = options.canvasEl.value
    if (!canvas || disposed || isLoadingOrReady()) return

    phase.value = 'loading'
    loadAbort?.abort()
    const abort = new AbortController()
    loadAbort = abort

    let pendingAssets: LoadedMascotAssets | null = null
    let pendingModel: CubismCoreModel | null = null
    let pendingRenderer: MascotWebGLRenderer | null = null

    try {
      const quality = window.matchMedia('(max-width: 768px)').matches ? 'low' : 'high'
      const [core, PlaybackCtor, assets] = await Promise.all([
        loadCubismCore(vendorBaseUrl),
        loadCubismPlayback(vendorBaseUrl),
        loadMascotAssets(new URL(manifestUrl, window.location.origin).href, { signal: abort.signal, quality })
      ])
      pendingAssets = assets
      if (disposed || abort.signal.aborted) {
        assets.release()
        pendingAssets = null
        return
      }

      const createdModel = new CubismCoreModel(core, assets.moc, assets.manifest.bounds)
      pendingModel = createdModel
      const createdRenderer = new MascotWebGLRenderer(
        canvas,
        createdModel,
        assets.images,
        assets.manifest.surfaces,
        options.rendererOptions
      )
      pendingRenderer = createdRenderer
      const playback = new PlaybackCtor({
        parameters: createdModel.parameters,
        motion: assets.motion,
        physics: assets.physics
      })
      const createdBehavior = new MascotBehaviorController(playback, createdModel.parameters)
      const reduced = isReducedMotion()
      for (let warm = 0; warm < WARMUP_STEPS; warm++) {
        createdBehavior.step(FIXED_STEP_SECONDS, { reducedMotion: reduced })
      }

      loadedAssets = assets
      coreModel = createdModel
      renderer = createdRenderer
      behavior = createdBehavior
      pendingAssets = null
      pendingModel = null
      pendingRenderer = null
      phase.value = 'ready'
      lastInteractedAt = performance.now()
      options.onReady?.({ renderer: createdRenderer, behavior: createdBehavior })

      await nextTick()
      if (disposed) return
      syncSize()
      drawFrame()
      if (!isReducedMotion()) {
        wakeLoop()
      }
    } catch {
      pendingRenderer?.dispose(true)
      pendingModel?.dispose()
      pendingAssets?.release()
      if (!disposed && !abort.signal.aborted) {
        phase.value = 'fallback'
      }
    }
  }

  function cancelScheduledResize() {
    if (resizeFrame) {
      cancelAnimationFrame(resizeFrame)
      resizeFrame = 0
    }
  }

  function handleWindowResize() {
    if (disposed || resizeFrame) return
    let ranSynchronously = false
    const frameId = requestAnimationFrame(() => {
      ranSynchronously = true
      resizeFrame = 0
      if (disposed) return
      syncSize()
      if (phase.value === 'ready') drawFrame()
    })
    if (!ranSynchronously) {
      resizeFrame = frameId
    }
  }

  function handleVisibilityChange() {
    if (document.hidden) {
      behavior?.stop()
      stopLoop()
    } else {
      wakeLoop()
    }
  }

  function dispose() {
    if (disposed) return
    disposed = true
    stopLoop()
    cancelScheduledResize()
    loadAbort?.abort()
    loadAbort = null
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', handleWindowResize)
    }
    renderer?.dispose(true)
    renderer = null
    coreModel?.dispose()
    coreModel = null
    loadedAssets?.release()
    loadedAssets = null
    behavior = null
  }

  watch(isReducedMotion, (reduced) => {
    if (phase.value !== 'ready') return
    if (reduced) {
      stopLoop()
    }
    wakeLoop()
  })

  onMounted(() => {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange)
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', handleWindowResize, { passive: true })
    }
  })

  onBeforeUnmount(() => {
    dispose()
  })

  return {
    phase,
    load,
    syncSize,
    drawFrame,
    wakeLoop,
    stopLoop,
    markInteracted,
    setTarget,
    say,
    gesture,
    getRenderer: () => renderer,
    getBehavior: () => behavior,
    isDisposed: () => disposed,
    dispose
  }
}
