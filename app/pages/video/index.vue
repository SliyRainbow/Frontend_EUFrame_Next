<script setup lang="ts">
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from '#imports'
import MixedContentCard from '../../components/content/cards/MixedContentCard.vue'
import VideoCardSkeleton from '../../components/content/skeletons/VideoCardSkeleton.vue'
import VideoHeroSkeleton from '../../components/content/skeletons/VideoHeroSkeleton.vue'
import VideoFeatureCarousel from '../../components/content/cards/VideoFeatureCarousel.vue'
import ContentCategoryHeader from '../../components/content/common/ContentCategoryHeader.vue'
import ContentDiscoveryFeed from '../../components/content/common/ContentDiscoveryFeed.vue'
import { useContentHeroFeed } from '../../composables/content/useContentHeroFeed'
import { useContentDiscoveryFeed } from '../../composables/content/useContentDiscoveryFeed'
import { useContentDiscovery } from '../../composables/content/useContentDiscovery'
import { useSeo } from '../../composables/ui/useSeo'
import { useWaterfallGrid } from '../../composables/ui/useWaterfallGrid'
import { useVideoHeroHeight } from '../../composables/content/useVideoHeroHeight'
import { mapContentToVideoCard } from '../../features/content/presentation/content-feed-mappers'

const { t } = useI18n()
const { category: activeCategory, sort, name: categoryName, description: categoryDescription, section } = useContentDiscovery('VIDEO')

const sideGrid = ref<HTMLElement | null>(null)
useWaterfallGrid(sideGrid)
const heroHeight = useVideoHeroHeight(sideGrid)
const wideLayout = ref(false)
let wideLayoutQuery: MediaQueryList | null = null
const popularFeed = useContentHeroFeed('VIDEO', 5)
const discovery = useContentDiscoveryFeed('VIDEO', 20, {
  recommendationSize: 26,
  preloadRecommendations: () => !activeCategory.value && wideLayout.value
})

useSeo({
  title: () => categoryName.value
    ? t('taxonomy.seoTitle', { name: categoryName.value, section: t(section.labelKey) })
    : t('seo.video.index.title'),
  description: () => t('seo.video.index.description')
})
const activeHeroIndex = ref(0)
const popularItems = computed(() => popularFeed.items.value.map(mapContentToVideoCard))
const heroSlides = computed(() => popularItems.value.slice(0, 5))
const heroItems = computed(() => {
  const carouselIds = new Set(heroSlides.value.map(item => String(item.id)))
  return discovery.recommendations.items.value.filter(item => !carouselIds.has(String(item.id))).slice(0, 6)
})
const featuredIds = computed(() => !activeCategory.value && heroSlides.value.length && sort.value === 'recommended'
  && discovery.items.value.length > heroItems.value.length ? heroItems.value.map(item => String(item.id)) : [])

/** 当前页统一刷新；推荐列表与右侧卡片共用会话，避免重复请求互相替换排序。 */
async function refreshFeatured() {
  await Promise.allSettled([
    popularFeed.reshuffle(),
    sort.value !== 'recommended' && wideLayout.value ? discovery.recommendations.reshuffle() : undefined
  ])
  activeHeroIndex.value = 0
}
function syncWideLayout() {
  wideLayout.value = wideLayoutQuery?.matches ?? false
}

onMounted(() => {
  wideLayoutQuery = window.matchMedia?.('(min-width: 1280px)') ?? null
  syncWideLayout()
  wideLayoutQuery?.addEventListener('change', syncWideLayout)
})
onBeforeUnmount(() => {
  wideLayoutQuery?.removeEventListener('change', syncWideLayout)
})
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
    <h1 v-if="!activeCategory" class="sr-only">{{ t('pages.video.title') }}</h1>

    <section v-if="heroSlides.length && !activeCategory" data-testid="video-hero" class="video-hero-layout mt-3 grid items-start gap-3 xl:grid-cols-5" :style="heroHeight ? { '--video-hero-height': `${heroHeight}px` } : undefined">
      <VideoFeatureCarousel v-model:active-index="activeHeroIndex" :items="heroSlides" class="xl:col-span-2" />
      <div
        ref="sideGrid"
        data-testid="video-hero-side-grid"
        class="hidden items-start grid-cols-3 gap-3 xl:col-span-3 xl:grid"
      >
        <template v-if="!discovery.recommendations.loaded.value && !heroItems.length && !discovery.recommendations.error.value">
          <VideoCardSkeleton v-for="index in 6" :key="index" />
        </template>
        <LoadErrorState v-else-if="!heroItems.length && discovery.recommendations.error.value" data-testid="video-hero-side-error" compact class="col-span-3" :message="t('contentDiscovery.loadFailed')" :pending="discovery.recommendations.pending.value" @retry="discovery.recommendations.loadInitial" />
        <div v-else-if="!heroItems.length" data-testid="video-hero-side-empty" class="col-span-3 flex min-h-48 flex-col items-center justify-center gap-3 text-sm text-[var(--md-sys-color-on-surface-variant)]">
          <span>{{ t('contentDiscovery.empty') }}</span>
        </div>
        <MixedContentCard v-for="item in heroItems" :key="item.id" :item="item" flush />
      </div>
    </section>

    <!-- 骨架占位：首屏未拉到数据时显示 Hero + 卡片网格的整套骨架，
         避免 Hero 凭空冒出来造成版面抖动 -->
    <VideoHeroSkeleton v-if="!activeCategory && !popularFeed.loaded.value && !popularItems.length && !popularFeed.error.value" />
    <LoadErrorState v-if="!activeCategory && popularFeed.error.value && !popularItems.length" data-testid="video-popular-error" :message="t('common.loadFailed')" :pending="popularFeed.pending.value" @retry="popularFeed.loadInitial" />
    <ContentDiscoveryFeed type="VIDEO" :feed="discovery" :featured-ids="featuredIds" :refresh-featured="refreshFeatured" class="mt-8" />
  </div>
</template>
