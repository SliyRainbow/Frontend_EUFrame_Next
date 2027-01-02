import { computed, inject, onBeforeUnmount, onMounted, provide, ref, watch, type InjectionKey, type Ref } from 'vue'
import { useRoute } from '#imports'

const footerTargetKey: InjectionKey<Readonly<Ref<HTMLElement | null>>> = Symbol('footer-actions-target')

/** 页面操作移入当前外壳的移动页脚；每个外壳持有自己的目标和滚动状态。 */
export function provideFooterDock(
  content: Readonly<Ref<HTMLElement | null>>,
  dock: Readonly<Ref<HTMLElement | null>>,
  actions: Readonly<Ref<HTMLElement | null>>
) {
  const mobile = ref(false)
  const hidden = ref(false)
  const height = ref(0)
  const hasActions = ref(false)
  const route = useRoute()
  let media: MediaQueryList | undefined
  let observer: ResizeObserver | undefined
  let actionsObserver: MutationObserver | undefined
  let observedActionsTarget: HTMLElement | null = null
  let scrollTarget: HTMLElement | null = null
  let mounted = false
  let activeListenersAttached = false
  let frame = 0
  let anchor = 0

  provide(footerTargetKey, computed(() => mobile.value ? actions.value : null))

  function cancelPendingFrame() {
    if (!frame) return
    window.cancelAnimationFrame(frame)
    frame = 0
  }

  function reveal() {
    hidden.value = false
    if (mobile.value && hasActions.value) {
      anchor = content.value?.scrollTop ?? 0
    }
  }

  function measure() {
    hasActions.value = Boolean(actions.value && actions.value.childElementCount > 0)
    height.value = dock.value?.offsetHeight ?? 0
  }

  function resize() {
    mobile.value = media?.matches ?? false
    reveal()
    measure()
  }

  function updateScroll() {
    frame = 0
    const element = content.value
    if (!mobile.value || !element) return
    if (!hasActions.value) {
      if (hidden.value) hidden.value = false
      return
    }
    const top = Math.max(0, element.scrollTop)
    const atEdge = top <= 24 || top + element.clientHeight >= element.scrollHeight - 2
    const focused = dock.value?.contains(document.activeElement) && document.activeElement?.matches(':focus-visible')
    if (atEdge || focused) {
      reveal()
    } else if (Math.abs(top - anchor) >= 12) {
      hidden.value = top > anchor
      anchor = top
    }
  }

  function onScroll() {
    if (!mobile.value || !hasActions.value) return
    if (!frame) frame = window.requestAnimationFrame(updateScroll)
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Tab') reveal()
  }

  function syncActionsObserver() {
    const target = mounted && mobile.value ? actions.value : null
    if (target === observedActionsTarget && (target === null || actionsObserver)) return
    actionsObserver?.disconnect()
    actionsObserver = undefined
    observedActionsTarget = null
    if (target && typeof MutationObserver !== 'undefined') {
      actionsObserver = new MutationObserver(measure)
      actionsObserver.observe(target, { childList: true })
      observedActionsTarget = target
    }
  }

  function syncActiveListeners() {
    const active = mounted && mobile.value && hasActions.value
    if (active) {
      if (activeListenersAttached) return
      window.addEventListener('keydown', onKeydown)
      scrollTarget = content.value
      scrollTarget?.addEventListener('scroll', onScroll, { passive: true })
      if (typeof ResizeObserver !== 'undefined' && dock.value) {
        observer = new ResizeObserver(measure)
        observer.observe(dock.value)
      }
      anchor = content.value?.scrollTop ?? 0
      activeListenersAttached = true
      return
    }
    if (activeListenersAttached) {
      window.removeEventListener('keydown', onKeydown)
      scrollTarget?.removeEventListener('scroll', onScroll)
      scrollTarget = null
      observer?.disconnect()
      observer = undefined
      activeListenersAttached = false
    }
    cancelPendingFrame()
    hidden.value = false
  }

  watch([mobile, actions], syncActionsObserver, { flush: 'sync' })
  watch([mobile, hasActions], syncActiveListeners, { flush: 'sync' })
  watch(() => route.fullPath, reveal)

  onMounted(() => {
    mounted = true
    media = typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 1023px)')
      : undefined
    resize()
    syncActionsObserver()
    syncActiveListeners()
    media?.addEventListener('change', resize)
  })
  onBeforeUnmount(() => {
    mounted = false
    media?.removeEventListener('change', resize)
    syncActionsObserver()
    syncActiveListeners()
  })

  return { mobile, hasActions, hidden, height, reveal }
}

export function useFooterActionsTarget() {
  return inject(footerTargetKey, ref<HTMLElement | null>(null))
}
