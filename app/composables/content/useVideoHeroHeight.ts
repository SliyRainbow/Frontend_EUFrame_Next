import { ref, toValue, watch, type MaybeRefOrGetter } from 'vue'

/** 使用右侧卡片收起标签后的列高，为视频 Hero 提供独立的桌面高度。 */
export function useVideoHeroHeight(containerRef: MaybeRefOrGetter<HTMLElement | null>) {
  const height = ref<number>()

  watch(() => toValue(containerRef), (container, _, onCleanup) => {
    height.value = undefined
    if (!container || typeof window === 'undefined') return
    const grid = container

    let frameId: number | null = null
    const observed = new Set<Element>()

    function measure() {
      const layout = window.getComputedStyle(grid)
      if (layout.display !== 'grid' || grid.getBoundingClientRect().width <= 0) {
        height.value = undefined
        return
      }
      const cells = Array.from(grid.children).filter((cell): cell is HTMLElement => cell instanceof HTMLElement)
      // 空状态和错误状态跨越整行，沿用占位尺寸，避免缩小已显示的主封面。
      if (!cells.length || cells.some(cell => window.getComputedStyle(cell).gridColumnEnd.startsWith('span'))) {
        height.value = undefined
        return
      }
      const columns = layout.gridTemplateColumns.trim().split(/\s+/).filter(Boolean).length
      const gap = Number.parseFloat(layout.rowGap) || 0
      const columnHeights = new Array<number>(columns).fill(0)
      cells.forEach((cell, index) => {
        let cellHeight = cell.getBoundingClientRect().height
        const expandedTags = cell.querySelector<HTMLElement>('.content-card-tags[data-expanded="true"]')
        const toggle = expandedTags?.querySelector('button')
        if (expandedTags && toggle) {
          // 展开按钮与收起状态的标签均为单行，扣除标签换行增加的高度。
          cellHeight -= expandedTags.getBoundingClientRect().height - toggle.getBoundingClientRect().height
        }
        columnHeights[index % columns]! += cellHeight + (index >= columns ? gap : 0)
      })
      const nextHeight = Math.max(0, ...columnHeights)
      height.value = nextHeight > 0 ? Math.round(nextHeight * 100) / 100 : undefined
    }

    function scheduleMeasure() {
      if (frameId !== null) return
      frameId = requestAnimationFrame(() => {
        frameId = null
        measure()
      })
    }

    const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(scheduleMeasure)
    function syncChildren() {
      const current = new Set<Element>(grid.children)
      for (const previous of observed) {
        if (!current.has(previous)) {
          resizeObserver?.unobserve(previous)
          observed.delete(previous)
        }
      }
      for (const cell of current) {
        if (!observed.has(cell)) {
          resizeObserver?.observe(cell)
          observed.add(cell)
        }
      }
    }

    const mutationObserver = typeof MutationObserver === 'undefined' ? null : new MutationObserver(() => {
      syncChildren()
      scheduleMeasure()
    })
    resizeObserver?.observe(grid)
    syncChildren()
    mutationObserver?.observe(grid, { childList: true })
    measure()
    onCleanup(() => {
      resizeObserver?.disconnect()
      mutationObserver?.disconnect()
      if (frameId !== null) cancelAnimationFrame(frameId)
    })
  }, { immediate: true, flush: 'post' })

  return height
}
