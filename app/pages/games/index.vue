<script setup lang="ts">
import { computed, onMounted, reactive, watch } from 'vue'
import { useI18n, useRoute, useRuntimeConfig } from '#imports'
import GameFeatureShowcase from '../../components/content/cards/GameFeatureShowcase.vue'
import GameCard from '../../components/content/cards/GameCard.vue'
import GameCardSkeleton from '../../components/content/skeletons/GameCardSkeleton.vue'
import EmptyState from '../../components/content/common/EmptyState.vue'
import HorizontalShelf from '../../components/content/common/HorizontalShelf.vue'
import InfiniteScrollSentinel from '../../components/content/common/InfiniteScrollSentinel.vue'
import ContentCategoryHeader from '../../components/content/common/ContentCategoryHeader.vue'
import { useContentFeed } from '../../composables/content/useContentFeed'
import { useContentCategory } from '../../composables/content/useContentCategory'
import { useFeedRevalidation } from '../../composables/content/useFeedRevalidation'
import { useSeo } from '../../composables/ui/useSeo'
import { mapContentToGameCard } from '../../features/content/presentation/content-feed-mappers'

const { t } = useI18n()
const config = useRuntimeConfig()
const route = useRoute()

function categoryFromQuery(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined
}
const activeCategory = computed(() => (typeof route.query.category === 'string' ? route.query.category : ''))
const { name: categoryName, description: categoryDescription, section } = useContentCategory('GAME', activeCategory)

const popular = useContentFeed({
  type: 'game',
  sort: 'trending',
  size: 8,
  apiBase: config.public.apiBase,
  cacheKey: 'game-discovery:popular'
})
// latest 随 ?category 过滤（子分类导航在全局侧栏）。
const latestOptions = reactive({
  type: 'game' as const,
  sort: 'latest' as const,
  size: 20,
  apiBase: config.public.apiBase,
  cacheKey: 'game-feed:latest',
  category: categoryFromQuery(route.query.category)
})
const latest = useContentFeed(latestOptions)
// 分类态「本分类热门」货架：独立数据槽（sort=trending + 同一 category），
// immediate=false——非分类态不请求，进入/直达分类页时才补拉。
const categoryPopularOptions = reactive({
  type: 'game' as const,
  sort: 'trending' as const,
  size: 12,
  apiBase: config.public.apiBase,
  cacheKey: 'game-feed:category-popular',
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
    : t('seo.games.title'),
  description: () => t('seo.games.description')
})

const popularGames = computed(() => popular.items.value.map(mapContentToGameCard))
const latestGames = computed(() => latest.items.value.map(mapContentToGameCard))
const categoryPopularGames = computed(() => categoryPopular.items.value.map(mapContentToGameCard))
// 热门货架只在分类态展示；加载失败或不足一排（<4）时整条隐藏，避免稀疏分类反而更显空。
const showCategoryPopular = computed(() => Boolean(activeCategory.value)
  && !categoryPopular.error.value
  && (!categoryPopular.loaded.value || categoryPopularGames.value.length >= 4))
const showcaseGames = computed(() => popularGames.value.slice(0, 6))
const allEmpty = computed(() => popular.loaded.value && latest.loaded.value && !popularGames.value.length && !latestGames.value.length)
const showPopularSkeleton = computed(() => !popular.loaded.value && !popularGames.value.length)
const showPopularEmpty = computed(() => popular.loaded.value && !popularGames.value.length)
const showLatestSkeleton = computed(() => !latest.loaded.value && !latestGames.value.length)
const showLatestEmpty = computed(() => latest.loaded.value && !latestGames.value.length)
const latestEmptyMessage = computed(() => activeCategory.value
  ? t('taxonomy.emptyInCategory')
  : t('pages.games.sections.empty'))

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
      <section v-if="!activeCategory" data-testid="games-showcase">
        <header class="mb-4">
          <h2 class="text-xl font-bold text-slate-950">{{ t('pages.games.shelves.popular.title') }}</h2>
          <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">{{ t('pages.games.shelves.popular.subtitle') }}</p>
        </header>

        <div v-if="showPopularSkeleton" data-testid="games-popular-skeleton" class="grid overflow-hidden rounded-[var(--md-sys-shape-extra-large)] border-y border-slate-200 bg-white lg:grid-cols-[minmax(0,1.6fr)_minmax(17rem,0.75fr)] dark:border-slate-800 dark:bg-slate-950">
          <div class="ef-shimmer h-64 sm:h-72 lg:h-[24rem]" />
          <div class="space-y-4 p-5">
            <div class="ef-shimmer h-6 w-1/3 rounded-[var(--md-sys-shape-extra-large)]" />
            <div class="ef-shimmer h-16 rounded-[var(--md-sys-shape-extra-large)]" />
            <div class="grid grid-cols-4 gap-2 pt-8">
              <div v-for="index in 4" :key="index" class="ef-shimmer aspect-video rounded-md" />
            </div>
          </div>
        </div>
        <EmptyState v-else-if="showPopularEmpty" :message="t('pages.games.shelves.popular.empty')" />
        <GameFeatureShowcase v-else :items="showcaseGames" />
      </section>

      <!-- 分类态「本分类热门」横滚货架：前三名带名次徽章，与下方最新网格分层 -->
      <HorizontalShelf
        v-if="showCategoryPopular"
        data-testid="games-category-popular-shelf"
        :title="t('taxonomy.popularInCategory')"
        :loading="!categoryPopular.loaded.value && !categoryPopularGames.length"
      >
        <template #skeleton>
          <div class="flex gap-4 overflow-hidden" data-testid="games-category-popular-skeleton">
            <div v-for="index in 6" :key="index" class="w-64 shrink-0 sm:w-72">
              <div class="ef-shimmer aspect-video rounded-xl" />
              <div class="ef-shimmer mt-2 h-4 rounded" />
              <div class="ef-shimmer mt-2 h-3 w-2/3 rounded" />
            </div>
          </div>
        </template>
        <div v-for="(game, index) in categoryPopularGames" :key="game.id" class="w-64 shrink-0 sm:w-72">
          <GameCard :data="game" :rank="index < 3 ? index + 1 : 0" />
        </div>
      </HorizontalShelf>

      <section data-testid="games-latest">
        <header class="mb-4">
          <h2 class="text-xl font-bold text-slate-950">
            {{ activeCategory ? t('taxonomy.latestInCategory') : t('pages.games.sections.latest') }}
          </h2>
          <p v-if="!activeCategory" class="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {{ t('pages.games.sections.latestSubtext') }}
          </p>
        </header>

        <div v-if="showLatestSkeleton" data-testid="games-skeleton" class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <GameCardSkeleton v-for="index in 8" :key="index" ratio="16:9" />
        </div>
        <EmptyState v-else-if="showLatestEmpty" :message="latestEmptyMessage" />
        <template v-else>
          <div data-testid="games-grid" class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            <GameCard v-for="game in latestGames" :key="game.id" :data="game" />
            <GameCardSkeleton v-for="index in (latest.loadingMore.value ? 4 : 0)" :key="`loading-${index}`" ratio="16:9" />
          </div>
          <InfiniteScrollSentinel
            data-testid="games-feed-sentinel"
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
