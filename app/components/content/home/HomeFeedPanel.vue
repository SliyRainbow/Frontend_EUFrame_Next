<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { gsap } from 'gsap'
import { useI18n } from '#imports'
import type { ContentFeedHandle } from '../../../composables/content/useContentFeed'
import type { ContentFeedItem } from '../../../features/content/model/content-feed'
import HomeFeedCard from '../cards/HomeFeedCard.vue'
import HomeFeedCardSkeleton from '../skeletons/HomeFeedCardSkeleton.vue'
import EmptyState from '../common/EmptyState.vue'
import InfiniteScrollSentinel from '../common/InfiniteScrollSentinel.vue'
import MasonryGrid from '../common/MasonryGrid.vue'

// loadMore 骨架作为合成 item 追加到真实卡片尾部，和内容共用 MasonryGrid 的
// 最矮列算法。每个 panel 使用独立前缀，避免两个常驻频道之间出现调试歧义。
type FeedSkeletonItem = { id: string; __skeleton: true; skelIndex: number }
type FeedItem = ContentFeedItem | FeedSkeletonItem

type HomeFeedChannel = 'popular' | 'latest'

const props = defineProps<{
  channel: HomeFeedChannel
  feed: ContentFeedHandle
  active: boolean
  /** 换一换请求进行中：整块信息流短暂降透明度，作为获取阶段的视觉反馈 */
  shuffling?: boolean
}>()

const { t } = useI18n()
const masonryLayoutReady = ref(false)
const feedEntering = ref(false)
const masonryRef = ref<{ relayout: () => void } | null>(null)

function isSkeletonItem(item: FeedItem): item is FeedSkeletonItem {
  return (item as FeedSkeletonItem).__skeleton === true
}

const items = computed(() => props.feed.items.value)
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
    const cards = document.querySelectorAll<HTMLElement>(
      `[data-testid="home-feed-panel-${props.channel}"] [data-testid="home-feed-card"]`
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
</script>

<template>
  <section
    :data-testid="`home-feed-panel-${channel}`"
    :data-channel="channel"
    class="relative mt-6 transition-opacity duration-300"
    :class="shuffling ? 'opacity-50' : 'opacity-100'"
  >
    <div
      v-if="showSkeleton"
      :data-testid="`home-card-waterfall-skeleton-${channel}`"
      class="columns-2 gap-4 sm:columns-2 sm:gap-4 xl:columns-4"
    >
      <HomeFeedCardSkeleton v-for="index in 12" :key="index" :index="index" />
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
        :gap="16"
        :column-breakpoints="[
          { minWidth: 1280, columns: 4 },
          { minWidth: 0, columns: 2 }
        ]"
        :data-testid="`home-card-waterfall-${channel}`"
        @layout-ready="handleMasonryLayoutReady"
      >
        <template #default="{ item }">
          <HomeFeedCardSkeleton v-if="isSkeletonItem(item)" :index="item.skelIndex" />
          <HomeFeedCard v-else :item="item" />
        </template>
      </MasonryGrid>
    </div>

    <EmptyState v-else-if="showEmpty" />

    <div
      v-else-if="showInitialError"
      :data-testid="`home-feed-error-${channel}`"
      class="flex flex-col items-center gap-3 py-16 text-slate-400"
    >
      <UIcon name="i-lucide-cloud-off" class="size-10" />
      <p class="text-sm">{{ (feed.error.value as Error)?.message || t('home.loadFailed') }}</p>
      <button
        type="button"
        :data-testid="`home-feed-retry-${channel}`"
        class="rounded-full border border-blue-100 bg-white px-4 py-2 text-sm font-semibold text-blue-600 shadow-sm transition hover:border-blue-200 hover:bg-blue-50 dark:border-blue-900/50 dark:bg-slate-900 dark:text-blue-300 dark:hover:bg-slate-800"
        @click="retryInitial"
      >{{ t('home.retry') }}</button>
    </div>

    <div
      v-if="showLoadMoreError"
      :data-testid="`home-feed-load-more-error-${channel}`"
      class="mt-3 flex items-center justify-center gap-2 text-sm text-slate-400 dark:text-slate-500"
    >
      <span>{{ t('home.loadMoreFailed') }}</span>
      <button
        type="button"
        :data-testid="`home-feed-load-more-retry-${channel}`"
        class="font-semibold text-blue-600 hover:text-blue-500 dark:text-blue-300"
        @click="requestMore"
      >{{ t('home.retry') }}</button>
    </div>

    <InfiniteScrollSentinel
      v-if="active && showContent"
      :data-testid="`home-feed-sentinel-${channel}`"
      silent-loading
      :has-more="feed.hasMore.value"
      :loading-more="feed.loadingMore.value"
      @load-more="requestMore"
    />
  </section>
</template>
