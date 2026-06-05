<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import PageHeader from '../components/content/common/PageHeader.vue'
import MasonryGrid from '../components/content/common/MasonryGrid.vue'
import GalleryCard from '../components/content/cards/GalleryCard.vue'
import GalleryCardSkeleton from '../components/content/skeletons/GalleryCardSkeleton.vue'
import EmptyState from '../components/content/common/EmptyState.vue'
import InfiniteScrollSentinel from '../components/content/common/InfiniteScrollSentinel.vue'
import { useResourceFeed } from '../composables/content/useResourceFeed'
import { useSeo } from '../composables/ui/useSeo'
import { mapResourceToGalleryCard } from '../services/content/resource-feed-mappers'
import type { GalleryCardData } from '../types/content'

// DeviantArt 风格：
//   - 顶部 genre 胶囊条（All / Digital Art / Photography ...），点击切换前端筛选
//   - 主体直接进瀑布流，没有"hero / 今日排行 / 编辑荐读"段
//   - 卡片是 chromeless tile（GalleryCard.vue 里实现），靠 hover 浮层揭示元数据
//
// genre 池的来源：后端 ResourceFeedRequest 不支持 tag filter，
// 所以 genre 条从已加载 items 的 tags 聚合 top-N 频次而来；
// 选中某 genre 时只在已加载集合上过滤——后端无该接口，不假装做服务端筛选。
type FeedSkeletonItem = { id: string; __skeleton: true; ratio: '16:9' | '1:1' | '4:5' }
type ListItem = GalleryCardData | FeedSkeletonItem
function isSkeletonItem(item: ListItem): item is FeedSkeletonItem {
  return (item as FeedSkeletonItem).__skeleton === true
}

const { t } = useI18n()
const config = useRuntimeConfig()

const feed = useResourceFeed({
  type: 'gallery',
  sort: 'latest',
  size: 20,
  apiBase: config.public.apiBase,
  cacheKey: 'gallery-feed:latest'
})

useSeo({
  title: () => t('seo.gallery.title'),
  description: () => t('seo.gallery.description')
})

const items = computed(() => feed.items.value.map(mapResourceToGalleryCard))

// genre 胶囊条数据：从所有已加载 items 的 tags 聚合频次，取 top 8。
// 不足 3 种类型时整段隐藏（1-2 个胶囊不像"分类条"，反而像孤立标签）。
const GENRE_LIMIT = 8
const genres = computed<string[]>(() => {
  const counts = new Map<string, number>()
  for (const item of items.value) {
    for (const tag of item.tags) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1)
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, GENRE_LIMIT)
    .map(([tag]) => tag)
})
const showGenreBar = computed(() => genres.value.length >= 3)

const activeGenre = ref<string | null>(null) // null = "All"
function selectGenre(g: string | null) { activeGenre.value = g }

// 过滤后的 items：activeGenre 为 null 时不过滤；否则只保留 tag 命中的项。
const filteredItems = computed(() => {
  if (!activeGenre.value) return items.value
  return items.value.filter(it => it.tags.includes(activeGenre.value!))
})

const SKELETON_RATIOS: Array<'16:9' | '1:1' | '4:5'> = ['4:5', '1:1', '16:9', '1:1', '4:5', '16:9']
const listItems = computed<ListItem[]>(() => {
  const real: ListItem[] = filteredItems.value
  // 只在浏览全量（未筛选）时追加底部 loading 骨架，
  // 筛选状态下追加骨架会误导——以为是"该 genre 下还在加载"，其实加载的是无差别下一页。
  if (!feed.loadingMore.value || activeGenre.value) return real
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
      icon="i-lucide-image"
      :title="t('pages.gallery.title')"
      :description="t('pages.gallery.description')"
    />

    <template v-if="showSkeleton">
      <div class="ef-shimmer mt-3 h-8 w-full rounded-full" />
      <section
        data-testid="gallery-skeleton"
        class="mt-4 columns-2 gap-2 sm:columns-3 lg:columns-4 2xl:columns-5"
      >
        <div
          v-for="i in 12"
          :key="i"
          class="break-inside-avoid"
        >
          <GalleryCardSkeleton :ratio="SKELETON_RATIOS[i % SKELETON_RATIOS.length]" />
        </div>
      </section>
    </template>

    <EmptyState v-else-if="showEmpty" />

    <template v-if="showContent">
      <!-- DA 风格 genre 胶囊条：横滚 + snap，桌面够宽时自动一行排齐。
           "All" 固定第一位；其余从 tags 池聚合而来，所以筛选条永远只展示
           当前列表里实际存在的类型——不会出现"点了但 0 结果"的情形。 -->
      <div
        v-if="showGenreBar"
        data-testid="gallery-genre-bar"
        class="mt-3 flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        <button
          type="button"
          :class="[
            'shrink-0 snap-start rounded-md px-3 py-1.5 text-xs font-semibold transition',
            activeGenre === null
              ? 'bg-slate-900 text-white ring-1 ring-slate-900 dark:bg-white dark:text-slate-900 dark:ring-white'
              : 'bg-slate-100 text-slate-700 ring-1 ring-slate-200 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-700'
          ]"
          @click="selectGenre(null)"
        >
          {{ t('pages.gallery.sections.allGenres') }}
        </button>
        <button
          v-for="g in genres"
          :key="g"
          type="button"
          :class="[
            'shrink-0 snap-start rounded-md px-3 py-1.5 text-xs font-semibold transition',
            activeGenre === g
              ? 'bg-slate-900 text-white ring-1 ring-slate-900 dark:bg-white dark:text-slate-900 dark:ring-white'
              : 'bg-slate-100 text-slate-700 ring-1 ring-slate-200 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700 dark:hover:bg-slate-700'
          ]"
          @click="selectGenre(g)"
        >
          {{ g }}
        </button>
      </div>

      <!-- 主瀑布流：DA 默认密度，桌面 5 列。卡间距压到 8px，更贴近"画廊"感
           （首页 VisualCard 是 12px，"内容流"感）。 -->
      <section data-testid="gallery-discover" class="mt-4">
        <MasonryGrid
          :items="listItems"
          :gap="8"
          :column-breakpoints="[
            { minWidth: 1536, columns: 5 },
            { minWidth: 1280, columns: 4 },
            { minWidth: 768, columns: 3 },
            { minWidth: 0, columns: 2 }
          ]"
          data-testid="gallery-masonry"
        >
          <template #default="{ item }">
            <GalleryCardSkeleton v-if="isSkeletonItem(item)" :ratio="item.ratio" />
            <GalleryCard v-else :data="item" />
          </template>
        </MasonryGrid>
        <InfiniteScrollSentinel
          v-if="!activeGenre"
          data-testid="gallery-feed-sentinel"
          silent-loading
          :has-more="feed.hasMore.value"
          :loading-more="feed.loadingMore.value"
          @load-more="feed.loadMore"
        />
      </section>
    </template>
  </div>
</template>
