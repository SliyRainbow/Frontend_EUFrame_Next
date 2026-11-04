<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { gsap } from 'gsap'
import { useI18n, useRoute, useRuntimeConfig } from '#imports'
import GalleryRankingRow from '../../components/content/cards/GalleryRankingRow.vue'
import GalleryCard from '../../components/content/cards/GalleryCard.vue'
import GalleryMiniCard from '../../components/content/cards/GalleryMiniCard.vue'
import GalleryCardSkeleton from '../../components/content/skeletons/GalleryCardSkeleton.vue'
import EmptyState from '../../components/content/common/EmptyState.vue'
import HorizontalShelf from '../../components/content/common/HorizontalShelf.vue'
import InfiniteScrollSentinel from '../../components/content/common/InfiniteScrollSentinel.vue'
import ContentCategoryHeader from '../../components/content/common/ContentCategoryHeader.vue'
import { useContentFeed } from '../../composables/content/useContentFeed'
import { useContentCategory } from '../../composables/content/useContentCategory'
import { useFeedRevalidation } from '../../composables/content/useFeedRevalidation'
import { useSeo } from '../../composables/ui/useSeo'
import { mapContentToGalleryCard } from '../../features/content/presentation/content-feed-mappers'
import type { GalleryCardData } from '../../types/content'

type FeedSkeletonItem = { id: string; __skeleton: true; ratio: '16:9' | '1:1' | '4:5' }
type ListItem = GalleryCardData | FeedSkeletonItem
function isSkeletonItem(item: ListItem): item is FeedSkeletonItem {
  return (item as FeedSkeletonItem).__skeleton === true
}

const { t } = useI18n()
const config = useRuntimeConfig()
const route = useRoute()

function categoryFromQuery(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined
}
const activeCategory = computed(() => (typeof route.query.category === 'string' ? route.query.category : ''))
const { name: categoryName, description: categoryDescription, section } = useContentCategory('GALLERY', activeCategory)

// 1. 热门画作（用于每日排行榜）
const popular = useContentFeed({
  type: 'gallery',
  sort: 'trending',
  size: 12,
  apiBase: config.public.apiBase,
  cacheKey: 'gallery-discovery:popular'
})

// 2. 主探索画廊流（用于瀑布流）；随 ?category 过滤（子分类导航在全局侧栏）。
const latestOptions = reactive({
  type: 'gallery' as const,
  sort: 'latest' as const,
  size: 24,
  apiBase: config.public.apiBase,
  cacheKey: 'gallery-feed:latest',
  category: categoryFromQuery(route.query.category)
})
const latest = useContentFeed(latestOptions)
// 分类态「本分类热门」货架：独立数据槽（sort=trending + 同一 category），
// immediate=false——非分类态不请求，进入/直达分类页时才补拉。
const categoryPopularOptions = reactive({
  type: 'gallery' as const,
  sort: 'trending' as const,
  size: 12,
  apiBase: config.public.apiBase,
  cacheKey: 'gallery-feed:category-popular',
  category: categoryFromQuery(route.query.category),
  immediate: false
})
const categoryPopular = useContentFeed(categoryPopularOptions)
watch(() => route.query.category, (value) => {
  const category = categoryFromQuery(value)
  if (latestOptions.category === category) return
  latestOptions.category = category
  categoryPopularOptions.category = category
  void latest.ensureLoaded()
  if (category) void categoryPopular.ensureLoaded()
})

useFeedRevalidation(popular)
useFeedRevalidation(latest)
useFeedRevalidation(categoryPopular, { active: () => Boolean(activeCategory.value) })

useSeo({
  title: () => categoryName.value
    ? t('taxonomy.seoTitle', { name: categoryName.value, section: t(section.labelKey) })
    : t('seo.gallery.title'),
  description: () => t('seo.gallery.description')
})

const popularItems = computed(() => popular.items.value.map(mapContentToGalleryCard))
const latestItems = computed(() => latest.items.value.map(mapContentToGalleryCard))
const categoryPopularItems = computed(() => categoryPopular.items.value.map(mapContentToGalleryCard))
// 热门货架只在分类态展示；加载失败或不足一排（<4）时整条隐藏，避免稀疏分类反而更显空。
const showCategoryPopular = computed(() => Boolean(activeCategory.value)
  && !categoryPopular.error.value
  && (!categoryPopular.loaded.value || categoryPopularItems.value.length >= 4))

