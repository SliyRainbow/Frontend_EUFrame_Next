<script setup lang="ts">
import LoadErrorState from '../../ui/LoadErrorState.vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import type { ContentFeedHandle } from '../../../composables/content/useContentFeed'
import type { ContentFeedItem } from '../../../features/content/model/feed'
import MixedContentCard from '../cards/MixedContentCard.vue'
import MixedContentCardSkeleton from '../skeletons/MixedContentCardSkeleton.vue'
import EmptyState from '../../ui/EmptyState.vue'
import InfiniteScrollSentinel from '../common/InfiniteScrollSentinel.vue'
import MasonryGrid from '../common/MasonryGrid.vue'
import { resolveErrorMessage } from '../../../utils/errorMessage'
import { CONTENT_CARD_COLUMNS, useContentCardGap } from '../../../features/content/presentation/cardLayout'
import {
  distributeMixedSkeletonTracks,
  hasRecommendationReason,
  pickMasonryColumns,
  type MixedSkeletonSlot
} from '../../../features/content/presentation/mixedSkeletonLayout'
import { useRecommendationImpressions } from '../../../composables/recommendation/useRecommendationImpressions'
import { prefersReducedMotion } from '../../../composables/ui/useReducedMotion'
import { getLoadedGsap, loadGsap } from '../../../utils/gsap'

// loadMore 骨架作为合成 item 追加到真实卡片尾部，和内容共用 MasonryGrid 的
// 最矮列算法。每个 panel 使用独立前缀，避免两个常驻频道之间出现调试歧义。
type FeedSkeletonItem = { id: string, __skeleton: true, skelIndex: number }
type FeedItem = ContentFeedItem | FeedSkeletonItem

type HomeFeedChannel = 'recommended' | 'latest'

/** 换一换流光骨架屏最小驻留时长，避免极快响应下骨架屏出现亚百毫秒闪屏。 */
const MIN_SHUFFLE_SKELETON_MS = 180
/** 首屏与换一换默认流光骨架槽位数。 */
const DEFAULT_SKELETON_COUNT = 12

const props = defineProps<{
  channel: HomeFeedChannel
  feed: ContentFeedHandle
  active: boolean
  /** 换一换请求进行中：切换为原位流光骨架屏并在后台预排版新批次。 */
  shuffling?: boolean
  /** 宽屏最大列数（上限 5 列），保留用户配置的较少列数；窄屏自动收敛。 */
  columns?: number
}>()

const { t } = useI18n()

const gap = useContentCardGap()
const HOME_COLUMN_BREAKPOINTS = [
  { minWidth: 1360, columns: 5 },
  ...CONTENT_CARD_COLUMNS
]
const wideColumns = computed(() => props.columns && props.columns >= 3 && props.columns <= 6 ? Math.min(5, props.columns) : 4)
const columnBreakpoints = computed(() => HOME_COLUMN_BREAKPOINTS.filter(breakpoint => breakpoint.columns <= wideColumns.value))

const masonryLayoutReady = ref(false)
const hasRenderedOnce = ref(false)
const shuffleSkeletonActive = ref(false)
const reloadSkeletonActive = ref(false)
const preShuffleHadReason = ref(false)
const skeletonOffset = ref(0)
const feedEntering = ref(false)
const panelWidth = ref(0)
const masonryRef = ref<{ relayout: () => void } | null>(null)

let panelResizeObserver: ResizeObserver | null = null
let resizeRaf: number | null = null
let shuffleToken = 0
let shuffleStartedAt = 0
let reloadStartedAt = 0
let preShuffleItems: readonly ContentFeedItem[] | null = null
let preShuffleUpdatedAt = 0
let dwellTimer: ReturnType<typeof setTimeout> | null = null
let settleRaf: number | null = null
let activeTweenTargets: HTMLElement[] = []

function isSkeletonItem(item: FeedItem): item is FeedSkeletonItem {
  return (item as FeedSkeletonItem).__skeleton === true
}

const items = computed(() => props.feed.items.value)
const root = ref<HTMLElement | null>(null)
const transitionSkeletonActive = computed(() => shuffleSkeletonActive.value || reloadSkeletonActive.value)
const stageVisible = computed(() => masonryLayoutReady.value && !transitionSkeletonActive.value)
useRecommendationImpressions(root, () => props.active && stageVisible.value ? items.value : [])

