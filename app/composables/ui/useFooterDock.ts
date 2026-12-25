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
  let frame = 0
  let anchor = 0

  provide(footerTargetKey, computed(() => mobile.value ? actions.value : null))

  function reveal() {
    hidden.value = false
    anchor = content.value?.scrollTop ?? 0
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
    if (!frame) frame = window.requestAnimationFrame(updateScroll)
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Tab') reveal()
  }

  onMounted(() => {
    media = window.matchMedia('(max-width: 1023px)')
    resize()
    media.addEventListener('change', resize)
    window.addEventListener('keydown', onKeydown)
    content.value?.addEventListener('scroll', onScroll, { passive: true })
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measure)
      if (dock.value) observer.observe(dock.value)
    }
    if (typeof MutationObserver !== 'undefined' && actions.value) {
      actionsObserver = new MutationObserver(measure)
      actionsObserver.observe(actions.value, { childList: true })
    }
  })
  watch(() => route.fullPath, reveal)
  onBeforeUnmount(() => {
    media?.removeEventListener('change', resize)
    window.removeEventListener('keydown', onKeydown)
    content.value?.removeEventListener('scroll', onScroll)
    observer?.disconnect()
    actionsObserver?.disconnect()
    if (frame) window.cancelAnimationFrame(frame)
  })

  return { mobile, hasActions, hidden, height, reveal }
}

export function useFooterActionsTarget() {
  return inject(footerTargetKey, ref<HTMLElement | null>(null))
}