// 题材分类胶囊（统一素雅轻简规范，去除多余前缀符号）
const GENRE_LIMIT = 8
const genres = computed<string[]>(() => {
  const counts = new Map<string, number>()
  for (const item of latestItems.value) {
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
const activeGenre = ref<string | null>(null)
function selectGenre(g: string | null) { activeGenre.value = g }

const filteredItems = computed(() => {
  if (!activeGenre.value) return latestItems.value
  return latestItems.value.filter(it => it.tags.includes(activeGenre.value!))
})

const SKELETON_RATIOS: Array<'16:9' | '1:1' | '4:5'> = ['4:5', '1:1', '16:9', '1:1', '4:5', '16:9']
const listItems = computed<ListItem[]>(() => {
  const real: ListItem[] = filteredItems.value
  if (!latest.loadingMore.value || activeGenre.value) return real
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

const allEmpty = computed(() => popular.loaded.value && latest.loaded.value && !popularItems.value.length && !latestItems.value.length)
const showLatestSkeleton = computed(() => !latest.loaded.value && !latestItems.value.length)
const showLatestEmpty = computed(() => latest.loaded.value && !latestItems.value.length)
// 有分类时排行榜/题材条隐藏，探索区仅按 latest 判定内容有无。
const showContent = computed(() => activeCategory.value
  ? latestItems.value.length > 0
  : latestItems.value.length > 0 || popularItems.value.length > 0)

const galleryMasonryRef = ref<HTMLElement | null>(null)
const galleryFeedEntering = ref(false)
let galleryFeedTargets: HTMLElement[] = []
let galleryFeedRevealed = false

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

async function revealGalleryFeed() {
  if (galleryFeedRevealed || !latestItems.value.length) return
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

watch(() => latestItems.value.length, () => {
  void revealGalleryFeed()
}, { flush: 'post' })

onMounted(() => {
  void revealGalleryFeed()
  // 直达/刷新分类落地页时，分类热门货架（immediate=false）在这里补一次首屏加载。
  if (activeCategory.value) void categoryPopular.ensureLoaded()
})

onBeforeUnmount(() => {
  if (!galleryFeedTargets.length) return
  gsap.killTweensOf(galleryFeedTargets)
  gsap.set(galleryFeedTargets, { clearProps: 'opacity,transform,visibility' })
})
</script>

<template>
  <div class="space-y-8">
    <ContentCategoryHeader
      v-if="activeCategory"
      :back-to="section.path"
      :back-label="t(section.labelKey)"
      :name="categoryName"
      :description="categoryDescription"
    />
    <EmptyState v-if="allEmpty && !activeCategory" :message="t('pages.common.empty')" />

    <template v-else>
      <!-- 1. 第一层：热门画作排行（分类筛选时隐藏，只保留探索瀑布流） -->
      <section v-if="popularItems.length > 1 && !activeCategory" data-testid="gallery-ranking-wrapper">
        <GalleryRankingRow
          :items="popularItems"
          :title="t('pages.gallery.shelves.popular.title') || '热门画作'"
          :subtitle="t('pages.gallery.shelves.popular.subtitle') || '社区近期最受关注的高赞作品'"
        />
      </section>

      <!-- 分类态「本分类热门」横滚货架（方封面迷你卡，前三名带名次角标） -->
      <HorizontalShelf
        v-if="showCategoryPopular"
        data-testid="gallery-category-popular-shelf"
        :title="t('taxonomy.popularInCategory')"
        :loading="!categoryPopular.loaded.value && !categoryPopularItems.length"
      >
        <div v-for="(item, index) in categoryPopularItems" :key="item.id" class="w-36 shrink-0 sm:w-40 xl:w-44 2xl:w-48">
          <GalleryMiniCard :data="item" :rank="index < 3 ? index + 1 : 0" />
        </div>
      </HorizontalShelf>

      <!-- 2. 第二层：主探索画廊瀑布流 -->
      <section data-testid="gallery-discover" class="space-y-4 pt-1">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 class="text-lg font-bold tracking-tight text-slate-950 dark:text-slate-100">
              {{ activeCategory ? t('taxonomy.latestInCategory') : (t('pages.gallery.sections.explore') || '全部作品') }}
            </h2>
            <p v-if="!activeCategory" class="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {{ t('pages.gallery.sections.exploreSubtext') || '浏览创作者发布的全部画集与视觉作品' }}
            </p>
          </div>

          <!-- 分类标签胶囊条：纯粹素雅 MD3 灰阶/微暗风格（子分类筛选时隐藏，避免双重过滤） -->
          <div
            v-if="showGenreBar && !activeCategory"
            data-testid="gallery-genre-bar"
            class="flex snap-x snap-mandatory gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <button
              type="button"
              :class="[
                'shrink-0 snap-start rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer',
                activeGenre === null
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-2xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              ]"
              @click="selectGenre(null)"
            >
              {{ t('pages.gallery.sections.allGenres') || '全部' }}
            </button>

            <button
              v-for="g in genres"
              :key="g"
              type="button"
              :class="[
                'shrink-0 snap-start rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer',
                activeGenre === g
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-2xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
              ]"
              @click="selectGenre(g)"
            >
              {{ g }}
            </button>
          </div>
        </div>

        <!-- 瀑布流骨架 -->
        <section
          v-if="showLatestSkeleton"
          data-testid="gallery-skeleton"
          class="columns-2 gap-3.5 [column-gap:14px] sm:columns-3 md:columns-4 lg:columns-5 xl:columns-6"
        >
          <div
            v-for="i in 12"
            :key="i"
            class="break-inside-avoid mb-3.5"
          >
            <GalleryCardSkeleton :ratio="SKELETON_RATIOS[i % SKELETON_RATIOS.length]" />
          </div>
        </section>

        <!-- 子分类下无内容：迁移内容暂未归类属预期空态 -->
        <EmptyState v-else-if="activeCategory && showLatestEmpty" :message="t('taxonomy.emptyInCategory')" />

        <!-- 瀑布流主体 (高密度 5~6 列大画幅展开) -->
        <template v-else-if="showContent">
          <div
            ref="galleryMasonryRef"
            data-testid="gallery-masonry"
            class="columns-2 gap-3.5 [column-gap:14px] sm:columns-3 md:columns-4 lg:columns-5 xl:columns-6"
            :class="galleryFeedEntering ? 'gallery-feed-entering' : ''"
          >
            <template v-for="item in listItems" :key="item.id">
              <div data-testid="gallery-masonry-item" class="gallery-masonry-item mb-3.5 break-inside-avoid">
                <GalleryCardSkeleton v-if="isSkeletonItem(item)" :ratio="item.ratio" />
                <GalleryCard v-else :data="item" />
              </div>
            </template>
          </div>

          <InfiniteScrollSentinel
            v-if="!activeGenre"
            data-testid="gallery-feed-sentinel"
            silent-loading
            :has-more="latest.hasMore.value"
            :loading-more="latest.loadingMore.value"
            :auto-load="!latest.autoLoadExhausted.value"
            @load-more="latest.loadMore"
            @continue="latest.continueAutoLoad"
          />
        </template>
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
