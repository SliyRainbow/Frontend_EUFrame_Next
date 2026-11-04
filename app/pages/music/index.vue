<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n, useRoute, useRuntimeConfig } from '#imports'
import EmptyState from '../../components/content/common/EmptyState.vue'
import HorizontalShelf from '../../components/content/common/HorizontalShelf.vue'
import InfiniteScrollSentinel from '../../components/content/common/InfiniteScrollSentinel.vue'
import MusicMiniCard from '../../components/content/cards/MusicMiniCard.vue'
import MusicTrackCard from '../../components/content/cards/MusicTrackCard.vue'
import MusicTrackSkeleton from '../../components/content/skeletons/MusicTrackSkeleton.vue'
import ContentCategoryHeader from '../../components/content/common/ContentCategoryHeader.vue'
import { useContentFeed } from '../../composables/content/useContentFeed'
import { useContentCategory } from '../../composables/content/useContentCategory'
import { useFeedRevalidation } from '../../composables/content/useFeedRevalidation'
import { useSeo } from '../../composables/ui/useSeo'
import { fetchDiscoveryContent } from '../../features/content/api/content-discovery'
import { mapContentToMusicTrack } from '../../features/content/presentation/content-feed-mappers'
import type { ContentFeedItem } from '../../features/content/model/content-feed'

const { t } = useI18n()
const config = useRuntimeConfig()
const route = useRoute()

function categoryFromQuery(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined
}
const activeCategory = computed(() => (typeof route.query.category === 'string' ? route.query.category : ''))
const { name: categoryName, description: categoryDescription, section } = useContentCategory('MUSIC', activeCategory)

