import { onBeforeUnmount, toValue, watch, type MaybeRefOrGetter } from 'vue'

/**
 * Keeps multi-column CSS Grids in a per-column waterfall flow:
 * - Each card keeps its intrinsic height (`items-start`, never stretched to row max height).
 * - In column `c`, card `(r, c)` sits strictly `rowGap` below card `(r - 1, c)` via `translateY`,
 *   so expanding tags on one card only pushes down the cards below it in that same column.
 */
export function useWaterfallGrid(containerRef: MaybeRefOrGetter<HTMLElement | null>) {
  let activeContainer: HTMLElement | null = null
  let resizeObserver: ResizeObserver | null = null
  let mutationObserver: MutationObserver | null = null
  let rafId: number | null = null
  const observedChildren = new Set<HTMLElement>()

  function resetStyles(container: HTMLElement) {
    for (const child of Array.from(container.children)) {
      if (child instanceof HTMLElement && child.style.transform) {
        child.style.transform = ''
      }
    }
    if (container.style.marginBottom) {
      container.style.marginBottom = ''
    }
  }

  function syncObservedChildren(container: HTMLElement) {
    if (!resizeObserver) return
    const nextChildren = new Set<HTMLElement>()
    for (const child of Array.from(container.children)) {
      if (child instanceof HTMLElement) {
        nextChildren.add(child)
        if (!observedChildren.has(child)) {
          observedChildren.add(child)
          resizeObserver.observe(child)
        }
      }
    }
    for (const prev of observedChildren) {
      if (!nextChildren.has(prev)) {
        resizeObserver.unobserve(prev)
        observedChildren.delete(prev)
      }
    }
  }

  function relayout() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId)
      rafId = null
    }
    const container = activeContainer
    if (!container || typeof window === 'undefined') return
    syncObservedChildren(container)

    const style = window.getComputedStyle(container)
    if (style.display !== 'grid' || container.clientWidth <= 0) {
      resetStyles(container)
      return
    }

    const cols = style.gridTemplateColumns.trim().split(/\s+/).filter(Boolean).length
    const rowGap = Number.parseFloat(style.rowGap) || 0
    const visible: HTMLElement[] = []

    for (const child of Array.from(container.children)) {
      if (!(child instanceof HTMLElement)) continue
      if (window.getComputedStyle(child).display === 'none') {
        if (child.style.transform) child.style.transform = ''
        continue
      }
      visible.push(child)
    }

    if (cols <= 1 || visible.length <= cols) {
      for (const child of visible) {
        if (child.style.transform) child.style.transform = ''
      }
      if (container.style.marginBottom) container.style.marginBottom = ''
      return
    }

    const heights = visible.map(child => child.getBoundingClientRect().height || child.offsetHeight)
    if (heights.every(height => height <= 0)) return

    const colOffsets = new Array<number>(cols).fill(0)
    const colHeights = new Array<number>(cols).fill(0)
    const rowCount = Math.ceil(visible.length / cols)
    let naturalGridHeight = 0

    for (let r = 0; r < rowCount; r++) {
      const start = r * cols
      const end = Math.min(start + cols, visible.length)
      let rowMax = 0
      for (let i = start; i < end; i++) {
        if (heights[i]! > rowMax) rowMax = heights[i]!
      }
      for (let c = 0; c < end - start; c++) {
        const child = visible[start + c]!
        const h = heights[start + c]!
        const shift = Math.round(colOffsets[c]! * 100) / 100
        const nextTransform = Math.abs(shift) >= 0.5 ? `translateY(${shift}px)` : ''
        if (child.style.transform !== nextTransform) {
          child.style.transform = nextTransform
        }
        colOffsets[c]! += h - rowMax
        colHeights[c]! += (r > 0 ? rowGap : 0) + h
      }
      naturalGridHeight += (r > 0 ? rowGap : 0) + rowMax
    }

    const maxColHeight = Math.max(0, ...colHeights)
    const bottomDelta = Math.round((maxColHeight - naturalGridHeight) * 100) / 100
    const nextMarginBottom = bottomDelta <= -0.5 ? `${bottomDelta}px` : ''
    if (container.style.marginBottom !== nextMarginBottom) {
      container.style.marginBottom = nextMarginBottom
    }
  }

  function scheduleRelayout() {
    if (rafId !== null || typeof requestAnimationFrame === 'undefined') return
    rafId = requestAnimationFrame(() => {
      rafId = null
      relayout()
    })
  }

  function detach() {
    if (rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(rafId)
      rafId = null
    }
    resizeObserver?.disconnect()
    resizeObserver = null
    mutationObserver?.disconnect()
    mutationObserver = null
    observedChildren.clear()
    activeContainer = null
  }

  function attach(container: HTMLElement | null) {
    if (container === activeContainer) return
    detach()
    if (!container || typeof window === 'undefined') return
    activeContainer = container

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        relayout()
      })
      resizeObserver.observe(container)
      syncObservedChildren(container)
    }

    if (typeof MutationObserver !== 'undefined') {
      mutationObserver = new MutationObserver(() => {
        if (activeContainer) syncObservedChildren(activeContainer)
        scheduleRelayout()
      })
      mutationObserver.observe(container, { childList: true })
    }

    relayout()
  }

  watch(() => toValue(containerRef), next => attach(next), { immediate: true, flush: 'post' })
  onBeforeUnmount(detach)

  return { relayout, scheduleRelayout }
}
