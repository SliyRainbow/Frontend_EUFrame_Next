<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { gsap } from 'gsap'
import { useI18n, useRuntimeConfig } from '#imports'
import GalleryCard from '../components/content/cards/GalleryCard.vue'
import GalleryCardSkeleton from '../components/content/skeletons/GalleryCardSkeleton.vue'
import EmptyState from '../components/content/common/EmptyState.vue'
import InfiniteScrollSentinel from '../components/content/common/InfiniteScrollSentinel.vue'
import { useContentFeed } from '../composables/content/useContentFeed'
import { useFeedRevalidation } from '../composables/content/useFeedRevalidation'
import { useSeo } from '../composables/ui/useSeo'
import { mapContentToGalleryCard } from '../features/content/presentation/content-feed-mappers'
import type { GalleryCardData } from '../types/content'

// DeviantArt 风格：
//   - 顶部 genre 胶囊条（All / Digital Art / Photography ...），点击切换前端筛选
//   - 主体直接进瀑布流，没有"hero / 今日排行 / 编辑荐读"段
//   - 卡片是 chromeless tile（GalleryCard.vue 里实现），靠 hover 浮层揭示元数据
//
// genre 池的来源：后端 ContentFeedRequest 不支持 tag filter，
// 所以 genre 条从已加载 items 的 tags 聚合 top-N 频次而来；
// 选中某 genre 时只在已加载集合上过滤——后端无该接口，不假装做服务端筛选。
type FeedSkeletonItem = { id: string; __skeleton: true; ratio: '16:9' | '1:1' | '4:5' }
type ListItem = GalleryCardData | FeedSkeletonItem
function isSkeletonItem(item: ListItem): item is FeedSkeletonItem {
  return (item as FeedSkeletonItem).__skeleton === true
}

const { t } = useI18n()
const config = useRuntimeConfig()

const feed = useContentFeed({
  type: 'gallery',
  sort: 'latest',
  size: 20,
  apiBase: config.public.apiBase,
  cacheKey: 'gallery-feed:latest'
})
useFeedRevalidation(feed)

useSeo({
  title: () => t('seo.gallery.title'),
  description: () => t('seo.gallery.description')
})

const items = computed(() => feed.items.value.map(mapContentToGalleryCard))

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

const galleryMasonryRef = ref<HTMLElement | null>(null)
const galleryFeedEntering = ref(false)
let galleryFeedTargets: HTMLElement[] = []
let galleryFeedRevealed = false

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

async function revealGalleryFeed() {
  if (galleryFeedRevealed || !items.value.length) return
  await nextTick()

  const container = galleryMasonryRef.value
  if (!container) return

  const cards = Array.from(container.querySelectorAll<HTMLElement>('[data-testid="gallery-card"]'))
  if (!cards.length) return

  galleryFeedRevealed = true
  galleryFeedTargets = cards
  galleryFeedEntering.value = true

  if (prefersReducedMotion()) {
    galleryFeedEntering.value = false
    return
  }

  gsap.fromTo(cards, { autoAlpha: 0, y: 14 }, {
    autoAlpha: 1,
    y: 0,
    duration: 0.42,
    stagger: 0.035,
    ease: 'power3.out',
    onComplete: () => {
      galleryFeedEntering.value = false
      requestAnimationFrame(() => {
        gsap.set(cards, { clearProps: 'opacity,transform,visibility' })
      })
    }
  })
}

watch(() => items.value.length, () => {
  void revealGalleryFeed()
}, { flush: 'post' })

onMounted(() => {
  void revealGalleryFeed()
})

onBeforeUnmount(() => {
  if (!galleryFeedTargets.length) return
  gsap.killTweensOf(galleryFeedTargets)
  gsap.set(galleryFeedTargets, { clearProps: 'opacity,transform,visibility' })
})
</script>

<template>
  <div>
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

      <!-- 主瀑布流：DA 默认密度，桌面 5 列。卡间距 16px，与首页信息流 gap-4 保持
           同一视觉体系（此前 8px 偏挤，画廊感不足）。 -->
      <section data-testid="gallery-discover" class="mt-4">
        <div
          ref="galleryMasonryRef"
          data-testid="gallery-masonry"
          class="columns-2 gap-4 [column-gap:16px] sm:columns-3 lg:columns-4 2xl:columns-5"
          :class="galleryFeedEntering ? 'gallery-feed-entering' : ''"
        >
          <template v-for="item in listItems" :key="item.id">
            <div data-testid="gallery-masonry-item" class="gallery-masonry-item mb-4 break-inside-avoid">
              <GalleryCardSkeleton v-if="isSkeletonItem(item)" :ratio="item.ratio" />
              <GalleryCard v-else :data="item" />
            </div>
          </template>
        </div>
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

<style scoped>
.gallery-feed-entering [data-testid="gallery-card"] {
  opacity: 0;
}

.gallery-masonry-item > :deep(*) {
  margin-bottom: 0;
}
</style>
