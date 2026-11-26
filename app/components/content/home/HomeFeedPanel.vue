<script setup lang="ts">
import LoadErrorState from '../../ui/LoadErrorState.vue'
import { computed, nextTick, ref, watch } from 'vue'
import { gsap } from 'gsap'
import { useI18n } from '#imports'
import type { ContentFeedHandle } from '../../../composables/content/useContentFeed'
import type { ContentFeedItem } from '../../../features/content/model/content-feed'
import MixedContentCard from '../cards/MixedContentCard.vue'
import MixedContentCardSkeleton from '../skeletons/MixedContentCardSkeleton.vue'
import EmptyState from '../../ui/EmptyState.vue'
import InfiniteScrollSentinel from '../common/InfiniteScrollSentinel.vue'
import MasonryGrid from '../common/MasonryGrid.vue'
import { resolveErrorMessage } from '../../../utils/error-message'
import { CONTENT_CARD_COLUMNS, useContentCardGap } from '../../../features/content/presentation/content-card-layout'
import { useRecommendationImpressions } from '../../../composables/recommendation/useRecommendationImpressions'

// loadMore 骨架作为合成 item 追加到真实卡片尾部，和内容共用 MasonryGrid 的
// 最矮列算法。每个 panel 使用独立前缀，避免两个常驻频道之间出现调试歧义。
type FeedSkeletonItem = { id: string; __skeleton: true; skelIndex: number }
type FeedItem = ContentFeedItem | FeedSkeletonItem

type HomeFeedChannel = 'recommended' | 'latest'

const props = defineProps<{
  channel: HomeFeedChannel
  feed: ContentFeedHandle
  active: boolean
  /** 换一换请求进行中：整块信息流短暂降透明度，作为获取阶段的视觉反馈 */
  shuffling?: boolean
  /** 给了才在卡片上放「不感兴趣」：只有按他本人兴趣排的推荐才给（见首页） */
  /** 宽屏最多五列，保留用户选择的更少列数；手机单列。 */
  columns?: number
}>()

const { t } = useI18n()

const gap = useContentCardGap()
const wideColumns = computed(() => props.columns && props.columns >= 3 && props.columns <= 6 ? Math.min(5, props.columns) : 5)
const columnBreakpoints = computed(() => CONTENT_CARD_COLUMNS.filter(breakpoint => breakpoint.columns <= wideColumns.value))

const masonryLayoutReady = ref(false)
const feedEntering = ref(false)
const masonryRef = ref<{ relayout: () => void } | null>(null)

function isSkeletonItem(item: FeedItem): item is FeedSkeletonItem {
  return (item as FeedSkeletonItem).__skeleton === true
}

const items = computed(() => props.feed.items.value)
const root = ref<HTMLElement | null>(null)
useRecommendationImpressions(root, () => props.active && masonryLayoutReady.value ? items.value : [])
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
// 缓存内容已经存在时，仍由正常文档流骨架托住首屏，直到本 panel 的 Masonry
// 完成第一次有效布局；未访问频道则固定显示 12 张首屏骨架。
const showSkeleton = computed(() => (
  showContent.value && !masonryLayoutReady.value
) || (
  !props.feed.error.value && !props.feed.loaded.value && items.value.length === 0
))
const showEmpty = computed(() => props.feed.loaded.value && items.value.length === 0 && !props.feed.error.value)
const showInitialError = computed(() => Boolean(props.feed.error.value) && items.value.length === 0)
const showLoadMoreError = computed(() => Boolean(props.feed.error.value) && items.value.length > 0 && !props.feed.loadingMore.value)

function handleMasonryLayoutReady() {
  if (masonryLayoutReady.value) return
  feedEntering.value = true
  masonryLayoutReady.value = true
  void nextTick().then(() => {
    // 每一格最外层的卡片：推荐卡片外面还包着「不感兴趣」的 ⋯ 与盖板，要和卡片一起淡入
    const cards = document.querySelectorAll<HTMLElement>(
      `[data-testid="home-feed-panel-${props.channel}"] [data-masonry-cell] > *`
    )
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!cards.length || reduced) {
      feedEntering.value = false
      return
    }
    gsap.fromTo(cards, { autoAlpha: 0, y: 14 }, {
      autoAlpha: 1,
      y: 0,
      duration: 0.42,
      stagger: 0.035,
      ease: 'power3.out',
      onComplete: () => {
        // Remove the CSS guard first. Clearing GSAP's inline opacity before
        // Vue removes that guard creates a one-frame return to opacity: 0.
        feedEntering.value = false
        requestAnimationFrame(() => {
          gsap.set(cards, { clearProps: 'opacity,transform,visibility' })
        })
      }
    })
  })
}

// v-show 隐藏期间 Masonry 宽度会变成 0。重新激活时显式调用其公开 relayout API，
// 不依赖浏览器是否为 display:none → block 补发 ResizeObserver 通知。
watch(() => props.active, async (active) => {
  if (!active) return
  await nextTick()
  masonryRef.value?.relayout()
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
    class="relative mt-6 transition-opacity duration-300"
    :class="shuffling ? 'opacity-50' : 'opacity-100'"
  >
    <div
      v-if="showSkeleton"
      :data-testid="`home-card-waterfall-skeleton-${channel}`"
      class="content-card-columns"
      :style="{ '--content-card-max-columns': wideColumns }"
    >
      <MixedContentCardSkeleton v-for="index in 12" :key="index" :index="index" />
    </div>

    <!-- 未 ready 时不能再给 Masonry 本身 display:none；absolute 保留有效宽度供测量。 -->
    <div
      v-if="showContent"
      :data-testid="`home-card-waterfall-stage-${channel}`"
      :aria-hidden="masonryLayoutReady ? undefined : 'true'"
      :class="masonryLayoutReady
        ? ['relative opacity-100', feedEntering ? 'feed-stage-entering' : '']
        : 'pointer-events-none invisible absolute inset-x-0 top-0 opacity-0'"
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
          <MixedContentCardSkeleton v-if="isSkeletonItem(item)" :index="item.skelIndex" />
          <MixedContentCard v-else :item="item" />
        </template>
      </MasonryGrid>
    </div>

    <EmptyState v-else-if="showEmpty" />

    <LoadErrorState v-else-if="showInitialError" :data-testid="`home-feed-error-${channel}`" :message="resolveErrorMessage(feed.error.value, t, 'home.loadFailed')" :retry-test-id="`home-feed-retry-${channel}`" @retry="retryInitial" />

    <LoadErrorState v-if="showLoadMoreError" :data-testid="`home-feed-load-more-error-${channel}`" compact :message="t('home.loadMoreFailed')" :retry-test-id="`home-feed-load-more-retry-${channel}`" @retry="requestMore" />

    <InfiniteScrollSentinel
      v-if="active && showContent && !showLoadMoreError"
      :data-testid="`home-feed-sentinel-${channel}`"
      silent-loading
      :has-more="feed.hasMore.value"
      :loading-more="feed.loadingMore.value"
      :auto-load="!feed.autoLoadExhausted.value"
      @load-more="requestMore"
      @continue="continueMore"
    />
  </section>
</template>
