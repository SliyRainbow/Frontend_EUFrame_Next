import { onBeforeUnmount, readonly, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'

interface CarouselSwipeOptions {
  enabled: MaybeRefOrGetter<boolean>
  onSwipe: (direction: -1 | 1) => void
}

/** 横向触摸切换；纵向滚动、缩放和控件点击交由浏览器处理。 */
export function useCarouselSwipe(options: CarouselSwipeOptions) {
  const interacting = ref(false)
  let gesture: { id: number, x: number, y: number, element: HTMLElement, horizontal: boolean } | undefined
  let suppressClickUntil = 0

  function cancel() {
    const previous = gesture
    gesture = undefined
    interacting.value = false
    if (previous?.element.hasPointerCapture?.(previous.id)) previous.element.releasePointerCapture(previous.id)
  }

  function onPointerDown(event: PointerEvent) {
    suppressClickUntil = 0
    if (event.isPrimary === false) { cancel(); return }
    if (!toValue(options.enabled) || event.pointerType === 'mouse' || gesture) return
    if ((event.target as Element).closest('button, input, select, textarea, [contenteditable="true"], [data-carousel-swipe-ignore]')) return
    const active = document.activeElement
    if (active instanceof HTMLElement && active.closest('.ui-carousel-controls')
      && (event.currentTarget as HTMLElement).closest('[aria-roledescription]')?.contains(active)) active.blur()
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, element: event.currentTarget as HTMLElement, horizontal: false }
    interacting.value = true
  }

  function onPointerMove(event: PointerEvent) {
    if (!gesture || event.pointerId !== gesture.id) return
    const dx = Math.abs(event.clientX - gesture.x)
    const dy = Math.abs(event.clientY - gesture.y)
    if (!gesture.horizontal && dy > 12 && dy > dx) { cancel(); return }
    if (!gesture.horizontal && dx > 40 && dx > dy) {
      gesture.horizontal = true
      gesture.element.setPointerCapture?.(event.pointerId)
    }
  }

  function onPointerUp(event: PointerEvent) {
    if (!gesture || event.pointerId !== gesture.id) return
    const dx = event.clientX - gesture.x
    const dy = event.clientY - gesture.y
    const horizontal = gesture.horizontal || (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy))
    cancel()
    if (!horizontal || !toValue(options.enabled)) return
    // 只拦截本次滑动产生的兼容点击；下一次触摸和键盘激活可正常执行。
    suppressClickUntil = Date.now() + 500
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) options.onSwipe(dx < 0 ? 1 : -1)
  }

  function onClick(event: MouseEvent) {
    if (event.detail > 0 && Date.now() < suppressClickUntil) {
      suppressClickUntil = 0
      event.preventDefault()
      event.stopPropagation()
    }
  }

  function onLostPointerCapture(event: PointerEvent) {
    if (gesture && event.target === gesture.element && event.pointerId === gesture.id) cancel()
  }

  watch(() => toValue(options.enabled), (enabled) => { if (!enabled) cancel() })
  onBeforeUnmount(cancel)

  return {
    interacting: readonly(interacting),
    handlers: {
      onPointerdown: onPointerDown,
      onPointermove: onPointerMove,
      onPointerup: onPointerUp,
      onPointercancel: cancel,
      onLostpointercapture: onLostPointerCapture,
      onClickCapture: onClick
    }
  }
}