const expectRecommendationReason = computed(() => (
  props.channel === 'recommended'
  && (
    props.feed.personalized.value
    || preShuffleHadReason.value
    || items.value.some(hasRecommendationReason)
  )
))

// 首屏 SSR / 水合阶段内存中已有确定批次，直接驱动 1:1 同构骨架；换一换或重取在途阶段保持单一中性盲态骨架，避免中途二次变形。
const committedSkeletonItems = computed<readonly ContentFeedItem[] | null>(() => {
  if (!transitionSkeletonActive.value && items.value.length > 0 && !masonryLayoutReady.value) {
    return items.value
  }
  return null
})

const skeletonSlots = computed<MixedSkeletonSlot[]>(() => {
  const known = committedSkeletonItems.value
  const showReason = expectRecommendationReason.value
  if (known && known.length > 0) {
    const targetCount = known.length >= DEFAULT_SKELETON_COUNT || !props.feed.hasMore.value
      ? Math.min(known.length, DEFAULT_SKELETON_COUNT)
      : DEFAULT_SKELETON_COUNT
    return Array.from({ length: targetCount }, (_, slotIndex): MixedSkeletonSlot => {
      const matchedItem = known[slotIndex]
      return {
        key: matchedItem ? `item-${matchedItem.id}` : `pad-${skeletonOffset.value}-${slotIndex}`,
        index: slotIndex + skeletonOffset.value,
        item: matchedItem,
        showReason
      }
    })
  }

  return Array.from({ length: DEFAULT_SKELETON_COUNT }, (_, slotIndex): MixedSkeletonSlot => ({
    key: `blind-${skeletonOffset.value}-${slotIndex}`,
    index: slotIndex + skeletonOffset.value,
    showReason
  }))
})

const activeSkeletonCols = computed(() => (
  panelWidth.value > 0
    ? pickMasonryColumns(panelWidth.value, columnBreakpoints.value)
    : wideColumns.value
))

const skeletonColumnWidth = computed(() => {
  if (panelWidth.value <= 0) return 300
  const cols = activeSkeletonCols.value
  return Math.max(160, (panelWidth.value - gap.value * (cols - 1)) / cols)
})

const skeletonTracks = computed(() => distributeMixedSkeletonTracks(
  skeletonSlots.value,
  activeSkeletonCols.value,
  gap.value,
  skeletonColumnWidth.value
))

// SSR 首帧尚未在客户端测量容器宽度时维持扁平节点结构以避免水合差异，同时按桌面默认列轨道展平，使 CSS 多列首行顺序对齐横向流。
const ssrOrderedSkeletonSlots = computed(() => skeletonTracks.value.flat())

const masonryItems = computed<FeedItem[]>(() => {
  const real = items.value
  if (!props.feed.loadingMore.value) return real

  return [
    ...real,
    ...Array.from({ length: 6 }, (_, index): FeedSkeletonItem => ({
      id: `__${props.channel}_skel_${index}`,
      __skeleton: true,
      skelIndex: real.length + index
    }))
  ]
})

const showContent = computed(() => items.value.length > 0)
// 首屏未完成瀑布流测量、未访问频道初次加载、身份切换重载或「换一换」期间均由流光骨架屏承接视口。
const showSkeleton = computed(() => (
  transitionSkeletonActive.value
) || (
  showContent.value && !masonryLayoutReady.value
) || (
  !props.feed.error.value && !props.feed.loaded.value && items.value.length === 0
))
const showEmpty = computed(() => !transitionSkeletonActive.value && props.feed.loaded.value && items.value.length === 0 && !props.feed.error.value)
const showInitialError = computed(() => !transitionSkeletonActive.value && Boolean(props.feed.error.value) && items.value.length === 0)
const showLoadMoreError = computed(() => !transitionSkeletonActive.value && Boolean(props.feed.error.value) && items.value.length > 0 && !props.feed.loadingMore.value)

function syncPanelWidth() {
  const width = root.value?.clientWidth ?? 0
  if (width > 0) {
    panelWidth.value = width
  }
}

