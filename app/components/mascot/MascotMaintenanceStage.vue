<script setup lang="ts">
/**
 * 维护页专用看板娘「溯光」舞台。
 *
 * 复用站内 SG1 Live2D 渲染管线将「维护中」提示直接绘制于手持木牌，支持目光跟随与轻点互动；
 * 在 SSR 首帧或无 WebGL 环境下自动回退至同构静态立绘与木牌文案，保持零布局抖动。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { MascotGesture, MascotSignValue } from '../../features/mascot/engine/types'
import { useMascotPointerTracking } from '../../composables/mascot/useMascotPointerTracking'
import { useMascotRuntime } from '../../composables/mascot/useMascotRuntime'

const props = defineProps<{
  signTitle: string
  signSubtitle: string
  label: string
  bubbleText?: string | null
}>()

const emit = defineEmits<{ tap: [] }>()

const FALLBACK_IMAGE_URL = '/mascot/model/fallback.png'
const ACTIVE_FPS = 30
const IDLE_FPS = 12
const IDLE_AFTER_MS = 2500

const stageEl = ref<HTMLElement | null>(null)
const canvasEl = ref<HTMLCanvasElement | null>(null)
let resizeFrame = 0

const signValue = computed<MascotSignValue>(() => ({
  title: props.signTitle,
  subtitle: props.signSubtitle,
  action: null,
  progress: null
}))

const pointerTracking = useMascotPointerTracking({
  stageEl,
  enabled: () => runtime.phase.value === 'ready',
  invalidateOnScroll: true,
  onTarget(target) {
    if (!runtime.getBehavior()) return
    runtime.setTarget(target)
    runtime.markInteracted()
    runtime.wakeLoop()
  },
  onLeave() {
    runtime.setTarget({ x: 0, y: 0 })
  }
})
const reducedMotion = pointerTracking.reducedMotion

const runtime = useMascotRuntime({
  stageEl,
  canvasEl,
  reducedMotion,
  rendererOptions: { boundsFit: 'full' },
  resolveDpr: () => Math.max(2, Math.min(window.devicePixelRatio || 1, 2.5)),
  getTargetFps: ({ now, lastInteractedAt, isBusy }) => (
    !isBusy && (now - lastInteractedAt >= IDLE_AFTER_MS) ? IDLE_FPS : ACTIVE_FPS
  ),
  idleThresholdFps: 24,
  stepOptions: reduced => ({
    tracking: !reduced,
    trackingStrength: 0.85,
    physicsScale: 1,
    reducedMotion: reduced
  }),
  onBeforeRender(renderer) {
    renderer.setSignAlpha(1)
    renderer.setPeekHover(0)
    renderer.setSign(signValue.value, false)
  }
})
const phase = runtime.phase

function nudge(gesture: MascotGesture = 'nod') {
  runtime.markInteracted()
  runtime.gesture(gesture)
  runtime.wakeLoop()
}

defineExpose({ nudge })

function cancelScheduledResize() {
  if (resizeFrame) {
    cancelAnimationFrame(resizeFrame)
    resizeFrame = 0
  }
}

function handleResize() {
  if (runtime.isDisposed() || resizeFrame) return
  let ranSynchronously = false
  const frameId = requestAnimationFrame(() => {
    ranSynchronously = true
    resizeFrame = 0
    if (runtime.isDisposed()) return
    runtime.syncSize()
    if (phase.value === 'ready') runtime.drawFrame()
  })
  if (!ranSynchronously) {
    resizeFrame = frameId
  }
}

function handleTap() {
  nudge('greet')
  emit('tap')
}

watch(signValue, () => {
  if (phase.value === 'ready') {
    if (!reducedMotion.value) {
      runtime.drawFrame()
    }
    runtime.wakeLoop()
  }
})

onMounted(() => {
  window.addEventListener('resize', handleResize, { passive: true })
  void runtime.load()
})

onBeforeUnmount(() => {
  cancelScheduledResize()
  window.removeEventListener('resize', handleResize)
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
