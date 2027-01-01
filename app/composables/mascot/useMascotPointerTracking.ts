/**
 * 看板娘共享指针追踪 Composable：
 * - 仅在模型就绪、舞台可见且未启用减少动态效果时挂载全局 passive `pointermove` 监听；
 * - 缓存舞台边界矩形与视口尺寸，在尺寸变化、窗口缩放、过渡结束、收起切换、侧栏过渡及可选滚动时失效，避免指针移动期触发强制同步布局；
 * - 将高频 `pointermove` 事件合并到单个 `requestAnimationFrame` 内计算视线目标，并保留探头态 `+30°` 投影与触控指针过滤。
 */
import { computed, onBeforeUnmount, onMounted, ref, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import { useReducedMotion } from '../ui/useReducedMotion'

export interface MascotPointerTarget {
  x: number
  y: number
}

export interface MascotStageRect {
  left: number
  top: number
  width: number
  height: number
}

export interface UseMascotPointerTrackingOptions {
  stageEl: Ref<HTMLElement | null>
  enabled: MaybeRefOrGetter<boolean>
  peeking?: MaybeRefOrGetter<boolean>
  invalidateOnScroll?: boolean
  invalidateOnSidebarTransition?: boolean
  onTarget: (target: MascotPointerTarget) => void
  onLeave?: () => void
}

const PEEK_TILT_COS = Math.cos((30 * Math.PI) / 180)
const PEEK_TILT_SIN = Math.sin((30 * Math.PI) / 180)
const SIDEBAR_TRANSITION_END_EVENT = 'euframe:sidebar-transition-end'

function clampUnit(value: number): number {
  return Math.max(-1, Math.min(1, value))
}

export function computeMascotGazeTarget(
  clientX: number,
  clientY: number,
  rect: MascotStageRect,
  viewportWidth: number,
  viewportHeight: number,
  peeking: boolean
): MascotPointerTarget {
  const faceX = rect.left + rect.width * (peeking ? 0.62 : 0.5)
  const faceY = rect.top + rect.height * 0.38
  const rawX = (clientX - faceX) / Math.max(240, viewportWidth * 0.42)
  const rawY = (faceY - clientY) / Math.max(200, viewportHeight * 0.42)

  if (peeking) {
    // 左侧栏向右顺时针歪头 +30° 时将屏幕方向投影回模型局部正交轴，确保探头时视线精准跟随光标
    const localX = rawX * PEEK_TILT_COS - rawY * PEEK_TILT_SIN
    const localY = rawX * PEEK_TILT_SIN + rawY * PEEK_TILT_COS
    return {
      x: clampUnit(localX),
      y: clampUnit(localY)
    }
  }

  return {
    x: clampUnit(rawX),
    y: clampUnit(rawY)
  }
}

export function useMascotPointerTracking(options: UseMascotPointerTrackingOptions) {
  // 先注册 useReducedMotion，确保其 onMounted 钩子早于本 composable 的 mounted 标记同步偏好
  const reducedMotion = useReducedMotion()
  const mounted = ref(false)

  const isActive = computed(() =>
    mounted.value
    && Boolean(toValue(options.enabled))
    && !reducedMotion.value
    && typeof window !== 'undefined'
  )

  let listening = false
  let pendingRafId = 0
  let pendingPointer: { x: number, y: number } | null = null
  let cachedRect: MascotStageRect | null = null
  let viewportWidth = 0
  let viewportHeight = 0
  let resizeObserver: ResizeObserver | null = null
  let observedStage: HTMLElement | null = null

  function cancelPendingFrame() {
    if (pendingRafId && typeof window !== 'undefined') {
      window.cancelAnimationFrame(pendingRafId)
      pendingRafId = 0
    }
    pendingPointer = null
  }

  function invalidateRect() {
    cachedRect = null
  }

  function refreshRect(): MascotStageRect | null {
    if (typeof window === 'undefined') return null
    const el = options.stageEl.value
    if (!el) {
      cachedRect = null
      return null
    }
    const rect = el.getBoundingClientRect()
    viewportWidth = window.innerWidth
    viewportHeight = window.innerHeight
    if (!rect.width || !rect.height) {
      cachedRect = null
      return null
    }
    cachedRect = {
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height
    }
    return cachedRect
  }

  function flushPointer() {
    pendingRafId = 0
    if (!isActive.value || !pendingPointer) {
      pendingPointer = null
      return
    }
    const { x: clientX, y: clientY } = pendingPointer
    pendingPointer = null

    const rect = cachedRect ?? refreshRect()
    if (!rect || !rect.width || !rect.height) return

    const target = computeMascotGazeTarget(
      clientX,
      clientY,
      rect,
      viewportWidth || window.innerWidth,
      viewportHeight || window.innerHeight,
      Boolean(toValue(options.peeking))
    )
    options.onTarget(target)
  }

  function handlePointerMove(event: PointerEvent) {
    if (event.pointerType === 'touch') return
    pendingPointer = { x: event.clientX, y: event.clientY }
    if (!pendingRafId) {
      pendingRafId = window.requestAnimationFrame(flushPointer)
    }
  }

  function handlePointerLeave() {
    cancelPendingFrame()
    options.onLeave?.()
  }

  function handleStageTransitionEnd() {
    invalidateRect()
  }

  function detachStageObservers() {
    if (resizeObserver) {
      resizeObserver.disconnect()
      resizeObserver = null
    }
    if (observedStage) {
      observedStage.removeEventListener('transitionend', handleStageTransitionEnd)
      observedStage = null
    }
  }

  function attachStageObservers(el: HTMLElement | null) {
    detachStageObservers()
    if (!el || typeof window === 'undefined') return
    observedStage = el
    el.addEventListener('transitionend', handleStageTransitionEnd, { passive: true })
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        invalidateRect()
      })
      resizeObserver.observe(el)
    }
  }

  function attachListeners() {
    if (listening || typeof window === 'undefined') return
    listening = true
    window.addEventListener('pointermove', handlePointerMove, { passive: true })
    window.addEventListener('resize', invalidateRect, { passive: true })
    if (typeof document !== 'undefined') {
      document.addEventListener('pointerleave', handlePointerLeave)
    }
    if (options.invalidateOnScroll) {
      window.addEventListener('scroll', invalidateRect, { passive: true, capture: true })
    }
    if (options.invalidateOnSidebarTransition) {
      window.addEventListener(SIDEBAR_TRANSITION_END_EVENT, invalidateRect, { passive: true })
    }
    attachStageObservers(options.stageEl.value)
    refreshRect()
  }

  function detachListeners() {
    cancelPendingFrame()
    detachStageObservers()
    cachedRect = null
    if (!listening || typeof window === 'undefined') return
    listening = false
    window.removeEventListener('pointermove', handlePointerMove)
    window.removeEventListener('resize', invalidateRect)
    if (typeof document !== 'undefined') {
      document.removeEventListener('pointerleave', handlePointerLeave)
    }
    if (options.invalidateOnScroll) {
      window.removeEventListener('scroll', invalidateRect, { capture: true })
    }
    if (options.invalidateOnSidebarTransition) {
      window.removeEventListener(SIDEBAR_TRANSITION_END_EVENT, invalidateRect)
    }
  }

  watch(isActive, (active) => {
    if (active) {
      attachListeners()
    } else {
      detachListeners()
    }
  })

  watch(options.stageEl, (el) => {
    if (el === observedStage) return
    invalidateRect()
    if (listening) {
      attachStageObservers(el)
      refreshRect()
    }
  })

  if (options.peeking !== undefined) {
    watch(() => Boolean(toValue(options.peeking)), () => {
      invalidateRect()
    })
  }

  onMounted(() => {
    mounted.value = true
  })

  onBeforeUnmount(() => {
    mounted.value = false
    detachListeners()
  })

  return {
    isActive,
    reducedMotion,
    invalidateRect,
    refreshRect
  }
}
