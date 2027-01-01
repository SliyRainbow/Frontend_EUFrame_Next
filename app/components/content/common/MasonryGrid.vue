<script setup lang="ts" generic="T extends { id: string | number }">
/**
 * Responsive masonry using measured card heights and absolute positioning.
 * A shared ResizeObserver batches container-width and card-height changes into
 * one animation frame, including inline tag expansion. Layout is rebuilt in
 * item order; image aspect ratios reserve space before images load.
 */
import { nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import type { ComponentPublicInstance } from 'vue'
import { CONTENT_CARD_COLUMNS } from '../../../features/content/presentation/cardLayout'
import { prefersReducedMotion } from '../../../composables/ui/useReducedMotion'
import { getLoadedGsap, loadGsap } from '../../../utils/gsap'

interface CellLayout {
  top: number
  left: number
  width: number
  col: number
  primed: boolean
}

const props = withDefaults(defineProps<{
  items: T[]
  animated?: boolean
  /** 响应式列数：从大到小匹配，默认手机一列、宽屏最多五列。 */
  columnBreakpoints?: Array<{ minWidth: number, columns: number }>
  /** 列间距，px。默认 8（对齐 tailwind gap-2）。 */
  gap?: number
}>(), {
  animated: false,
  columnBreakpoints: () => CONTENT_CARD_COLUMNS,
  gap: 8
})

const emit = defineEmits<{
  /** 当前实例第一次完成有效布局：有宽度、cell 已测量、容器高度已写入且 cell 已 primed。 */
  (e: 'layout-ready'): void
}>()

const containerRef = ref<HTMLElement | null>(null)
const cellRefs = new Map<string, HTMLElement>()
const measuredHeights = new Map<string, number>()
const assignedCols = new Map<string, number>()
const layout = reactive<Record<string, CellLayout>>({})
const containerHeight = ref(0)
const initialLayoutReady = ref(false)
/**
 * 整体进入"无过渡"模式：容器宽度变化时翻 true，让老卡 jump 到新位置不带动画
 * （斜向滑动看起来像 bug）。jump 完成后下一帧翻回 false。
 */
const suppressTransition = ref(false)
const feedEntering = ref(false)
const activeCols = ref(1)

let resizeObserver: ResizeObserver | null = null
let rafId: number | null = null
let revealTargets: HTMLElement[] = []
let hasRevealed = false
let lastObservedWidth = 0
let lastWidth = 0
let lastCols = 0
let lastGap = props.gap
let layoutRun = 0
let pendingSidebarRelayout = false
let lastRealKeys: string[] = []

function isSidebarTransitioning(): boolean {
  return typeof document !== 'undefined' && document.documentElement.dataset.sidebarTransitioning === 'true'
}

function handleSidebarTransitionEnd() {
  if (!pendingSidebarRelayout && (containerRef.value?.clientWidth ?? 0) === lastWidth) return
  pendingSidebarRelayout = false
  layoutRun++
  scheduleRelayout()
}

function key(id: string | number): string { return String(id) }

function pickColumns(width: number): number {
  for (const bp of props.columnBreakpoints) {
    if (width >= bp.minWidth) return bp.columns
  }
  return 1
}

async function revealInitialItems() {
  if (!props.animated || hasRevealed) return
  await nextTick()

  const container = containerRef.value
  if (!container) return

  const cells = Array.from(container.querySelectorAll<HTMLElement>('[data-masonry-cell]'))
  if (!cells.length) return

  hasRevealed = true
  revealTargets = cells
  feedEntering.value = true

  if (prefersReducedMotion()) {
    feedEntering.value = false
    return
  }

  let gsap = getLoadedGsap()
  if (!gsap) {
    try {
      gsap = await loadGsap()
    } catch {
      feedEntering.value = false
      return
    }
  }
  gsap.fromTo(cells, { autoAlpha: 0, y: 14 }, {
    autoAlpha: 1,
    y: 0,
    duration: 0.42,
    stagger: 0.035,
    ease: 'power3.out',
    onComplete: () => {
      feedEntering.value = false
      requestAnimationFrame(() => {
        gsap.set(cells, { clearProps: 'opacity,transform,visibility' })
      })
    }
  })
}

function setCellRef(id: string | number, el: Element | ComponentPublicInstance | null) {
  const k = key(id)
  const previous = cellRefs.get(k)
  if (previous === el) return
  if (previous) resizeObserver?.unobserve(previous)
  measuredHeights.delete(k)
  if (el instanceof HTMLElement) {
    cellRefs.set(k, el)
    resizeObserver?.observe(el)
  } else cellRefs.delete(k)
}

function handleResize(entries: ResizeObserverEntry[]) {
  if (isSidebarTransitioning()) {
    pendingSidebarRelayout = true
    return
  }
  const width = containerRef.value?.clientWidth ?? 0
  let changed = Math.abs(width - lastObservedWidth) >= 0.5
  lastObservedWidth = width
  for (const entry of entries) {
    const { target } = entry
    if (!(target instanceof HTMLElement)) continue
    const id = target.dataset.masonryCell
    if (id === undefined || cellRefs.get(id) !== target) continue
    const boxHeight = entry.borderBoxSize?.[0]?.blockSize
    const height = (boxHeight && boxHeight > 0) ? boxHeight : (target.offsetHeight || target.getBoundingClientRect().height)
    const previous = measuredHeights.get(id)
    if (previous === undefined || Math.abs(height - previous) >= 1) {
      measuredHeights.set(id, height)
      changed = true
    }
  }
  if (!changed) return
  // 宽度或卡片高度改变时作废旧布局；同一帧内的通知合并处理。
  layoutRun++
  scheduleRelayout()
}

function relayout() {
  const container = containerRef.value
  if (!container) return
  const width = container.clientWidth
  if (width <= 0) return
  lastObservedWidth = width
  const run = ++layoutRun
  const cols = pickColumns(width)
  activeCols.value = cols
  const colWidth = (width - props.gap * (cols - 1)) / cols
  const isColsChanged = cols !== lastCols
  const isGapChanged = props.gap !== lastGap
  const isResize = width !== lastWidth || isColsChanged
  if (isColsChanged) {
    assignedCols.clear()
  }
  if (isResize) {
    lastWidth = width
    lastCols = cols
    measuredHeights.clear()
    suppressTransition.value = true
  }
  if (isGapChanged) {
    lastGap = props.gap
    measuredHeights.clear()
  }

  // Phase 1：把当前 props.items 的 entry 全部 ensure 到 layout 字典里。
  // 老 entry 只更新 width；新 entry 创建 primed=false 走淡入；不在 items 里的
  // 老 entry GC 掉（防止"骨架卸载后位置残留"）。
  const seenKeys = new Set<string>()
  const newKeys = new Set<string>()
  for (const item of props.items) {
    const k = key(item.id)
    const existing = layout[k]
    if (existing) {
      existing.width = colWidth
      // 上一轮可能在 priming 前被 items 更新打断；新 pass 需要接手把它 prime。
      if (!existing.primed) newKeys.add(k)
    } else {
      layout[k] = { top: 0, left: 0, width: colWidth, col: 0, primed: false }
      newKeys.add(k)
    }
    seenKeys.add(k)
  }
  const currentRealKeys: string[] = []
  for (const item of props.items) {
    const k = key(item.id)
    if (!k.includes('_skel_')) currentRealKeys.push(k)
  }
  const isPrefixExtension = lastRealKeys.every((prevKey, index) => currentRealKeys[index] === prevKey)
  lastRealKeys = currentRealKeys

  for (const k of Object.keys(layout)) {
    if (!seenKeys.has(k)) {
      delete layout[k]
      const element = cellRefs.get(k)
      if (element) resizeObserver?.unobserve(element)
      cellRefs.delete(k)
      measuredHeights.delete(k)
      assignedCols.delete(k)
    }
  }
  if (!isPrefixExtension) {
    assignedCols.clear()
  }

  // Phase 2：等 Vue 把 width 刷到 DOM，复用 ResizeObserver 维护的 measuredHeights，
  // 仅对新增/未缓存 cell 或全量重测场景读取真实 offsetHeight。
  nextTick(() => {
    if (run !== layoutRun) return
    const containerEl = containerRef.value
    if (!containerEl) return

    const forceFullMeasure = !initialLayoutReady.value || isResize || isGapChanged || resizeObserver === null
    const heights = new Array(cols).fill(0)
    const placed = new Set<string>()
    let allCellsMeasured = seenKeys.size > 0
    for (const item of props.items) {
      const k = key(item.id)
      if (placed.has(k)) {
        if (import.meta.dev) console.warn(`[MasonryGrid] duplicate id "${k}" in items, skipping`)
        continue
      }
      const entry = layout[k]
      const el = cellRefs.get(k)
      if (!entry || !el) {
        allCellsMeasured = false
        continue
      }
      const cached = measuredHeights.get(k)
      let cellHeight: number
      if (!forceFullMeasure && !newKeys.has(k) && cached !== undefined && cached > 0) {
        cellHeight = cached
      } else {
        cellHeight = el.offsetHeight || el.getBoundingClientRect().height
        measuredHeights.set(k, cellHeight)
      }
      if (cellHeight <= 0) {
        allCellsMeasured = false
        continue
      }
      let targetCol = assignedCols.get(k)
      if (targetCol === undefined || targetCol >= cols) {
        targetCol = 0
        for (let i = 1; i < cols; i++) {
          if (heights[i] < heights[targetCol]) targetCol = i
        }
        assignedCols.set(k, targetCol)
      }
      entry.col = targetCol
      entry.top = heights[targetCol]
      entry.left = targetCol * (colWidth + props.gap)
      heights[targetCol] = entry.top + cellHeight + props.gap
      placed.add(k)
    }

    // 即使尚有 cell 没测到，也先把本轮可计算的容器高度写回；ready 只会在全部
    // 唯一 cell 都测量成功且高度非零时发出。首帧极端时序下下一帧会自动重试。
    containerHeight.value = placed.size > 0 ? Math.max(0, ...heights) - props.gap : 0

    // 等浏览器把"新 cell 在终点位置上首帧"画完，下一个 rAF 再翻 primed=true
    // 装上 transition——否则首次设 top/left 会被当成"从 0,0 滑到 (top,left)"。
    requestAnimationFrame(async () => {
      if (run !== layoutRun) return
      for (const k of newKeys) {
        const cell = layout[k]
        if (cell && !cell.primed) cell.primed = true
      }
      // 如果上一轮 resize pass 在 priming 前被 items 更新打断，suppressTransition
      // 仍可能为 true；当前有效 pass 一并负责释放，避免永久停在无过渡模式。
      if (isResize || suppressTransition.value) {
        requestAnimationFrame(() => {
          if (run === layoutRun) suppressTransition.value = false
        })
      }

      // ready 必须晚于 primed 的 DOM flush；父级收到事件后可直接揭开瀑布流，
      // 不会看见 width:0 / opacity:0 的中间帧。每个组件实例只发一次，后续 resize、
      // loadMore 仍照常 relayout，但不会反复触发首屏骨架状态机。
      await nextTick()
      if (run !== layoutRun || initialLayoutReady.value) return
      const allCellsPrimed = [...seenKeys].every(k => layout[k]?.primed)
      if (allCellsMeasured && placed.size === seenKeys.size && containerHeight.value > 0 && allCellsPrimed) {
        initialLayoutReady.value = true
        emit('layout-ready')
        void revealInitialItems()
      } else if (!allCellsMeasured) {
        scheduleRelayout()
      }
    })
  })
}

function scheduleRelayout() {
  if (rafId !== null) return
  rafId = requestAnimationFrame(() => {
    rafId = null
    relayout()
  })
}

onMounted(async () => {
  if (typeof window !== 'undefined') {
    window.addEventListener('euframe:sidebar-transition-end', handleSidebarTransitionEnd)
  }
  await nextTick()
  const container = containerRef.value
  if (!container) return
  if (typeof ResizeObserver !== 'undefined') {
    // 共用一个观察器，响应容器宽度及卡片展开/收起造成的高度变化。
    resizeObserver = new ResizeObserver(handleResize)
    resizeObserver.observe(container)
    cellRefs.forEach(element => resizeObserver?.observe(element))
  }
  relayout()
})

watch(() => props.items, async () => {
  // 立即让正在 nextTick / rAF 阶段的旧 pass 失效；等新 DOM 刷完再重排。
  layoutRun++
  await nextTick()
  scheduleRelayout()
}, { deep: false })

// 列数或间距在运行期改变（用户主题列数、视口断点切换间距）时，即使容器宽度未变也立即重排
watch(
  () => `${props.gap}|${props.columnBreakpoints.map(bp => `${bp.minWidth}:${bp.columns}`).join(',')}`,
  () => {
    layoutRun++
    scheduleRelayout()
  }
)

onBeforeUnmount(() => {
  layoutRun++
  if (typeof window !== 'undefined') {
    window.removeEventListener('euframe:sidebar-transition-end', handleSidebarTransitionEnd)
  }
  resizeObserver?.disconnect()
  cellRefs.clear()
  measuredHeights.clear()
  assignedCols.clear()
  lastRealKeys = []
  if (rafId !== null) cancelAnimationFrame(rafId)
  const gsap = getLoadedGsap()
  if (revealTargets.length && gsap) {
    gsap.killTweensOf(revealTargets)
    gsap.set(revealTargets, { clearProps: 'opacity,transform,visibility' })
  }
})

defineExpose({ relayout })
</script>

<template>
  <div
    ref="containerRef"
    data-testid="masonry-grid"
    :data-layout-ready="String(initialLayoutReady)"
    class="relative w-full"
    :class="[
      suppressTransition ? 'is-suppress-transition' : '',
      feedEntering ? 'masonry-feed-entering' : ''
    ]"
    :style="{
      'height': containerHeight + 'px',
      '--masonry-cols': String(activeCols),
      '--masonry-gap': gap + 'px'
    }"
  >
    <TransitionGroup name="masonry-cell">
      <div
        v-for="(item, idx) in items"
        :key="item.id"
        :ref="el => setCellRef(item.id, el)"
        :data-masonry-cell="String(item.id)"
        class="masonry-cell absolute"
        :class="layout[String(item.id)]?.primed ? 'is-primed' : ''"
        :style="{
          'top': (layout[String(item.id)]?.top ?? 0) + 'px',
          'left': (layout[String(item.id)]?.left ?? 0) + 'px',
          'width': (layout[String(item.id)]?.width ?? 0) + 'px',
          '--cell-col': String(layout[String(item.id)]?.col ?? 0)
        }"
      >
        <slot :item="item" :index="idx" />
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
/* opacity 过渡常驻 base 类——
   - 新 cell 挂载：opacity 0 → primed 翻 true → opacity 1，自然淡入
   - cell 卸载（loadMore 骨架被替换）：TransitionGroup 加 leave-to → opacity 0，原位淡出 */
