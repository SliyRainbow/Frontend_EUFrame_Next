<script setup lang="ts">
import { computed } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import PageHeader from '../components/content/common/PageHeader.vue'
import MasonryGrid from '../components/content/common/MasonryGrid.vue'
import GameCard from '../components/content/cards/GameCard.vue'
import GameCardSkeleton from '../components/content/skeletons/GameCardSkeleton.vue'
import EmptyState from '../components/content/common/EmptyState.vue'
import InfiniteScrollSentinel from '../components/content/common/InfiniteScrollSentinel.vue'
import { useResourceFeed } from '../composables/content/useResourceFeed'
import { useSeo } from '../composables/ui/useSeo'
import { mapResourceToGameCard } from '../services/content/resource-feed-mappers'
import type { GameCardData } from '../types/content'

// 游戏分区分两段：
//   1. "近期推荐" hero：仿 TapTap/itch.io 横版大卡——左大封面 + 右四段（引擎/标题/简介/tags + 数据条），
//      第一屏就把"为什么值得点开"摆出来；副位 2 张紧凑卡补齐节奏
//   2. 主流瀑布流：剩余条目 + 无限滚动
type FeedSkeletonItem = { id: string; __skeleton: true; ratio: '16:9' | '1:1' | '4:5' }
type ListItem = GameCardData | FeedSkeletonItem
function isSkeletonItem(item: ListItem): item is FeedSkeletonItem {
  return (item as FeedSkeletonItem).__skeleton === true
}

const { t } = useI18n()
const config = useRuntimeConfig()

const feed = useResourceFeed({
  type: 'game',
  sort: 'latest',
  size: 20,
  apiBase: config.public.apiBase,
  cacheKey: 'game-feed:latest'
})

useSeo({
  title: () => t('seo.games.title'),
  description: () => t('seo.games.description')
})

const items = computed(() => feed.items.value.map(mapResourceToGameCard))

// "近期推荐"轨道：取头部 6 条做横滚（仿 Steam/TapTap 横向胶卷）。
// 关键是不放大单卡——每张卡仍是常规 GameCard，靠"横滚"这个形态本身跟下面瀑布流区分。
// 不足 4 条时整段隐藏（横滚条只剩 1-2 张反而不像轨道）。
//
// 注意：精选位 = items 子集，不从主列表里"切掉"——后端 seed 总数有限时切掉会
// 导致下面瀑布流为空。Steam/TapTap 一样：推荐位也出现在全量列表里，重叠正常。
const FEATURED_COUNT = 6
const featuredItems = computed(() => items.value.slice(0, FEATURED_COUNT))
const featuredReady = computed(() => featuredItems.value.length >= 4)
const masonryItems = computed(() => items.value)

// 游戏分区 seed ratio 集中在 16:9 / 4:5；骨架轮换以这两个为主。
const SKELETON_RATIOS: Array<'16:9' | '1:1' | '4:5'> = ['16:9', '4:5', '16:9', '4:5', '16:9', '4:5']
const listItems = computed<ListItem[]>(() => {
  const real: ListItem[] = masonryItems.value
  if (!feed.loadingMore.value) return real
  const skeletons: FeedSkeletonItem[] = []
  for (let i = 0; i < 6; i++) {
    skeletons.push({
      id: `__skel_${i}`,
      __skeleton: true,
      ratio: SKELETON_RATIOS[i % SKELETON_RATIOS.length]!
    })
  }
  return [...real, ...skeletons]
})

const showContent = computed(() => items.value.length > 0)
const showSkeleton = computed(() => !feed.loaded.value && items.value.length === 0)
const showEmpty = computed(() => feed.loaded.value && items.value.length === 0)
</script>

<template>
  <div>
    <PageHeader
      icon="i-lucide-gamepad-2"
      :title="t('pages.games.title')"
      :description="t('pages.games.description')"
    />

    <template v-if="showSkeleton">
      <section data-testid="games-hero-skeleton" class="mt-3">
        <div class="ef-shimmer mb-2 h-3 w-24 rounded-full" />
        <div class="flex gap-3 overflow-hidden">
          <div v-for="i in 4" :key="i" class="ef-shimmer aspect-video w-72 shrink-0 rounded-lg" />
        </div>
      </section>
      <section
        data-testid="games-skeleton"
        class="mt-6 columns-1 gap-3 sm:columns-2 lg:columns-3"
      >
        <div
          v-for="i in 9"
          :key="i"
          class="mb-3 break-inside-avoid"
        >
          <GameCardSkeleton :ratio="SKELETON_RATIOS[i % SKELETON_RATIOS.length]" />
        </div>
      </section>
    </template>

    <EmptyState v-else-if="showEmpty" />

    <template v-if="showContent">
      <!-- "近期推荐"横向轨道：仿 Steam/TapTap，常规 GameCard 横滚。
           固定卡宽 ~ w-72，溢出滚动；不放大单卡，靠"横向"形态本身跟瀑布流区分。 -->
      <section
        v-if="featuredReady"
        data-testid="games-featured"
        class="mt-3"
      >
        <div class="mb-2 flex items-baseline gap-2 px-1">
          <h2 class="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {{ t('pages.games.sections.recommend') }}
          </h2>
          <span class="text-[11px] text-slate-400 dark:text-slate-500">
            {{ t('pages.games.sections.recommendSubtext') }}
          </span>
        </div>
        <div
          data-testid="games-featured-rail"
          class="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 [scrollbar-width:thin]"
        >
          <div
            v-for="item in featuredItems"
            :key="item.id"
            class="w-72 shrink-0 snap-start"
          >
            <GameCard :data="item" />
          </div>
        </div>
      </section>

      <section data-testid="games-latest" class="mt-6">
        <h2 class="mb-2 px-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
          {{ t('pages.games.sections.latest') }}
        </h2>
        <MasonryGrid
          :items="listItems"
          :gap="12"
          :column-breakpoints="[
            { minWidth: 1280, columns: 3 },
            { minWidth: 640, columns: 2 },
            { minWidth: 0, columns: 1 }
          ]"
          data-testid="games-masonry"
        >
          <template #default="{ item }">
            <GameCardSkeleton v-if="isSkeletonItem(item)" :ratio="item.ratio" />
            <GameCard v-else :data="item" />
          </template>
        </MasonryGrid>
        <InfiniteScrollSentinel
          data-testid="games-feed-sentinel"
          silent-loading
          :has-more="feed.hasMore.value"
          :loading-more="feed.loadingMore.value"
          @load-more="feed.loadMore"
        />
      </section>
    </template>
  </div>
</template>
