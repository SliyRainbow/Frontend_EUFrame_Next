<script setup lang="ts">
/**
 * 通过 IntersectionObserver 请求加载下一页。
 *
 * 父级提供分页与加载状态，冷却期防止重复触发；加载插槽用于与正文一致的骨架，观察器仅在浏览器挂载后启用。
 */
import { onBeforeUnmount, ref, useSlots, watch } from 'vue'
import { useI18n } from '#imports'

const props = withDefaults(defineProps<{
  hasMore: boolean
  loadingMore?: boolean
  /** 提前多少像素触发，默认 200px */
  rootMarginPx?: number
  /** 触发后忽略后续 intersection 的窗口，默认 800ms */
  cooldownMs?: number
  /**
   * 父组件自行在列表容器内联渲染追加骨架时设为 `true`：
   * 哨兵仅负责滚动触发与末尾提示，不渲染内联加载占位，避免切断外层多列或瀑布流容器上下文。
   */
  silentLoading?: boolean
  /**
   * 为 `false` 时暂停自动翻页并渲染显式「继续加载」入口，用于限制单次连续无限滚动累积的 DOM 规模。
   */
  autoLoad?: boolean
  /** 设为 `true` 时以 `app-content` 滚动容器作为观察根使 `rootMarginPx` 直接外扩容器视口（适用于首页长瀑布流提前预取）。 */
  useScrollRoot?: boolean
  loadMoreTestId?: string
}>(), {
  loadingMore: false,
  rootMarginPx: 200,
  cooldownMs: 800,
  silentLoading: false,
  autoLoad: true,
  useScrollRoot: false,
  loadMoreTestId: 'infinite-scroll-load-more'
})

const emit = defineEmits<{
  (e: 'load-more'): void
  (e: 'continue'): void
}>()

const { t } = useI18n()
const slots = useSlots()
const hasLoadingSlot = !!slots.loading

const sentinelRef = ref<HTMLElement | null>(null)
let observer: IntersectionObserver | null = null
let cooldown = false
let cooldownTimer: ReturnType<typeof setTimeout> | undefined
// 触发门闩：仅当哨兵离开过观察视口（含 rootMargin）后才允许再次触发下一页请求，
// 防止新内容插入后哨兵仍停留在观察区内时引发连续循环请求。
let armed = true
// 批次锁定标记：发出 load-more 事件后置为 true，直至父组件 loadingMore 完成 true -> false 周期后解锁，
// 避免数据回填与骨架卸载引发的布局位移误重置 armed 状态。
let awaitingFinish = false
// 记录最近一次 IntersectionObserver 相交状态；当本批加载完成且哨兵已移出观察区时立即恢复 armed，
// 确保用户下一次滚动触底即可正常触发分页。
let lastIntersecting = false

function requestNextPage() {
  if (!props.autoLoad || !lastIntersecting || !armed || awaitingFinish || cooldown || props.loadingMore || !props.hasMore) return
  armed = false
  awaitingFinish = true
  cooldown = true
  cooldownTimer = setTimeout(() => {
    cooldownTimer = undefined
    cooldown = false
    // A deliberate leave/re-entry during the cooldown must not be lost.
    // `armed` still prevents loading repeatedly while the sentinel stays put.
    requestNextPage()
  }, props.cooldownMs)
  emit('load-more')
}

function setupObserver() {
  if (typeof window === 'undefined') return
  if (!sentinelRef.value) return
  if (!props.autoLoad) return
  if (typeof IntersectionObserver === 'undefined') return
  teardownObserver()
  armed = true
  awaitingFinish = false
  lastIntersecting = false
  const scrollRoot = props.useScrollRoot
    ? (sentinelRef.value.closest<HTMLElement>('[data-testid="app-content"]') ?? null)
    : undefined
  observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      lastIntersecting = entry.isIntersecting
      if (!entry.isIntersecting) {
        // 仅在当前批次已完成加载后允许重新武装触发门闩，忽略数据回填期间的瞬态位移。
        if (!awaitingFinish) armed = true
        continue
      }
      requestNextPage()
    }
  }, {
    ...(scrollRoot !== undefined ? { root: scrollRoot } : {}),
    rootMargin: `${props.rootMarginPx}px 0px`
  })
  observer.observe(sentinelRef.value)
}

function teardownObserver() {
  observer?.disconnect()
  observer = null
  if (cooldownTimer !== undefined) clearTimeout(cooldownTimer)
  cooldownTimer = undefined
  cooldown = false
}

watch(sentinelRef, (el) => {
  if (el) setupObserver()
  else teardownObserver()
})

// 窗口上限解除（或重新设上）时切换观察状态，不必重建组件。
watch(() => props.autoLoad, (enabled) => {
  if (enabled) setupObserver()
  else teardownObserver()
})

// 监听父组件 loadingMore 完成完整加载周期（true -> false）：
// 解除 awaitingFinish 锁定；若加载完成后哨兵已位于观察区外则同步恢复 armed，若仍在观察区内则按门闩条件评估续载。
watch(() => props.loadingMore, (now, prev) => {
  if (prev && !now) {
    awaitingFinish = false
    if (!lastIntersecting) armed = true
    requestNextPage()
  }
})

onBeforeUnmount(teardownObserver)
</script>

<template>
  <div data-testid="infinite-scroll-sentinel-root">
    <template v-if="hasMore">
      <div
        ref="sentinelRef"
        data-testid="infinite-scroll-sentinel"
        aria-hidden="true"
        class="h-px w-full"
      />
      <div v-if="autoLoad && !loadingMore" class="mt-4 flex justify-center py-2">
        <button type="button" :data-testid="loadMoreTestId" class="ui-action ui-action--tonal" @click="emit('load-more')">
          {{ t('common.continueLoading') }}
        </button>
      </div>
      <!-- 已到自动加载窗口上限：内容仍可达，但要用户显式继续 -->
      <div
        v-if="!autoLoad && !loadingMore"
        data-testid="infinite-scroll-continue"
        class="mt-4 flex flex-col items-center gap-1 py-2 text-sm text-[var(--md-sys-color-on-surface-variant)]"
      >
        <button
          type="button"
          class="font-semibold text-[var(--md-sys-color-primary)]"
          @click="emit('continue')"
        >
          {{ t('common.continueLoading') }}
        </button>
        <span class="text-xs">{{ t('common.autoLoadPaused') }}</span>
      </div>
      <!-- 父组件提供 #loading 插槽且未启用 silentLoading 时，仅在实际加载期间挂载分页骨架占位 -->
      <div
        v-if="!silentLoading && loadingMore && hasLoadingSlot"
        data-testid="infinite-scroll-loading-skeleton"
        class="mt-4"
      >
        <slot name="loading" />
      </div>
      <!-- 未提供 #loading 插槽时的默认加载指示器 -->
      <div
        v-else-if="!silentLoading && loadingMore"
        data-testid="infinite-scroll-loading"
        class="mt-4 flex items-center justify-center gap-2 py-2 text-sm text-[var(--md-sys-color-on-surface-variant)]"
      >
        <UIcon name="i-lucide-loader-2" class="size-4 animate-spin" />
        <span>{{ t('common.loadingMore') }}</span>
      </div>
    </template>
    <div
      v-else
      data-testid="infinite-scroll-end"
      class="mt-4 flex justify-center py-2 text-xs text-[var(--md-sys-color-on-surface-variant)]"
    >
      <slot name="end">
        {{ t('common.noMoreContent') }}
      </slot>
    </div>
  </div>
</template>
