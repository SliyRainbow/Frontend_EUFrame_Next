import { onBeforeUnmount, onMounted, watch, type Ref } from 'vue'

const APP_CONTENT_SELECTOR = '[data-testid="app-content"]'

export interface AppContentScrollSyncAttachContext {
  target: HTMLElement | null
  scroller: HTMLElement | null
  resizeObserver: ResizeObserver | null
}

export interface UseAppContentScrollSyncOptions {
  /**
   * 滚动或尺寸变化时的同步回调。
   * - `refreshGeometry === false`：rAF 合并后的常规滚动帧；
   * - `refreshGeometry === true`：挂载、节点重绑、窗口尺寸或 `ResizeObserver` 触发的几何重算。
   */
  onSync: (refreshGeometry: boolean) => void
  /** 绑定目标元素与主滚动容器之后、首次 `onSync(true)` 之前触发。 */
  onAttach?: (context: AppContentScrollSyncAttachContext) => void
  /** 解除绑定、重绑或卸载前触发，用于清理派生布局缓存。 */
  onDetach?: () => void
}

export interface UseAppContentScrollSyncReturn {
  getScroller: () => HTMLElement | null
  cancelScrollRaf: () => void
}

/**
 * 封装主滚动容器（`[data-testid="app-content"]`）的滚动 rAF 合并节流、`ResizeObserver` 监听与窗口 `resize` 生命周期。
 * 供 `useStickySidebar` 与 `useViewportPinnedBar` 等依赖主滚动容器几何状态的 UI 组合式函数复用。
 */
export function useAppContentScrollSync(
  targetRef: Readonly<Ref<HTMLElement | null>>,
  options: UseAppContentScrollSyncOptions
): UseAppContentScrollSyncReturn {
  let scroller: HTMLElement | null = null
  let resizeObserver: ResizeObserver | null = null
  let scrollRafId: number | null = null
  let pendingRefreshGeometry = false
  let mounted = false

  function cancelScrollRaf() {
    if (scrollRafId !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(scrollRafId)
    }
    scrollRafId = null
    pendingRefreshGeometry = false
  }

  function scheduleSync(refreshGeometry: boolean) {
    if (typeof window === 'undefined') return
    if (refreshGeometry) {
      pendingRefreshGeometry = true
    }
    if (typeof window.requestAnimationFrame !== 'function') {
      const shouldRefresh = pendingRefreshGeometry
      pendingRefreshGeometry = false
      options.onSync(shouldRefresh)
      return
    }
    if (scrollRafId !== null) return
    scrollRafId = window.requestAnimationFrame(() => {
      scrollRafId = null
      const shouldRefresh = pendingRefreshGeometry
      pendingRefreshGeometry = false
      options.onSync(shouldRefresh)
    })
  }

  function handleScroll() {
    scheduleSync(false)
  }

  function handleResize() {
    scheduleSync(true)
  }

  function detachBindings() {
    cancelScrollRaf()
    options.onDetach?.()
    scroller?.removeEventListener('scroll', handleScroll)
    scroller = null
    resizeObserver?.disconnect()
  }

  function attachBindings() {
    if (!mounted || typeof window === 'undefined') return
    detachBindings()
    const target = targetRef.value
    scroller = target?.closest<HTMLElement>(APP_CONTENT_SELECTOR) ?? null
    if (scroller) {
      scroller.addEventListener('scroll', handleScroll, { passive: true })
    }
    if (resizeObserver) {
      if (scroller) resizeObserver.observe(scroller)
      if (target) resizeObserver.observe(target)
    }
    options.onAttach?.({ target, scroller, resizeObserver })
    options.onSync(true)
  }

  function getScroller(): HTMLElement | null {
    if (scroller) return scroller
    if (!mounted) return null
    return targetRef.value?.closest<HTMLElement>(APP_CONTENT_SELECTOR) ?? null
  }

  watch(targetRef, () => {
    attachBindings()
  }, { flush: 'post' })

  onMounted(() => {
    if (typeof window === 'undefined') return
    mounted = true
    window.addEventListener('resize', handleResize, { passive: true })
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => scheduleSync(true))
    }
    attachBindings()
  })

  onBeforeUnmount(() => {
    mounted = false
    detachBindings()
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', handleResize)
    }
    resizeObserver = null
  })

  return {
    getScroller,
    cancelScrollRaf
  }
}
