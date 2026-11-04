<script setup lang="ts">
import { computed, onMounted, reactive, watch } from 'vue'
import { useI18n, useRoute, useRuntimeConfig } from '#imports'
import LiteratureFeatureCarousel from '../../components/content/cards/LiteratureFeatureCarousel.vue'
import LiteratureBookCard from '../../components/content/cards/LiteratureBookCard.vue'
import LiteratureBookCardSkeleton from '../../components/content/skeletons/LiteratureBookCardSkeleton.vue'
import EmptyState from '../../components/content/common/EmptyState.vue'
import HorizontalShelf from '../../components/content/common/HorizontalShelf.vue'
import InfiniteScrollSentinel from '../../components/content/common/InfiniteScrollSentinel.vue'
import ContentCategoryHeader from '../../components/content/common/ContentCategoryHeader.vue'
import { useContentFeed } from '../../composables/content/useContentFeed'
import { useContentCategory } from '../../composables/content/useContentCategory'
import { useFeedRevalidation } from '../../composables/content/useFeedRevalidation'
import { useSeo } from '../../composables/ui/useSeo'
import { mapContentToLiteratureBook } from '../../features/content/presentation/content-feed-mappers'

const { t } = useI18n()
const config = useRuntimeConfig()
const route = useRoute()

function categoryFromQuery(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined
}
const activeCategory = computed(() => (typeof route.query.category === 'string' ? route.query.category : ''))
const { name: categoryName, description: categoryDescription, section } = useContentCategory('LITERATURE', activeCategory)

