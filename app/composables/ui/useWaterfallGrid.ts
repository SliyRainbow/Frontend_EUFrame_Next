import { onBeforeUnmount, toValue, watch, type MaybeRefOrGetter } from 'vue'

/**
 * Keeps multi-column CSS Grids in a per-column waterfall flow:
 * - Each card keeps its intrinsic height (`items-start`, never stretched to row max height).
 * - In column `c`, card `(r, c)` sits strictly `rowGap` below card `(r - 1, c)` via `translateY`,
 *   so expanding tags on one card only pushes down the cards below it in that same column.
 * - Caches measured card heights and grid metrics so incremental image resize callbacks avoid
 *   repeated O(N) `getComputedStyle` and `getBoundingClientRect` forced synchronous reflows.
 */
export function useWaterfallGrid(containerRef: MaybeRefOrGetter<HTMLElement | null>) {
  let activeContainer: HTMLElement | null = null
  let resizeObserver: ResizeObserver | null = null
  let mutationObserver: MutationObserver | null = null
  let rafId: number | null = null
  let structureDirty = true
  let cachedCols = 0
  let cachedRowGap = 0
  let cachedGridActive = false
  let lastContainerWidth = 0
  let pendingSidebarRelayout = false
  const observedChildren = new Set<HTMLElement>()
  const cachedHeights = new WeakMap<HTMLElement, number>()
  const hiddenChildren = new WeakSet<HTMLElement>()

  function isSidebarTransitioning(): boolean {
    return typeof document !== 'undefined' && document.documentElement.dataset.sidebarTransitioning === 'true'
  }

  function handleSidebarTransitionEnd() {
    if (!pendingSidebarRelayout) return
    pendingSidebarRelayout = false
    scheduleRelayout()
  }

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

  function measureChildHeight(child: HTMLElement): number {
    return child.getBoundingClientRect().height || child.offsetHeight
  }

  function applyColumnOffsets(container: HTMLElement) {
    if (!cachedGridActive) {
      resetStyles(container)
      return
    }

    const cols = cachedCols
    const rowGap = cachedRowGap
    const visible: HTMLElement[] = []

    for (const child of Array.from(container.children)) {
      if (!(child instanceof HTMLElement)) continue
      if (hiddenChildren.has(child)) {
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

    const heights = visible.map(child => {
      const known = cachedHeights.get(child)
      if (known !== undefined) return known
      const measured = measureChildHeight(child)
      cachedHeights.set(child, measured)
      return measured
    })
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

  function relayout() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId)
      rafId = null
    }
    const container = activeContainer
    if (!container || typeof window === 'undefined') return
    if (container.childElementCount !== observedChildren.size) {
      syncObservedChildren(container)
    }

    const style = window.getComputedStyle(container)
    if (style.display !== 'grid' || container.clientWidth <= 0) {
      cachedGridActive = false
      structureDirty = false
      resetStyles(container)
      return
    }

    cachedGridActive = true
    lastContainerWidth = container.clientWidth
    cachedCols = style.gridTemplateColumns.trim().split(/\s+/).filter(Boolean).length
    cachedRowGap = Number.parseFloat(style.rowGap) || 0

    for (const child of Array.from(container.children)) {
      if (!(child instanceof HTMLElement)) continue
      if (window.getComputedStyle(child).display === 'none') {
        hiddenChildren.add(child)
        cachedHeights.delete(child)
      } else {
        hiddenChildren.delete(child)
        cachedHeights.set(child, measureChildHeight(child))
      }
    }

    structureDirty = false
    applyColumnOffsets(container)
  }

  function handleResizeEntries(entries: ResizeObserverEntry[]) {
    const container = activeContainer
    if (!container || typeof window === 'undefined') return
    if (isSidebarTransitioning()) {
      pendingSidebarRelayout = true
      return
    }
    if (structureDirty || entries.length === 0) {
      relayout()
      return
    }
    const containerEntry = entries.find(entry => entry.target === container)
    if (containerEntry) {
      const nextWidth = containerEntry.contentRect?.width || container.clientWidth
      const nextCols = window.getComputedStyle(container).gridTemplateColumns.trim().split(/\s+/).filter(Boolean).length
      if (Math.abs(nextWidth - lastContainerWidth) >= 0.5 || nextCols !== cachedCols) {
        relayout()
        return
      }
      if (entries.length === 1) return
    }

    let changed = false
    for (const entry of entries) {
      if (!(entry.target instanceof HTMLElement)) continue
      const target = entry.target
      const entryHeight = entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect?.height ?? measureChildHeight(target)
      if (entryHeight <= 0 && window.getComputedStyle(target).display === 'none') {
        if (!hiddenChildren.has(target)) {
          hiddenChildren.add(target)
          cachedHeights.delete(target)
          changed = true
        }
        continue
      }
      if (hiddenChildren.delete(target)) {
        changed = true
      }
      const nextHeight = entryHeight > 0 ? entryHeight : measureChildHeight(target)
      const previousHeight = cachedHeights.get(target)
      if (previousHeight === undefined || Math.abs(previousHeight - nextHeight) >= 0.5) {
        cachedHeights.set(target, nextHeight)
        changed = true
      }
    }

    if (changed) {
      applyColumnOffsets(container)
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
    if (typeof window !== 'undefined') {
      window.removeEventListener('euframe:sidebar-transition-end', handleSidebarTransitionEnd)
    }
    pendingSidebarRelayout = false
    resizeObserver?.disconnect()
    resizeObserver = null
    mutationObserver?.disconnect()
    mutationObserver = null
    observedChildren.clear()
    structureDirty = true
    cachedGridActive = false
    activeContainer = null
  }

  function attach(container: HTMLElement | null) {
    if (container === activeContainer) return
    detach()
    if (!container || typeof window === 'undefined') return
    activeContainer = container
    structureDirty = true

    if (typeof window !== 'undefined') {
      window.addEventListener('euframe:sidebar-transition-end', handleSidebarTransitionEnd)
    }
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver((entries) => {
        handleResizeEntries(entries)
      })
      resizeObserver.observe(container)
      syncObservedChildren(container)
    }

    if (typeof MutationObserver !== 'undefined') {
      mutationObserver = new MutationObserver(() => {
        structureDirty = true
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
