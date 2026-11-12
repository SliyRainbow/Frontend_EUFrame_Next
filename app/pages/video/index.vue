<script setup lang="ts">
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import MixedContentCard from '../../components/content/cards/MixedContentCard.vue'
import VideoCardSkeleton from '../../components/content/skeletons/VideoCardSkeleton.vue'
import VideoHeroSkeleton from '../../components/content/skeletons/VideoHeroSkeleton.vue'
import ContentCategoryHeader from '../../components/content/common/ContentCategoryHeader.vue'
import ContentDiscoveryFeed from '../../components/content/common/ContentDiscoveryFeed.vue'
import { useContentHeroFeed } from '../../composables/content/useContentHeroFeed'
import { useContentDiscoveryFeed } from '../../composables/content/useContentDiscoveryFeed'
import { useContentDiscovery } from '../../composables/content/useContentDiscovery'
import { useSeo } from '../../composables/ui/useSeo'
import { safeImageUrl } from '../../composables/ui/useSafeUrl'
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
const heroHovered = ref(false)
const heroFocused = ref(false)
let heroTimer: ReturnType<typeof setInterval> | null = null
const popularItems = computed(() => popularFeed.items.value.map(mapContentToVideoCard))
const heroSlides = computed(() => popularItems.value.slice(0, 5))
const activeHero = computed(() => heroSlides.value[activeHeroIndex.value])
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
function setActiveHero(index: number) {
  if (index < 0 || index >= heroSlides.value.length) return
  activeHeroIndex.value = index
  startHeroAutoplay()
}

function moveHero(direction: -1 | 1) {
  const count = heroSlides.value.length
  if (count > 1) setActiveHero((activeHeroIndex.value + direction + count) % count)
}

function stopHeroAutoplay() {
  if (heroTimer) {
    clearInterval(heroTimer)
    heroTimer = null
  }
}

function startHeroAutoplay() {
  stopHeroAutoplay()
  if (typeof window === 'undefined' || heroSlides.value.length < 2 || heroHovered.value || heroFocused.value || prefersReducedMotion()) return
  heroTimer = setInterval(() => {
    activeHeroIndex.value = (activeHeroIndex.value + 1) % heroSlides.value.length
  }, 5000)
}

function handleHeroFocusOut(event: FocusEvent) {
  heroFocused.value = event.currentTarget instanceof HTMLElement && event.relatedTarget instanceof Node
    && event.currentTarget.contains(event.relatedTarget)
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

watch([() => heroSlides.value.length, heroHovered, heroFocused], ([length]) => {
  if (activeHeroIndex.value >= length) {
    activeHeroIndex.value = 0
  }
  startHeroAutoplay()
})

function syncWideLayout() {
  wideLayout.value = wideLayoutQuery?.matches ?? false
}

onMounted(() => {
  wideLayoutQuery = window.matchMedia?.('(min-width: 1280px)') ?? null
  syncWideLayout()
  wideLayoutQuery?.addEventListener('change', syncWideLayout)
  startHeroAutoplay()
})
onBeforeUnmount(() => {
  wideLayoutQuery?.removeEventListener('change', syncWideLayout)
  stopHeroAutoplay()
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
      <div
        v-if="activeHero"
        data-testid="video-hero-carousel"
        class="video-hero-layout__carousel carousel-hover-region group relative flex min-h-0 flex-col overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] xl:col-span-2"
        @mouseenter="heroHovered = true"
        @mouseleave="heroHovered = false"
        @focusin="heroFocused = true"
        @focusout="handleHeroFocusOut"
        @keydown.left.prevent="moveHero(-1)"
        @keydown.right.prevent="moveHero(1)"
      >
        <div data-testid="video-hero-frame" class="video-hero-layout__frame relative aspect-video w-full shrink-0 overflow-hidden bg-[var(--md-sys-color-surface-container)]">
          <NuxtLink
            data-testid="video-hero-link"
            :to="`/video/${encodeURIComponent(activeHero.id)}`"
            :aria-label="activeHero.title"
            class="absolute inset-0 z-10 rounded-[inherit] focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[var(--md-sys-color-primary)]"
          />
          <img
            v-if="activeHero.coverUrl"
            data-testid="video-hero-cover"
            class="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-[1.02] motion-reduce:transition-none"
            :src="safeImageUrl(activeHero.coverUrl)"
            :alt="activeHero.title"
          >
          <div
            v-else
            data-testid="video-hero-empty-cover"
            class="absolute inset-0 grid h-full w-full place-items-center text-slate-400 dark:text-slate-500"
          >
            <UIcon name="i-lucide-film" class="size-10" />
          </div>
          <button v-if="heroSlides.length > 1" type="button" data-testid="video-hero-previous" class="carousel-hover-control video-hero-arrow left-3" :aria-label="t('videoCarousel.previous')" @click="moveHero(-1)">
            <UIcon name="i-lucide-chevron-left" class="size-5" />
          </button>
          <button v-if="heroSlides.length > 1" type="button" data-testid="video-hero-next" class="carousel-hover-control video-hero-arrow right-3" :aria-label="t('videoCarousel.next')" @click="moveHero(1)">
            <UIcon name="i-lucide-chevron-right" class="size-5" />
          </button>
          <div class="video-hero-indicators absolute bottom-2 left-3 z-20 flex max-w-[calc(100%-1.5rem)] items-center gap-1 rounded-full bg-black/60 px-1">
            <button
              v-for="(item, index) in heroSlides"
              :key="item.id"
              type="button"
              :data-testid="`video-hero-indicator-${index}`"
              :data-active="index === activeHeroIndex ? 'true' : 'false'"
              :aria-pressed="index === activeHeroIndex"
              class="flex size-6 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-white"
              :aria-label="item.title"
              @click="setActiveHero(index)"
            ><span class="h-1.5 rounded-full transition-all motion-reduce:transition-none" :class="index === activeHeroIndex ? 'w-5 bg-white' : 'w-1.5 bg-white/50'" aria-hidden="true" /></button>
          </div>
        </div>
        <div class="video-hero-layout__caption p-4">
          <NuxtLink :to="`/video/${encodeURIComponent(activeHero.id)}`" class="hover:text-[var(--md-sys-color-primary)] focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)]">
            <h2 data-testid="video-hero-title" class="line-clamp-2 break-words text-base font-semibold leading-6 text-[var(--md-sys-color-on-surface)]">{{ activeHero.title }}</h2>
          </NuxtLink>
        </div>
      </div>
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

<style src="../../assets/css/video-hero-layout.css" />

<style scoped>
.video-hero-arrow {
  position: absolute;
  z-index: 20;
  top: 50%;
  display: grid;
  width: 2.5rem;
  height: 2.5rem;
  transform: translateY(-50%);
  place-items: center;
  border-radius: var(--md-sys-shape-full);
  background: rgb(0 0 0 / 72%);
  color: #fff;
  backdrop-filter: blur(6px);
}
.video-hero-arrow:hover { background: rgb(0 0 0 / 92%); }
.video-hero-arrow:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }

.video-hero-indicators button > span {
  background-color: rgb(255 255 255 / 50%) !important;
}

.video-hero-indicators button:hover > span {
  background-color: rgb(255 255 255 / 80%) !important;
}

.video-hero-indicators button[data-active="true"] > span {
  background-color: #fff !important;
}

</style>