const popular = useContentFeed({ type: 'music', sort: 'trending', size: 12, apiBase: config.public.apiBase, cacheKey: 'music-discovery:popular' })
// latest 随 ?category 过滤：无分类时作「最新」货架，有分类时作纵向筛选列表（子分类导航在全局侧栏）。
const latestOptions = reactive({ type: 'music' as const, sort: 'latest' as const, size: 12, apiBase: config.public.apiBase, cacheKey: 'music-discovery:latest', category: categoryFromQuery(route.query.category) })
const latest = useContentFeed(latestOptions)
// 分类态「本分类热门」货架：独立数据槽（sort=trending + 同一 category），
// immediate=false——非分类态不请求，进入/直达分类页时才补拉。
const categoryPopularOptions = reactive({
  type: 'music' as const,
  sort: 'trending' as const,
  size: 12,
  apiBase: config.public.apiBase,
  cacheKey: 'music-feed:category-popular',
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
const randomItems = ref<ContentFeedItem[]>([])
const randomLoading = ref(false)
const randomLoaded = ref(false)
const randomError = ref<unknown>(null)

const popularTracks = computed(() => popular.items.value.map((content, index) => mapContentToMusicTrack(content, index + 1)))
const latestTracks = computed(() => latest.items.value.map((content, index) => mapContentToMusicTrack(content, index + 1)))
const categoryPopularTracks = computed(() => categoryPopular.items.value.map((content, index) => mapContentToMusicTrack(content, index + 1)))
// 热门货架只在分类态展示；加载失败或不足一排（<4）时整条隐藏，避免稀疏分类反而更显空。
const showCategoryPopular = computed(() => Boolean(activeCategory.value)
  && !categoryPopular.error.value
  && (!categoryPopular.loaded.value || categoryPopularTracks.value.length >= 4))
const randomTracks = computed(() => randomItems.value.map((content, index) => mapContentToMusicTrack(content, index + 1)))
const allCompleteEmpty = computed(() => popular.loaded.value && latest.loaded.value && randomLoaded.value && !popularTracks.value.length && !latestTracks.value.length && !randomTracks.value.length)
// 子分类筛选态（复用 latest feed 的分类数据槽）。
const showCategorySkeleton = computed(() => !latest.loaded.value && !latestTracks.value.length)
const showCategoryEmpty = computed(() => latest.loaded.value && !latestTracks.value.length)

async function shuffleRandom() {
  if (randomLoading.value) return
  randomLoading.value = true
  randomError.value = null
  try {
    randomItems.value = await fetchDiscoveryContent({ type: 'music', size: 12, apiBase: config.public.apiBase })
    randomLoaded.value = true
  } catch (error) {
    randomError.value = error
  } finally {
    randomLoading.value = false
  }
}

void shuffleRandom()
// 直达/刷新分类落地页时，分类热门货架（immediate=false）在这里补一次首屏加载。
onMounted(() => {
  if (activeCategory.value) void categoryPopular.ensureLoaded()
})
useSeo({
  title: () => categoryName.value
    ? t('taxonomy.seoTitle', { name: categoryName.value, section: t(section.labelKey) })
    : t('seo.music.title'),
  description: () => t('seo.music.description')
})
</script>

<template>
  <div>
    <h1 v-if="!activeCategory" class="sr-only">{{ t('pages.music.title') }}</h1>

    <!-- 子分类筛选：横幅页头 + 本分类热门货架 + 最新曲目列表 -->
    <div v-if="activeCategory" data-testid="music-category-view">
      <ContentCategoryHeader
        :back-to="section.path"
        :back-label="t(section.labelKey)"
        :name="categoryName"
        :description="categoryDescription"
      />

      <HorizontalShelf
        v-if="showCategoryPopular"
        data-testid="music-category-popular-shelf"
        class="mb-8"
        :title="t('taxonomy.popularInCategory')"
        :loading="!categoryPopular.loaded.value && !categoryPopularTracks.length"
      >
        <div v-for="(track, index) in categoryPopularTracks" :key="track.id" class="w-36 shrink-0 sm:w-40 xl:w-44 2xl:w-48">
          <MusicMiniCard :data="track" :rank="index < 3 ? index + 1 : 0" />
        </div>
      </HorizontalShelf>

      <h2 class="mb-3 text-xl font-bold text-slate-950">{{ t('taxonomy.latestInCategory') }}</h2>
      <section v-if="showCategorySkeleton" data-testid="music-category-skeleton" class="space-y-1">
        <MusicTrackSkeleton v-for="index in 10" :key="index" />
      </section>
      <EmptyState v-else-if="showCategoryEmpty" :message="t('taxonomy.emptyInCategory')" />
      <section v-else data-testid="music-category-list" class="divide-y divide-slate-100 dark:divide-slate-800/80">
        <MusicTrackCard v-for="track in latestTracks" :key="track.id" :data="track" />
        <div v-if="latest.loadingMore.value" data-testid="music-category-loading-more" class="space-y-1 py-1">
          <MusicTrackSkeleton v-for="index in 4" :key="index" />
        </div>
        <InfiniteScrollSentinel
          data-testid="music-category-sentinel"
          silent-loading
          :has-more="latest.hasMore.value"
          :loading-more="latest.loadingMore.value"
          :auto-load="!latest.autoLoadExhausted.value"
          @load-more="latest.loadMore"
          @continue="latest.continueAutoLoad"
        />
      </section>
    </div>

    <div v-else class="space-y-10">
      <HorizontalShelf
        data-testid="music-random-shelf"
        :title="t('pages.music.shelves.random.title')"
        :subtitle="t('pages.music.shelves.random.subtitle')"
        :header-only="allCompleteEmpty"
        :loading="!allCompleteEmpty && !randomTracks.length && (!randomLoaded || randomLoading)"
        :empty="!allCompleteEmpty && randomLoaded && !randomTracks.length"
        animated
      >
        <template #actions>
          <button type="button" data-testid="music-random-shuffle" class="inline-flex items-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 dark:bg-blue-300 dark:text-[var(--md-sys-color-on-primary)] dark:hover:bg-blue-200 dark:hover:text-[var(--md-sys-color-on-primary-container)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:opacity-60" :disabled="randomLoading" @click="shuffleRandom">
            <UIcon :name="randomLoading ? 'i-lucide-loader-2' : 'i-lucide-shuffle'" :class="randomLoading ? 'animate-spin motion-reduce:animate-none' : ''" />
            {{ randomLoading ? t('pages.music.shelves.random.loading') : t('pages.music.shelves.random.shuffle') }}
          </button>
        </template>
        <template #empty>{{ t('pages.music.shelves.random.empty') }}</template>
        <div v-for="track in randomTracks" :key="track.id" class="w-36 shrink-0 sm:w-40 xl:w-44 2xl:w-48">
          <MusicMiniCard :data="track" />
        </div>
      </HorizontalShelf>

      <HorizontalShelf
        data-testid="music-popular-shelf"
        :title="t('pages.music.shelves.popular.title')"
        :subtitle="t('pages.music.shelves.popular.subtitle')"
        :header-only="allCompleteEmpty"
        :loading="!allCompleteEmpty && !popular.loaded.value && !popularTracks.length"
        :empty="!allCompleteEmpty && popular.loaded.value && !popularTracks.length"
        animated
      >
        <template #actions><NuxtLink data-testid="music-popular-more" to="/music/explore/popular" class="text-sm font-semibold text-blue-600 hover:text-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 dark:text-blue-400 dark:hover:text-blue-300">{{ t('pages.music.viewAll') }}</NuxtLink></template>
        <template #empty>{{ t('pages.music.shelves.popular.empty') }}</template>
        <div v-for="(track, index) in popularTracks" :key="track.id" class="w-36 shrink-0 sm:w-40 xl:w-44 2xl:w-48">
          <MusicMiniCard :data="track" :rank="index + 1" />
        </div>
      </HorizontalShelf>

      <HorizontalShelf
        data-testid="music-latest-shelf"
        :title="t('pages.music.shelves.latest.title')"
        :subtitle="t('pages.music.shelves.latest.subtitle')"
        :header-only="allCompleteEmpty"
        :loading="!allCompleteEmpty && !latest.loaded.value && !latestTracks.length"
        :empty="!allCompleteEmpty && latest.loaded.value && !latestTracks.length"
        animated
      >
        <template #actions><NuxtLink data-testid="music-latest-more" to="/music/explore/latest" class="text-sm font-semibold text-blue-600 hover:text-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 dark:text-blue-400 dark:hover:text-blue-300">{{ t('pages.music.viewAll') }}</NuxtLink></template>
        <template #empty>{{ t('pages.music.shelves.latest.empty') }}</template>
        <div v-for="track in latestTracks" :key="track.id" class="w-36 shrink-0 sm:w-40 xl:w-44 2xl:w-48">
          <MusicMiniCard :data="track" />
        </div>
      </HorizontalShelf>
      <EmptyState v-if="allCompleteEmpty" :message="t('pages.common.empty')" />
    </div>
  </div>
</template>
