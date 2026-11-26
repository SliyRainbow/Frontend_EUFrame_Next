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
   * 父组件自己渲染 loading 占位时设 true：
   * 哨兵只承担"触发 + end 文案"职责，不再渲染默认指示器（连 #loading slot 都不渲染）。
   *
   * 用例：首页 columns-* 瀑布流——骨架必须与真实卡片在同一个 columns 容器里
   * 作为兄弟节点存在，masonry 才会无缝续到最矮列底下。哨兵渲染在自己的 div
   * 里会切断 columns 上下文，造成"参差底 → 整片骨架"的明显空缝。
   */
  silentLoading?: boolean
  /**
   * false 时停止自动翻页，改渲染显式"继续加载"按钮。
   * 用于列表已累积到窗口上限的场景：继续无限滚动会让 DOM 与内存无界增长，
   * 但内容不能因此不可达，所以把决定权交回用户。
   */
  autoLoad?: boolean
  loadMoreTestId?: string
}>(), {
  loadingMore: false,
  rootMarginPx: 200,
  cooldownMs: 800,
  silentLoading: false,
  autoLoad: true,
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
// "弹药"：只有哨兵从视口"离开过"才允许下一次触发。
// 防止"触底→加载→新内容把哨兵下推但仍在 rootMargin 200px 内→observer 因布局抖动
// 重发 callback→再次触发"的死循环。这条规则对齐 B站 / Twitter：用户必须主动再
// 滚一段距离让哨兵滚出视口，才能再次触发下一页加载。
let armed = true
// "等待本批加载完成"：emit 后翻 true，直到 loadingMore 真的 true→false 才落回 false。
// 关键：触底后 emit → 父组件加载 → 数据回填 + skeleton 卸载 + 新卡插入瀑布流，
// 这一连串布局抖动会让哨兵被挤出视口又挤回来。如果只用 armed 这一个 gate，
// 期间的 isIntersecting=false 会把 armed 重置成 true，然后立刻又触发一次——
// 死循环。awaitingFinish=true 期间任何 isIntersecting=false 都不重新装填，
// 只有等 loadingMore 走完整周期才解锁。
let awaitingFinish = false
// observer 最近一次报告的相交状态。用于 loadingMore 走完时补一个 re-arm：
// 加载期间新内容把哨兵推出了视口，但那次 isIntersecting=false 被 awaitingFinish
// 吃掉了；加载完成时若 lastIntersecting=false 就立刻 armed=true，让用户下次
// 滚到底能正常触发。这是用户报告"滚回一点再下拉才行"的根因修复。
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
  observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      lastIntersecting = entry.isIntersecting
      if (!entry.isIntersecting) {
        // 哨兵离开了视口（含 rootMargin）——但只有"本批加载已完成"时才重新装填。
        // 加载/数据回填/布局抖动期间的离开都不算用户主动滚动，不解锁。
        if (!awaitingFinish) armed = true
        continue
      }
      requestNextPage()
    }
  }, {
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

// loadingMore 走完一整轮（true → false）= 父组件本批数据加载结束。
// 解锁 awaitingFinish，让哨兵下次离开视口能重新装填。
// 单独 watch loadingMore 而不是在 emit 后 setTimeout，是因为加载耗时不可知（受网络
// 影响），由父组件的 loadingMore 状态告知"我搞完了"才是准确边界。
//
// 同时检查 lastIntersecting：加载期间新内容把哨兵推出了视口，那次 isIntersecting=false
// 被 awaitingFinish 屏蔽了。加载完成时若哨兵已不在视口里，立刻补一次 re-arm，
// 用户下次滚到底就能正常触发——不再需要"先往上滚一点"。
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
        >{{ t('common.continueLoading') }}</button>
        <span class="text-xs">{{ t('common.autoLoadPaused') }}</span>
      </div>
      <!-- 骨架卡片占位：父组件传入 #loading 时使用，与首屏骨架视觉风格一致。
           只有 loadingMore 才挂——避免预渲染骨架"提前暴露"下一页虚位。
           silentLoading=true 时跳过整个内联占位，loading 由父组件就地渲染（首页瀑布流场景）。 -->
      <div
        v-if="!silentLoading && loadingMore && hasLoadingSlot"
        data-testid="infinite-scroll-loading-skeleton"
        class="mt-4"
      >
        <slot name="loading" />
      </div>
      <!-- 兜底：父组件没传 #loading 时显示小转圈（保持向后兼容） -->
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
      <slot name="end">{{ t('common.noMoreContent') }}</slot>
    </div>
  </div>
</template>
