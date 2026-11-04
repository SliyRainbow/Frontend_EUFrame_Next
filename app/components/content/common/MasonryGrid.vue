<script setup lang="ts" generic="T extends { id: string | number }">
/**
 * JS 驱动的 absolute 定位瀑布流（Pinterest / 小红书 / B站风格）。
 *
 * 算法：每次 relayout 全量重算所有 cell 的 top/left。
 *   - 容器宽度 → 列数（响应式断点）→ 单列宽度 = (W - gap*(cols-1)) / cols
 *   - 按 props.items 顺序遍历，每张卡 append 到当前最矮列底部
 *   - 卡片高度 = el.offsetHeight，要求消费方在 thumb 容器上设 aspect-ratio
 *     占位，保证图片加载前后高度不变——这条前提不成立的话整个瀑布流会抖。
 *
 * 为什么不做"老卡锁死、只追加新卡"的增量优化：
 *   - 既然卡片高度稳定（aspect-ratio 占位），全量重算下老卡得到的 top/left 跟
 *     之前完全一样，DOM 不会重排，视觉上零抖动
 *   - 增量算法需要跨调用维护 colHeights、从 left 反推 colIdx、防止"骨架卡卸载
 *     后留下幽灵高度"……每一条都是脆弱点。loadMore + mock 注入 + 路由切换
 *     回来这种组合下踩坑代价太高
 *   - 全量算法 O(n) 一遍，n=200 张卡也是亚毫秒级，不存在性能问题
 *
 * 动画：
 *   - 新加入 cell：opacity 0 → 1 淡入，top/left 直接落终点位
 *   - 容器宽度变化导致老卡换列：直接 jump（suppressTransition 期间禁用过渡）
 *
 * 卡片高度要求：
 *   消费方需要在 thumb 容器上设占位 aspect-ratio（aspect-video / aspect-square 等），
 *   保证图片加载前后 cell 高度不变——这是 always-rebuild 模式下"老卡视觉不抖"的前提。
 */
import { nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { gsap } from 'gsap'
import type { ComponentPublicInstance } from 'vue'

interface CellLayout {
  top: number
  left: number
  width: number
  primed: boolean
}

const props = withDefaults(defineProps<{
  items: T[]
  animated?: boolean
  /** 响应式列数：从大到小匹配，命中即停。默认对齐首页瀑布流 (默认 2 列，xl 4 列)。 */
  columnBreakpoints?: Array<{ minWidth: number; columns: number }>
  /** 列间距，px。默认 8（对齐 tailwind gap-2）。 */
  gap?: number
}>(), {
  animated: false,
  columnBreakpoints: () => [
    { minWidth: 1280, columns: 4 },
    { minWidth: 0, columns: 2 }
  ],
  gap: 8
})

const emit = defineEmits<{
  /** 当前实例第一次完成有效布局：有宽度、cell 已测量、容器高度已写入且 cell 已 primed。 */
  (e: 'layout-ready'): void
}>()

const containerRef = ref<HTMLElement | null>(null)
const cellRefs = new Map<string, HTMLElement>()
const layout = reactive<Record<string, CellLayout>>({})
const containerHeight = ref(0)
const initialLayoutReady = ref(false)
/**
 * 整体进入"无过渡"模式：容器宽度变化时翻 true，让老卡 jump 到新位置不带动画
 * （斜向滑动看起来像 bug）。jump 完成后下一帧翻回 false。
 */
const suppressTransition = ref(false)
const feedEntering = ref(false)

let containerObserver: ResizeObserver | null = null
let rafId: number | null = null
let revealTargets: HTMLElement[] = []
let hasRevealed = false
let lastObservedWidth = 0
let lastWidth = 0
let lastCols = 0
let layoutRun = 0

function key(id: string | number): string { return String(id) }

function pickColumns(width: number): number {
  for (const bp of props.columnBreakpoints) {
    if (width >= bp.minWidth) return bp.columns
  }
  return 2
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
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
  if (el instanceof HTMLElement) cellRefs.set(k, el)
  else cellRefs.delete(k)
}

function handleContainerResize() {
  const width = containerRef.value?.clientWidth ?? 0
  if (width === lastObservedWidth) return
  lastObservedWidth = width
  // ResizeObserver 可能在旧 pass 的 nextTick / rAF 阶段回调。宽度一旦确实变化，
  // 立即让旧 pass 失效，再把新宽度合并到唯一一个待执行的布局帧。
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
  const colWidth = (width - props.gap * (cols - 1)) / cols
  const isResize = width !== lastWidth || cols !== lastCols
  if (isResize) {
    lastWidth = width
    lastCols = cols
    suppressTransition.value = true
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
      layout[k] = { top: 0, left: 0, width: colWidth, primed: false }
      newKeys.add(k)
    }
    seenKeys.add(k)
  }
  for (const k of Object.keys(layout)) {
    if (!seenKeys.has(k)) {
      delete layout[k]
      cellRefs.delete(k)
    }
  }

  // Phase 2：等 Vue 把 width 刷到 DOM，再按真实 offsetHeight 全量重算所有 cell。
  // 老卡如果高度没变（aspect-ratio 占位生效），重算结果跟上次一致 → DOM 不抖。
  nextTick(() => {
    if (run !== layoutRun) return
    if (!containerRef.value) return

    const heights = new Array(cols).fill(0)
    const placed = new Set<string>()
    let allCellsMeasured = seenKeys.size > 0
    for (const item of props.items) {
      const k = key(item.id)
      // 防御重复 id：v-for 用 :key=item.id 时 DOM 上只渲染一份，但循环遍历会把
      // 同一张卡的高度累加两次到 colHeights → 那一列虚增 → 后续卡全填别列 → 大空白。
      // 命中重复时直接跳过，留 console.warn 给调用方排查数据源。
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
      const cellHeight = el.offsetHeight || el.getBoundingClientRect().height
      if (cellHeight <= 0) {
        allCellsMeasured = false
        continue
      }
      let shortest = 0
      for (let i = 1; i < cols; i++) {
        if (heights[i] < heights[shortest]) shortest = i
      }
      entry.top = heights[shortest]
      entry.left = shortest * (colWidth + props.gap)
      heights[shortest] = entry.top + cellHeight + props.gap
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
  await nextTick()
  const container = containerRef.value
  if (!container) return
  if (typeof ResizeObserver !== 'undefined') {
    // 只观察容器宽度变化（侧栏开合 / 窗口 resize / 断点切换）。
    // 不观察 cell——卡片本身用 aspect-ratio 占位锁住高度，避免图片加载导致抖动。
    containerObserver = new ResizeObserver(handleContainerResize)
    containerObserver.observe(container)
  }
  relayout()
})

watch(() => props.items, async () => {
  // 立即让正在 nextTick / rAF 阶段的旧 pass 失效；等新 DOM 刷完再重排。
  layoutRun++
  await nextTick()
  scheduleRelayout()
}, { deep: false })

// 列数可以在用着时变（用户主题里改每行几列）：容器宽度没变，ResizeObserver 不会提醒，这里自己重排
watch(() => props.columnBreakpoints.map(bp => `${bp.minWidth}:${bp.columns}`).join(','), () => {
  layoutRun++
  scheduleRelayout()
})

onBeforeUnmount(() => {
  layoutRun++
  containerObserver?.disconnect()
  cellRefs.clear()
  if (rafId !== null) cancelAnimationFrame(rafId)
  if (revealTargets.length) {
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
    :style="{ height: containerHeight + 'px' }"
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
          top: (layout[String(item.id)]?.top ?? 0) + 'px',
          left: (layout[String(item.id)]?.left ?? 0) + 'px',
          width: (layout[String(item.id)]?.width ?? 0) + 'px'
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
