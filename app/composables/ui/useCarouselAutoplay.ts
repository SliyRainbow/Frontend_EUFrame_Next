import { computed, onBeforeUnmount, onMounted, readonly, shallowRef, watch } from 'vue'
import { prefersReducedMotion, useReducedMotion } from './useReducedMotion'

export interface CarouselAutoplayProgress {
  durationMs: number
  elapsedMs: number
  running: boolean
  revision: number
}

interface CarouselAutoplayOptions {
  intervalMs: number
  enabled: () => boolean
  paused: () => boolean
  onAdvance: () => void
}

/** 判断焦点是否已离开当前容器（移出到外部节点、非节点目标或窗口外）。 */
export function hasFocusLeftContainer(event: FocusEvent): boolean {
  const container = event.currentTarget
  const nextTarget = event.relatedTarget
  return !(container instanceof HTMLElement && nextTarget instanceof Node && container.contains(nextTarget))
}

/** 轮播悬停与键盘焦点暂停状态，统一鼠标悬停、可见焦点和容器失焦语义。 */
export function useCarouselInteractionPause() {
  const hovered = shallowRef(false)
  const focused = shallowRef(false)
  const interactionPaused = computed(() => hovered.value || focused.value)

  function onPointerEnter(event: PointerEvent) {
    hovered.value = event.pointerType === 'mouse'
  }

  function onPointerLeave() {
    hovered.value = false
  }

  function onPointerDownCapture(event: PointerEvent) {
    focused.value = false
    hovered.value = event.pointerType === 'mouse' && hovered.value
  }

  function onFocusIn(event: FocusEvent) {
    focused.value = event.target instanceof Element && event.target.matches(':focus-visible')
  }

  function onKeyDownCapture() {
    focused.value = true
  }

  function onFocusOut(event: FocusEvent) {
    if (hasFocusLeftContainer(event)) focused.value = false
  }

  return {
    hovered: readonly(hovered),
    focused: readonly(focused),
    interactionPaused,
    interactionHandlers: {
      onPointerenter: onPointerEnter,
      onPointerleave: onPointerLeave,
      onPointerdownCapture: onPointerDownCapture,
      onFocusin: onFocusIn,
      onKeydownCapture: onKeyDownCapture,
      onFocusout: onFocusOut
    }
  }
}

/** 轮播与装饰性进度共用时钟，暂停期间保留已经经过的展示时间。 */
export function useCarouselAutoplay(options: CarouselAutoplayOptions) {
  const progress = shallowRef<CarouselAutoplayProgress>({ durationMs: options.intervalMs, elapsedMs: 0, running: false, revision: 0 })
  const userPaused = shallowRef(false)
  const reducedMotion = useReducedMotion()
  let timer: ReturnType<typeof setTimeout> | undefined
  let startedAt: number | undefined
  let elapsedMs = 0
  let mounted = false

  function stop() {
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
    if (startedAt !== undefined) elapsedMs = Math.min(options.intervalMs, elapsedMs + Math.max(0, performance.now() - startedAt))
    startedAt = undefined
  }

  function sync() {
    stop()
    const enabled = options.enabled() && !reducedMotion.value && !prefersReducedMotion()
    if (!enabled) elapsedMs = 0
    const running = mounted && enabled && !options.paused() && !userPaused.value && !document.hidden
    progress.value = { durationMs: options.intervalMs, elapsedMs, running, revision: progress.value.revision + 1 }
    if (!running) return
    startedAt = performance.now()
    timer = setTimeout(() => {
      timer = undefined
      startedAt = undefined
      elapsedMs = 0
      options.onAdvance()
      if (timer === undefined) sync()
    }, options.intervalMs - elapsedMs)
  }

  function reset() {
    stop()
    elapsedMs = 0
    sync()
  }

  function togglePause() {
    userPaused.value = !userPaused.value
  }

  watch([options.enabled, options.paused, userPaused, reducedMotion], sync, { flush: 'sync' })
  onMounted(() => {
    mounted = true
    document.addEventListener('visibilitychange', sync)
    sync()
  })
  onBeforeUnmount(() => {
    mounted = false
    stop()
    document.removeEventListener('visibilitychange', sync)
  })

  return { progress, reset, userPaused: readonly(userPaused), togglePause }
}