const popular = useContentFeed({
  type: 'literature',
  sort: 'trending',
  size: 10,
  apiBase: config.public.apiBase,
  cacheKey: 'literature-discovery:popular'
})
// latest 随 ?category 过滤（子分类导航在全局侧栏）。
const latestOptions = reactive({
  type: 'literature' as const,
  sort: 'latest' as const,
  size: 20,
  apiBase: config.public.apiBase,
  cacheKey: 'literature-feed:latest',
  category: categoryFromQuery(route.query.category)
})
const latest = useContentFeed(latestOptions)
// 分类态「本分类热门」货架：独立数据槽（sort=trending + 同一 category），
// immediate=false——非分类态不请求，进入/直达分类页时才补拉。
const categoryPopularOptions = reactive({
  type: 'literature' as const,
  sort: 'trending' as const,
  size: 12,
  apiBase: config.public.apiBase,
  cacheKey: 'literature-feed:category-popular',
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

// 直达/刷新分类落地页时，分类热门货架（immediate=false）在这里补一次首屏加载。
onMounted(() => {
  if (activeCategory.value) void categoryPopular.ensureLoaded()
})

useSeo({
  title: () => categoryName.value
    ? t('taxonomy.seoTitle', { name: categoryName.value, section: t(section.labelKey) })
    : t('seo.literature.title'),
  description: () => t('seo.literature.description')
})

const popularBooks = computed(() => popular.items.value.map(mapContentToLiteratureBook))
const latestBooks = computed(() => latest.items.value.map(mapContentToLiteratureBook))
const categoryPopularBooks = computed(() => categoryPopular.items.value.map(mapContentToLiteratureBook))
// 热门货架只在分类态展示；加载失败或不足一排（<4）时整条隐藏，避免稀疏分类反而更显空。
const showCategoryPopular = computed(() => Boolean(activeCategory.value)
  && !categoryPopular.error.value
  && (!categoryPopular.loaded.value || categoryPopularBooks.value.length >= 4))
const carouselBooks = computed(() => popularBooks.value.slice(0, 6))
const allEmpty = computed(() => popular.loaded.value && latest.loaded.value && !popularBooks.value.length && !latestBooks.value.length)
const showPopularSkeleton = computed(() => !popular.loaded.value && !popularBooks.value.length)
const showPopularEmpty = computed(() => popular.loaded.value && !popularBooks.value.length)
const showLatestSkeleton = computed(() => !latest.loaded.value && !latestBooks.value.length)
const showLatestEmpty = computed(() => latest.loaded.value && !latestBooks.value.length)
const latestEmptyMessage = computed(() => activeCategory.value
  ? t('taxonomy.emptyInCategory')
  : t('pages.literature.sections.empty'))
</script>

<template>
  <div>
    <ContentCategoryHeader
      v-if="activeCategory"
      :back-to="section.path"
      :back-label="t(section.labelKey)"
      :name="categoryName"
      :description="categoryDescription"
    />
    <EmptyState v-if="allEmpty && !activeCategory" :message="t('pages.common.empty')" />

    <div v-else class="space-y-10">
      <section v-if="!activeCategory" data-testid="literature-editorial">
        <header class="mb-4">
          <h2 class="text-xl font-bold text-slate-950">{{ t('pages.literature.shelves.popular.title') }}</h2>
          <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">{{ t('pages.literature.shelves.popular.subtitle') }}</p>
        </header>
        <div v-if="showPopularSkeleton" data-testid="literature-popular-skeleton" class="grid overflow-hidden rounded-[var(--md-sys-shape-extra-large)] border-y border-slate-200 lg:grid-cols-[minmax(0,1.25fr)_minmax(18rem,0.75fr)] dark:border-slate-800">
          <div data-testid="literature-popular-skeleton-content" class="grid min-h-72 grid-cols-1 items-start gap-5 p-5 sm:grid-cols-[minmax(12rem,0.65fr)_minmax(0,1.35fr)] sm:items-stretch sm:gap-0 sm:p-0">
            <div data-testid="literature-popular-skeleton-cover" class="ef-shimmer aspect-[3/4] w-full rounded-[var(--md-sys-shape-extra-large)] sm:aspect-auto sm:h-full sm:min-h-[26rem]" />
            <div class="flex min-w-0 flex-col gap-3 py-1 sm:p-8 xl:p-10">
              <div data-testid="literature-popular-skeleton-title" class="ef-shimmer h-10 w-3/4 rounded-[var(--md-sys-shape-extra-large)]" />
              <div data-testid="literature-popular-skeleton-summary" class="ef-shimmer h-24 w-full rounded-[var(--md-sys-shape-extra-large)]" />
              <div data-testid="literature-popular-skeleton-metrics" class="ef-shimmer mt-auto h-12 w-full rounded-[var(--md-sys-shape-extra-large)]" />
            </div>
          </div>
          <div class="space-y-3 p-5 lg:p-6">
            <div data-testid="literature-popular-skeleton-heading" class="ef-shimmer h-5 w-2/5 rounded-[var(--md-sys-shape-extra-large)]" />
            <div v-for="index in 6" :key="index" data-testid="literature-popular-skeleton-rank" class="ef-shimmer min-h-16 w-full rounded-[var(--md-sys-shape-extra-large)]" />
          </div>
        </div>
        <EmptyState v-else-if="showPopularEmpty" :message="t('pages.literature.shelves.popular.empty')" />
        <LiteratureFeatureCarousel v-else :items="carouselBooks" />
      </section>

      <!-- 分类态「本分类热门」横滚货架：前三名带名次徽章，与下方最新网格分层 -->
      <HorizontalShelf
        v-if="showCategoryPopular"
        data-testid="literature-category-popular-shelf"
        :title="t('taxonomy.popularInCategory')"
        :loading="!categoryPopular.loaded.value && !categoryPopularBooks.length"
      >
        <template #skeleton>
          <div class="flex gap-4 overflow-hidden" data-testid="literature-category-popular-skeleton">
            <div v-for="index in 4" :key="index" class="flex w-72 shrink-0 gap-3 sm:w-80">
              <div class="ef-shimmer aspect-[3/4] w-20 shrink-0 rounded-md" />
              <div class="flex-1 py-1">
                <div class="ef-shimmer h-4 w-3/4 rounded" />
                <div class="ef-shimmer mt-2 h-3 rounded" />
                <div class="ef-shimmer mt-2 h-3 w-2/3 rounded" />
              </div>
            </div>
          </div>
        </template>
        <div v-for="(book, index) in categoryPopularBooks" :key="book.id" class="w-72 shrink-0 sm:w-80">
          <LiteratureBookCard :data="book" :rank="index < 3 ? index + 1 : 0" />
        </div>
      </HorizontalShelf>

      <section data-testid="literature-latest">
        <header class="mb-4">
          <h2 class="text-xl font-bold text-slate-950">
            {{ activeCategory ? t('taxonomy.latestInCategory') : t('pages.literature.sections.latest') }}
          </h2>
          <p v-if="!activeCategory" class="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {{ t('pages.literature.sections.latestSubtext') }}
          </p>
        </header>

        <div v-if="showLatestSkeleton" data-testid="literature-skeleton" class="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          <LiteratureBookCardSkeleton v-for="index in 9" :key="index" plain />
        </div>
        <EmptyState v-else-if="showLatestEmpty" :message="latestEmptyMessage" />
        <template v-else>
          <div data-testid="literature-book-grid" class="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            <LiteratureBookCard v-for="book in latestBooks" :key="book.id" :data="book" />
            <LiteratureBookCardSkeleton v-for="index in (latest.loadingMore.value ? 4 : 0)" :key="`loading-${index}`" plain />
          </div>
          <InfiniteScrollSentinel
            data-testid="literature-feed-sentinel"
            silent-loading
            :has-more="latest.hasMore.value"
            :loading-more="latest.loadingMore.value"
            :auto-load="!latest.autoLoadExhausted.value"
            @load-more="latest.loadMore"
            @continue="latest.continueAutoLoad"
          />
        </template>
      </section>
    </div>
  </div>
</template>