function scheduleSyncPanelWidth() {
  if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
    syncPanelWidth()
    return
  }
  if (resizeRaf !== null) return
  resizeRaf = window.requestAnimationFrame(() => {
    resizeRaf = null
    syncPanelWidth()
  })
}

function cancelPendingResizeSync() {
  if (resizeRaf === null) return
  if (typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
    window.cancelAnimationFrame(resizeRaf)
  }
  resizeRaf = null
}

function clearPendingShuffleTransition() {
  if (dwellTimer !== null) {
    clearTimeout(dwellTimer)
    dwellTimer = null
  }
  if (settleRaf !== null && typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
    window.cancelAnimationFrame(settleRaf)
    settleRaf = null
  }
  if (activeTweenTargets.length) {
    const gsap = getLoadedGsap()
    if (gsap) {
      gsap.killTweensOf(activeTweenTargets)
      gsap.set(activeTweenTargets, { clearProps: 'opacity,transform,visibility' })
    }
    activeTweenTargets = []
  }
}

function waitDuration(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve()
  return new Promise((resolve) => {
    dwellTimer = setTimeout(() => {
      dwellTimer = null
      resolve()
    }, ms)
  })
}

function waitNextFrame(): Promise<void> {
  if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
    return nextTick()
  }
  return new Promise((resolve) => {
    settleRaf = window.requestAnimationFrame(() => {
      settleRaf = null
      resolve()
    })
  })
}

async function animateCardsEntrance() {
  const cards = Array.from(root.value?.querySelectorAll<HTMLElement>('[data-masonry-cell] > *') ?? [])
  if (!cards.length || prefersReducedMotion()) {
    feedEntering.value = false
    return
  }
  const token = shuffleToken
  let gsap = getLoadedGsap()
  if (!gsap) {
    try {
      gsap = await loadGsap()
    } catch {
      feedEntering.value = false
      return
    }
    if (token !== shuffleToken) {
      feedEntering.value = false
      return
    }
  }
  activeTweenTargets = cards
  gsap.fromTo(cards, { autoAlpha: 0, y: 14 }, {
    autoAlpha: 1,
    y: 0,
    duration: 0.38,
    stagger: 0.025,
    ease: 'power3.out',
    onComplete: () => {
      // 先解除 CSS 隐藏类，再于下一帧清理 GSAP 行内样式，避免出现单帧 opacity: 0 闪烁。
      feedEntering.value = false
      requestAnimationFrame(() => {
        if (activeTweenTargets === cards) activeTweenTargets = []
        gsap.set(cards, { clearProps: 'opacity,transform,visibility' })
      })
    }
  })
}

async function handleMasonryLayoutReady() {
  if (masonryLayoutReady.value) return
  if (reloadSkeletonActive.value) {
    const token = ++shuffleToken
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
    const remainingDwell = prefersReducedMotion() ? 0 : Math.max(0, MIN_SHUFFLE_SKELETON_MS - (now - reloadStartedAt))
    await waitDuration(remainingDwell)
    if (token !== shuffleToken || !showContent.value) return
    reloadSkeletonActive.value = false
  }
  hasRenderedOnce.value = true
  masonryLayoutReady.value = true
  if (shuffleSkeletonActive.value) return
  feedEntering.value = true
  void nextTick().then(animateCardsEntrance)
}

// 当会话切换或兴趣重置触发 loadInitial 清空列表、卸载 MasonryGrid 时，同步复位就绪标志，
// 确保新实例挂载测量完成前继续由骨架屏托底，消除 0px 高度坍缩闪屏。
watch(showContent, (hasContent, hadContent) => {
  if (!hadContent || hasContent) return
  shuffleToken++
  clearPendingShuffleTransition()
  masonryLayoutReady.value = false
  feedEntering.value = false
  if (hasRenderedOnce.value && !props.feed.loaded.value && !props.feed.error.value) {
    reloadStartedAt = typeof performance !== 'undefined' ? performance.now() : Date.now()
    skeletonOffset.value = (skeletonOffset.value + 5) % 12
    reloadSkeletonActive.value = true
  }
})

watch([() => props.feed.loaded.value, () => Boolean(props.feed.error.value)], ([isLoaded, hasError]) => {
  if (reloadSkeletonActive.value && !showContent.value && (isLoaded || hasError)) {
    reloadSkeletonActive.value = false
  }
})

