<script setup lang="ts">
/**
 * 维护页专用看板娘「溯光」舞台。
 *
 * 复用站内 SG1 Live2D 渲染管线将「维护中」提示直接绘制于手持木牌，支持目光跟随与轻点互动；
 * 在 SSR 首帧或无 WebGL 环境下自动回退至同构静态立绘与木牌文案，保持零布局抖动。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { loadMascotAssets } from '../../features/mascot/engine/assets'
import { MascotBehaviorController } from '../../features/mascot/engine/behavior'
import { CubismCoreModel, loadCubismCore, loadCubismPlayback } from '../../features/mascot/engine/cubism-core'
import type { LoadedMascotAssets, MascotGesture, MascotPhase, MascotSignValue } from '../../features/mascot/engine/types'
import { MascotWebGLRenderer } from '../../features/mascot/engine/webgl-renderer'

const props = defineProps<{
  signTitle: string
  signSubtitle: string
  label: string
  bubbleText?: string | null
}>()

const emit = defineEmits<{ tap: [] }>()

const MANIFEST_URL = '/mascot/model/manifest.json'
const FALLBACK_IMAGE_URL = '/mascot/model/fallback.png'
const ACTIVE_FPS = 30
const IDLE_FPS = 12
const IDLE_AFTER_MS = 2500

const stageEl = ref<HTMLElement | null>(null)
const canvasEl = ref<HTMLCanvasElement | null>(null)
const phase = ref<MascotPhase>('idle')

const signValue = computed<MascotSignValue>(() => ({
  title: props.signTitle,
  subtitle: props.signSubtitle,
  action: null,
  progress: null
}))

let loadedAssets: LoadedMascotAssets | null = null
let coreModel: CubismCoreModel | null = null
let renderer: MascotWebGLRenderer | null = null
let behavior: MascotBehaviorController | null = null
let loadAbort: AbortController | null = null
let rafId = 0
let idleTimer: ReturnType<typeof setTimeout> | null = null
let lastFrameTime = 0
let physicsAccumulator = 0
let lastRenderAt = 0
let lastInteractedAt = 0
let disposed = false

function prefersReducedMotion(): boolean {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

function shouldAnimate(): boolean {
  return !disposed && phase.value === 'ready' && typeof document !== 'undefined' && !document.hidden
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
  if (!renderer || !stageEl.value) return
  const width = stageEl.value.clientWidth || stageEl.value.getBoundingClientRect().width
  const height = stageEl.value.clientHeight || stageEl.value.getBoundingClientRect().height
  if (width > 0 && height > 0) {
    const dpr = Math.max(2, Math.min(window.devicePixelRatio || 1, 2.5))
    renderer.resize(width, height, dpr)
  }
}

function drawFrame() {
  if (!renderer || !behavior) return
  renderer.setSignAlpha(1)
  renderer.setPeekHover(0)
  renderer.setSign(signValue.value, false)
  renderer.render(behavior.values)
}

function scheduleNext() {
  if (!shouldAnimate()) return
  const idle = !behavior?.isBusy && (performance.now() - lastInteractedAt >= IDLE_AFTER_MS)
  const fps = idle ? IDLE_FPS : ACTIVE_FPS
  const delay = 1000 / fps - (performance.now() - lastRenderAt)
  if (fps < 24 && delay > 2) {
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
  const reduced = prefersReducedMotion()
  const dt = lastFrameTime ? Math.min(0.12, (now - lastFrameTime) / 1000) : 1 / 60
  lastFrameTime = now
  physicsAccumulator += dt

  try {
    while (physicsAccumulator >= 1 / 60) {
      behavior.step(1 / 60, {
        tracking: true,
        trackingStrength: 0.85,
        physicsScale: 1,
        reducedMotion: reduced
      })
      physicsAccumulator -= 1 / 60
    }
    const idle = !behavior.isBusy && (now - lastInteractedAt >= IDLE_AFTER_MS)
    const fps = idle ? IDLE_FPS : ACTIVE_FPS
    if (!lastRenderAt || now - lastRenderAt >= 1000 / fps - 1) {
      drawFrame()
      lastRenderAt = now
    }
    if (!reduced) scheduleNext()
  } catch {
    phase.value = 'fallback'
    stopLoop()
  }
}

function wakeLoop() {
  if (!shouldAnimate()) return
  if (prefersReducedMotion()) {
    behavior?.step(1 / 60, { reducedMotion: true })
    drawFrame()
    return
  }
  if (idleTimer) {
    clearTimeout(idleTimer)
    idleTimer = null
  }
  if (!rafId) rafId = requestAnimationFrame(runFrame)
}

function nudge(gesture: MascotGesture = 'nod') {
  lastInteractedAt = performance.now()
  behavior?.gesture(gesture)
  wakeLoop()
}

defineExpose({ nudge })

async function loadModel() {
  if (disposed || phase.value === 'loading' || phase.value === 'ready') return
  await nextTick()
  const canvas = canvasEl.value
  if (!canvas || disposed) return

  phase.value = 'loading'
  loadAbort?.abort()
  const abort = new AbortController()
  loadAbort = abort

  try {
    const quality = window.matchMedia('(max-width: 768px)').matches ? 'low' : 'high'
    const [core, PlaybackCtor, assets] = await Promise.all([
      loadCubismCore('/mascot/vendor/'),
      loadCubismPlayback('/mascot/vendor/'),
      loadMascotAssets(new URL(MANIFEST_URL, window.location.origin).href, { signal: abort.signal, quality })
    ])
    if (disposed || abort.signal.aborted) {
      assets.release()
      return
    }

    const model = new CubismCoreModel(core, assets.moc, assets.manifest.bounds)
    const glRenderer = new MascotWebGLRenderer(canvas, model, assets.images, assets.manifest.surfaces, {
      boundsFit: 'full'
    })
    const playback = new PlaybackCtor({
      parameters: model.parameters,
      motion: assets.motion,
      physics: assets.physics
    })
    const ctrl = new MascotBehaviorController(playback, model.parameters)
    const reduced = prefersReducedMotion()
    for (let warm = 0; warm < 24; warm++) {
      ctrl.step(1 / 60, { reducedMotion: reduced })
    }

    loadedAssets = assets
    coreModel = model
    renderer = glRenderer
    behavior = ctrl
    phase.value = 'ready'
    lastInteractedAt = performance.now()

    await nextTick()
    syncSize()
    drawFrame()
    wakeLoop()
  } catch {
    if (!disposed && !abort.signal.aborted) {
      phase.value = 'fallback'
    }
  }
}

function handlePointerMove(event: PointerEvent) {
  if (!behavior || event.pointerType === 'touch' || !stageEl.value) return
  const rect = stageEl.value.getBoundingClientRect()
  if (!rect.width || !rect.height) return
  const faceX = rect.left + rect.width * 0.5
  const faceY = rect.top + rect.height * 0.38
  behavior.target = {
    x: Math.max(-1, Math.min(1, (event.clientX - faceX) / Math.max(240, window.innerWidth * 0.42))),
    y: Math.max(-1, Math.min(1, (faceY - event.clientY) / Math.max(200, window.innerHeight * 0.42)))
  }
  lastInteractedAt = performance.now()
  wakeLoop()
}

function handlePointerLeave() {
  if (behavior) behavior.target = { x: 0, y: 0 }
}

function handleResize() {
  syncSize()
  if (phase.value === 'ready') drawFrame()
}

function handleVisibilityChange() {
  if (document.hidden) {
    behavior?.stop()
    stopLoop()
  } else {
    wakeLoop()
  }
}

function handleTap() {
  nudge('greet')
  emit('tap')
}

watch(signValue, () => {
  if (phase.value === 'ready') {
    drawFrame()
    wakeLoop()
  }
})

onMounted(() => {
  window.addEventListener('pointermove', handlePointerMove, { passive: true })
  window.addEventListener('resize', handleResize)
  document.addEventListener('pointerleave', handlePointerLeave)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  void loadModel()
})

onBeforeUnmount(() => {
  disposed = true
  stopLoop()
  loadAbort?.abort()
  window.removeEventListener('pointermove', handlePointerMove)
  window.removeEventListener('resize', handleResize)
  document.removeEventListener('pointerleave', handlePointerLeave)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  renderer?.dispose(true)
  renderer = null
  coreModel?.dispose()
  coreModel = null
  loadedAssets?.release()
  loadedAssets = null
  behavior = null
})
</script>

<template>
  <div class="relative inline-flex flex-col items-center select-none">
    <!-- 轻点反馈气泡：绝对定位在帽顶上方，弹出与消失不引发布局位移 -->
    <Transition name="maint-bubble">
      <div
        v-if="bubbleText"
        data-testid="maintenance-mascot-bubble"
        role="status"
        aria-live="polite"
        class="pointer-events-none absolute bottom-[calc(100%+0.25rem)] z-20 w-max max-w-[16rem] rounded-full bg-[var(--md-sys-color-secondary-container)] px-3.5 py-1.5 text-xs font-medium text-[var(--md-sys-color-on-secondary-container)]"
      >
        {{ bubbleText }}
      </div>
    </Transition>

    <button
      ref="stageEl"
      type="button"
      data-testid="maintenance-mascot-stage"
      :aria-label="label"
      class="relative z-10 h-[15.5rem] w-[13.25rem] cursor-pointer border-0 bg-transparent p-0 focus-visible:rounded-2xl focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] sm:h-[17rem] sm:w-[14.5rem]"
      @click="handleTap"
    >
      <!-- SSR 首帧与无 WebGL 回退：完整展示静态立绘并补齐一字肩白上衣衬底 -->
      <div v-show="phase !== 'ready'" class="relative size-full">
        <div
          aria-hidden="true"
          class="pointer-events-none absolute bottom-[24%] left-[35%] right-[33%] top-[61%] rounded-full bg-[#f6f3fa]"
        />
        <img
          :src="FALLBACK_IMAGE_URL"
          :alt="label"
          decoding="async"
          class="relative z-10 block size-full scale-[1.04] object-contain"
        >
        <div
          aria-hidden="true"
          class="pointer-events-none absolute inset-x-0 bottom-[14%] z-20 flex flex-col items-center justify-center -rotate-[5deg]"
        >
          <span class="text-[13px] font-bold leading-tight tracking-tight text-[#342244]">{{ signTitle }}</span>
          <span class="mt-0.5 text-[10px] font-semibold leading-tight text-[#4a365d]">{{ signSubtitle }}</span>
        </div>
      </div>

      <canvas
        v-show="phase === 'ready'"
        ref="canvasEl"
        aria-hidden="true"
        class="block size-full"
      />
    </button>
  </div>
</template>

<style scoped>
.maint-bubble-enter-active,
.maint-bubble-leave-active {
  transition: opacity 180ms ease, transform 220ms cubic-bezier(0.22, 1, 0.36, 1);
}
.maint-bubble-enter-from,
.maint-bubble-leave-to {
  opacity: 0;
  transform: translateY(0.375rem) scale(0.96);
}
</style>