.masonry-cell {
  opacity: 0;
  contain: layout style;
  transition: opacity 280ms cubic-bezier(0.32, 0.72, 0, 1);
}
.masonry-cell.is-primed {
  opacity: 1;
}
.masonry-feed-entering .masonry-cell.is-primed {
  opacity: 0;
  transition: none !important;
}
/* TransitionGroup 默认会在挂载瞬间注入 .masonry-cell-enter-from/enter-to 类驱动一次
   "0 → 1"过渡。这跟我们的两阶段方案冲突：新 cell 必须先无声渲到终点位置（top/left 写入），
   下一帧 primed 翻 true 才开始淡入。enter 阶段直接用 opacity:0 让 TransitionGroup 这次
   过渡变成"0 → 0"无效过渡，淡入交还给 is-primed 控制。 */
.masonry-cell-enter-from,
.masonry-cell-enter-active,
.masonry-cell-enter-to {
  opacity: 0;
}
/* 双类选择器：把特异度抬到 0,2,0 与 .masonry-cell.is-primed 持平，靠源码顺序覆盖。
   单类 .masonry-cell-leave-to (0,1,0) 会被 .is-primed 的 opacity:1 压住、骨架瞬切。 */
.masonry-cell.masonry-cell-leave-to {
  opacity: 0;
}
/* 全量重排进行中：禁止任何过渡，让所有 cell 立即 jump 到新位置——
   斜向滑动看起来像 bug，对齐浏览器原生 reflow 体感。 */
.is-suppress-transition .masonry-cell {
  transition: none !important;
}
</style>