watch(() => Boolean(props.shuffling), async (isShuffling, wasShuffling) => {
  if (isShuffling) {
    shuffleToken++
    clearPendingShuffleTransition()
    syncPanelWidth()
    feedEntering.value = false
    preShuffleItems = items.value
    preShuffleHadReason.value = items.value.some(hasRecommendationReason)
    preShuffleUpdatedAt = props.feed.updatedAt.value
    shuffleStartedAt = typeof performance !== 'undefined' ? performance.now() : Date.now()
    skeletonOffset.value = (skeletonOffset.value + 5) % 12
    shuffleSkeletonActive.value = true
    return
  }

  if (!wasShuffling || !shuffleSkeletonActive.value) return
  const token = ++shuffleToken
  const batchChanged = items.value !== preShuffleItems || props.feed.updatedAt.value !== preShuffleUpdatedAt
  preShuffleItems = null
  preShuffleHadReason.value = false

  // 请求失败或被取消且快照未变：立即退回原列表，不丢失用户已有内容。
  if (!batchChanged) {
    shuffleSkeletonActive.value = false
    return
  }

  const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
  const remainingDwell = prefersReducedMotion() ? 0 : Math.max(0, MIN_SHUFFLE_SKELETON_MS - (now - shuffleStartedAt))
  await waitDuration(remainingDwell)
  if (token !== shuffleToken) return

  await nextTick()
  masonryRef.value?.relayout()
  await waitNextFrame()
  if (token !== shuffleToken) return

  feedEntering.value = !prefersReducedMotion()
  shuffleSkeletonActive.value = false
  await nextTick()
  if (token !== shuffleToken) return
  void animateCardsEntrance()
})

// v-show 隐藏期间 Masonry 宽度会变成 0。重新激活时显式同步宽度并调用其公开 relayout API，
// 不依赖浏览器是否为 display:none → block 补发 ResizeObserver 通知。
watch(() => props.active, async (active) => {
  if (!active) return
  await nextTick()
  syncPanelWidth()
  masonryRef.value?.relayout()
})

onMounted(() => {
  syncPanelWidth()
  if (typeof ResizeObserver !== 'undefined' && root.value) {
    panelResizeObserver = new ResizeObserver(scheduleSyncPanelWidth)
    panelResizeObserver.observe(root.value)
  }
})

onBeforeUnmount(() => {
  shuffleToken++
  cancelPendingResizeSync()
  panelResizeObserver?.disconnect()
  panelResizeObserver = null
  clearPendingShuffleTransition()
})

async function retryInitial() {
  if (props.feed.loaded.value) await props.feed.loadInitial()
  else await props.feed.ensureLoaded()
}

async function requestMore() {
  // useContentFeed 会保留 loadMore 错误；下一次尝试前清掉旧提示，成功后不残留。
  props.feed.error.value = undefined
  try {
    await props.feed.loadMore()
  } catch {
    // 错误状态由 feed.error 承载，内容继续保留，避免事件 Promise 形成未处理拒绝。
  }
}

/** 用户在自动加载上限处显式继续：放宽一个窗口再取下一页。 */
async function continueMore() {
  props.feed.error.value = undefined
  try {
    await props.feed.continueAutoLoad()
  } catch {
    // 同上：错误由 feed.error 承载
  }
}
</script>

<template>
  <section
    ref="root"
    :data-testid="`home-feed-panel-${channel}`"
    :data-channel="channel"
    :data-shuffling="String(Boolean(shuffling))"
    class="relative mt-6"
  >
    <div
      v-if="showSkeleton"
      :data-testid="`home-card-waterfall-skeleton-${channel}`"
      class="content-card-columns"
      :class="{
        'home-skeleton-tracks': panelWidth > 0,
        'home-skeleton-waterfall--shuffling': transitionSkeletonActive
      }"
      :style="{
        '--content-card-max-columns': wideColumns,
        '--home-skeleton-cols': activeSkeletonCols,
        '--home-skeleton-gap': `${gap}px`
      }"
      aria-hidden="true"
    >
      <template v-if="panelWidth > 0">
        <div
          v-for="(track, colIndex) in skeletonTracks"
          :key="colIndex"
          data-testid="home-skeleton-column-track"
          class="flex min-w-0 flex-col"
          :style="{ gap: `${gap}px` }"
        >
          <MixedContentCardSkeleton
            v-for="slot in track"
            :key="slot.key"
            :index="slot.index"
            :item="slot.item"
            :show-reason="slot.showReason"
          />
        </div>
      </template>
      <template v-else>
        <MixedContentCardSkeleton
          v-for="slot in ssrOrderedSkeletonSlots"
          :key="slot.key"
          :index="slot.index"
          :item="slot.item"
          :show-reason="slot.showReason"
        />
      </template>
    </div>

    <!-- 未 ready 或换一换骨架驻留期间不能给 Masonry 本身 display:none；absolute 保留有效容器宽度供后台预排版。 -->
    <div
      v-if="showContent"
      :data-testid="`home-card-waterfall-stage-${channel}`"
      :aria-hidden="stageVisible ? undefined : 'true'"
      :class="stageVisible
        ? ['relative opacity-100', feedEntering ? 'feed-stage-entering' : '']
        : 'home-waterfall-stage--offscreen pointer-events-none invisible absolute inset-x-0 top-0 opacity-0'"
    >
      <MasonryGrid
        ref="masonryRef"
        :items="masonryItems"
        :gap="gap"
        :column-breakpoints="columnBreakpoints"
        :data-testid="`home-card-waterfall-${channel}`"
        @layout-ready="handleMasonryLayoutReady"
      >
        <template #default="{ item }">
          <MixedContentCardSkeleton
            v-if="isSkeletonItem(item)"
            :index="item.skelIndex"
            :show-reason="expectRecommendationReason"
          />
          <MixedContentCard v-else :item="item" />
        </template>
      </MasonryGrid>
    </div>

    <EmptyState v-else-if="showEmpty" plain />

    <LoadErrorState
      v-else-if="showInitialError"
      :data-testid="`home-feed-error-${channel}`"
      :pending="feed.pending.value"
      :message="resolveErrorMessage(feed.error.value, t, 'home.loadFailed')"
      :retry-test-id="`home-feed-retry-${channel}`"
      @retry="retryInitial"
    />

    <LoadErrorState
      v-if="showLoadMoreError"
      :data-testid="`home-feed-load-more-error-${channel}`"
      compact
      :pending="feed.loadingMore.value"
      :message="t('home.loadMoreFailed')"
      :retry-test-id="`home-feed-load-more-retry-${channel}`"
      @retry="requestMore"
    />

    <InfiniteScrollSentinel
      v-if="active && showContent && !showLoadMoreError && !shuffling && !transitionSkeletonActive"
      :data-testid="`home-feed-sentinel-${channel}`"
      silent-loading
      use-scroll-root
      :root-margin-px="640"
      :has-more="feed.hasMore.value"
      :loading-more="feed.loadingMore.value"
      :auto-load="!feed.autoLoadExhausted.value"
      @load-more="requestMore"
      @continue="continueMore"
    />
  </section>
</template>

<style scoped>
/* 客户端已测得容器宽度后切换为显式横向最矮列分轨网格，使骨架首行与落列顺序同 MasonryGrid 严格对齐 */
.content-card-columns.home-skeleton-tracks {
  column-count: initial;
  column-width: auto;
  display: grid;
  grid-template-columns: repeat(var(--home-skeleton-cols, 4), minmax(0, 1fr));
  gap: var(--home-skeleton-gap, 16px);
  align-items: start;
}

.home-skeleton-waterfall--shuffling {
  animation: home-skeleton-fade-in 160ms var(--md-motion-emphasized-decelerate) both;
}

/* 骨架屏遮挡期间后台瀑布流替换批次时立即回收旧节点，避免 TransitionGroup 离场残影与新批次重叠 */
.home-waterfall-stage--offscreen :deep(.masonry-cell-leave-active) {
  display: none !important;
  transition: none !important;
}

@keyframes home-skeleton-fade-in {
  from { opacity: 0.35; }
  to { opacity: 1; }
}

@media (prefers-reduced-motion: reduce) {
  .home-skeleton-waterfall--shuffling {
    animation: none;
  }
}
</style>
