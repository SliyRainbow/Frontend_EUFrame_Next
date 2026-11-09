<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { gsap } from 'gsap'
import { useI18n, useRoute, useRuntimeConfig } from '#imports'
import CardList from '../../components/content/common/CardList.vue'
import EmptyState from '../../components/content/common/EmptyState.vue'
import VideoCard from '../../components/content/cards/VideoCard.vue'
import VideoCardSkeleton from '../../components/content/skeletons/VideoCardSkeleton.vue'
import VideoHeroSkeleton from '../../components/content/skeletons/VideoHeroSkeleton.vue'
import InfiniteScrollSentinel from '../../components/content/common/InfiniteScrollSentinel.vue'
import ContentCategoryHeader from '../../components/content/common/ContentCategoryHeader.vue'
import HorizontalShelf from '../../components/content/common/HorizontalShelf.vue'
import { useContentFeed } from '../../composables/content/useContentFeed'
import { useContentCategory } from '../../composables/content/useContentCategory'
import { useFeedRevalidation } from '../../composables/content/useFeedRevalidation'
import { useSeo } from '../../composables/ui/useSeo'
import { safeImageUrl } from '../../composables/ui/useSafeUrl'
import { mapContentToVideoCard } from '../../features/content/presentation/content-feed-mappers'
import type { VideoCardData } from '../../types/content'

type FeedSkeletonItem = { id: string; __skeleton: true }
type ListItem = VideoCardData | FeedSkeletonItem
function isSkeletonItem(item: ListItem): item is FeedSkeletonItem {
  return (item as FeedSkeletonItem).__skeleton === true
}

const { t } = useI18n()
const config = useRuntimeConfig()
const route = useRoute()

function categoryFromQuery(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined
}

// reactive：改 options.category 会改 useContentFeed 的指纹，从而切换到该分类的独立数据槽。
const feedOptions = reactive({
  type: 'video' as const,
  sort: 'latest' as const,
  size: 20,
  apiBase: config.public.apiBase,
  // 跨路由共享：从详情页返回时直接命中缓存的 items / cursor，不再触发骨架。
  cacheKey: 'video-feed:latest',
  category: categoryFromQuery(route.query.category)
})
const feed = useContentFeed(feedOptions)
useFeedRevalidation(feed)

// 子分类导航已上移到全局侧栏（?category=key）；本页只负责按 query 过滤。
const activeCategory = computed(() => (typeof route.query.category === 'string' ? route.query.category : ''))
// 解析当前子分类，供页头面包屑/标题与分类态 SEO 使用（复用侧栏已缓存的分类目录）。
const { name: categoryName, description: categoryDescription, section } = useContentCategory('VIDEO', activeCategory)

// 分类态的「本分类热门」货架：独立数据槽（sort=trending + 同一 category），
// immediate=false——非分类态不请求，进入/直达分类页时才补拉。
const popularOptions = reactive({
  type: 'video' as const,
  sort: 'trending' as const,
  size: 12,
  apiBase: config.public.apiBase,
  cacheKey: 'video-feed:popular',
  category: categoryFromQuery(route.query.category),
  immediate: false
})
const popularFeed = useContentFeed(popularOptions)
useFeedRevalidation(popularFeed, { active: () => Boolean(activeCategory.value) })

watch(() => route.query.category, (value) => {
  const category = categoryFromQuery(value)
  if (feedOptions.category === category) return
  feedOptions.category = category
  popularOptions.category = category
  // 指纹变化只创建空数据槽，需显式加载新分类的首屏。
  void feed.ensureLoaded()
  if (category) void popularFeed.ensureLoaded()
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
const heroSideGridRef = ref<HTMLElement | null>(null)
const heroSideGridEntering = ref(false)
let heroSideGridTargets: HTMLElement[] = []
let heroSideGridRevealed = false
const items = computed(() => feed.items.value.map(mapContentToVideoCard))
const popularItems = computed(() => popularFeed.items.value.map(mapContentToVideoCard))
// 热门货架只在分类态展示；加载失败或不足一排（<4）时整条隐藏，避免稀疏分类反而更显空。
const showPopularShelf = computed(() => Boolean(activeCategory.value)
  && !popularFeed.error.value
  && (!popularFeed.loaded.value || popularItems.value.length >= 4))

const listItems = computed<ListItem[]>(() => {
  const real: ListItem[] = items.value
  if (!feed.loadingMore.value) return real
  const skeletons: FeedSkeletonItem[] = []
  for (let i = 0; i < 4; i++) {
    skeletons.push({ id: `__skel_${i}`, __skeleton: true })
  }
  return [...real, ...skeletons]
})

const heroSlides = computed(() => items.value.slice(0, 5))
const activeHero = computed(() => heroSlides.value[activeHeroIndex.value])
const heroItems = computed(() => items.value.slice(1, 7))
const showContent = computed(() => items.value.length > 0)
// 骨架触发条件：未成功加载过 + 当前没数据。返回页面时 SWR 命中、loaded=true，
// 骨架自动跳过，避免"返回时再闪一次骨架"的体验回退。
const showSkeleton = computed(() => !feed.loaded.value && items.value.length === 0)
const showEmpty = computed(() => feed.loaded.value && items.value.length === 0)

function setActiveHero(index: number) {
  activeHeroIndex.value = index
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

async function revealHeroSideGrid() {
  if (heroSideGridRevealed || !heroItems.value.length) return
  await nextTick()

  const grid = heroSideGridRef.value
  if (!grid) return

  const cards = Array.from(grid.children).filter((child): child is HTMLElement => child instanceof HTMLElement)
  if (!cards.length) return

  heroSideGridRevealed = true
  heroSideGridTargets = cards
  heroSideGridEntering.value = true

  if (prefersReducedMotion()) {
    heroSideGridEntering.value = false
    return
  }

  gsap.fromTo(cards, { autoAlpha: 0, y: 14 }, {
    autoAlpha: 1,
    y: 0,
    duration: 0.42,
    stagger: 0.035,
    ease: 'power3.out',
    onComplete: () => {
      heroSideGridEntering.value = false
      requestAnimationFrame(() => {
        gsap.set(cards, { clearProps: 'opacity,transform,visibility' })
      })
    }
  })
}

watch([() => heroSlides.value.length, heroHovered, heroFocused], ([length]) => {
  if (activeHeroIndex.value >= length) {
    activeHeroIndex.value = 0
  }
  startHeroAutoplay()
})

watch(() => heroItems.value.length, () => {
  void revealHeroSideGrid()
}, { flush: 'post' })

// useAsyncData 在 setup 阶段会自动初始化 feed（首次走 fetch、命中缓存则即时返回），
// 这里只负责轮播 timer 的启动 / 停止。
onMounted(() => {
  startHeroAutoplay()
  void revealHeroSideGrid()
  // 直达/刷新分类落地页时主 feed 由 useAsyncData 自动初始化；
  // 热门货架是 immediate=false，这里补一次首屏加载。
  if (activeCategory.value) void popularFeed.ensureLoaded()
})

onBeforeUnmount(() => {
  stopHeroAutoplay()
  if (heroSideGridTargets.length) {
    gsap.killTweensOf(heroSideGridTargets)
    gsap.set(heroSideGridTargets, { clearProps: 'opacity,transform,visibility' })
  }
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

    <!-- 分类态「本分类热门」横向货架：前三名带排名徽章，与下方最新网格形成 热门/最新 分层；
         加载失败或不足一排时由 showPopularShelf 整条隐藏 -->
    <HorizontalShelf
      v-if="showPopularShelf"
      data-testid="video-category-popular-shelf"
      class="mt-4"
      :title="t('taxonomy.popularInCategory')"
      :loading="!popularFeed.loaded.value && !popularItems.length"
    >
      <template #skeleton>
        <div class="flex gap-4 overflow-hidden" data-testid="video-category-popular-skeleton">
          <div v-for="index in 6" :key="index" class="w-56 shrink-0 sm:w-64 xl:w-72">
            <div class="ef-shimmer aspect-video rounded-xl" />
            <div class="ef-shimmer mt-2 h-4 rounded" />
            <div class="ef-shimmer mt-2 h-3 w-2/3 rounded" />
          </div>
        </div>
      </template>
      <div v-for="(item, index) in popularItems" :key="item.id" class="w-56 shrink-0 sm:w-64 xl:w-72">
        <VideoCard :data="item" :rank="index < 3 ? index + 1 : 0" />
      </div>
    </HorizontalShelf>

    <section v-if="showContent && !activeCategory" data-testid="video-hero" class="mt-3 grid gap-3 lg:grid-cols-[1.15fr_1.85fr]">
      <div
        v-if="activeHero"
        data-testid="video-hero-carousel"
        class="group relative aspect-video min-h-0 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-slate-100 dark:bg-slate-800 lg:aspect-auto lg:h-full"
        @mouseenter="heroHovered = true"
        @mouseleave="heroHovered = false"
        @focusin="heroFocused = true"
        @focusout="handleHeroFocusOut"
      >
        <NuxtLink
          data-testid="video-hero-link"
          :to="`/video/${encodeURIComponent(activeHero.id)}`"
          :aria-label="activeHero.title"
          class="absolute inset-0 rounded-[inherit] focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[var(--md-sys-color-primary)]"
        >
          <img
            v-if="activeHero.coverUrl"
            data-testid="video-hero-cover"
            class="absolute inset-0 h-full w-full rounded-xl object-cover transition duration-300 group-hover:scale-[1.02]"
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
          <div data-testid="video-hero-overlay" class="video-hero-overlay absolute inset-x-0 bottom-0 bg-black/70 p-4 pb-12 text-white">
            <div class="mb-2 flex items-center gap-2 text-xs text-white/80">
              <span class="font-semibold">{{ t('pages.video.sections.featured') }}</span>
              <span>{{ t('pages.video.sections.subtext') }}</span>
            </div>
            <h2 data-testid="video-hero-title" class="line-clamp-2 text-lg font-bold leading-snug">{{ activeHero.title }}</h2>
          </div>
        </NuxtLink>
        <div class="video-hero-indicators absolute inset-x-4 bottom-3 flex items-center gap-1">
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
      <div
        ref="heroSideGridRef"
        data-testid="video-hero-side-grid"
        class="grid grid-cols-2 gap-3 sm:grid-cols-3"
        :class="heroSideGridEntering ? 'video-hero-side-grid-entering' : ''"
      >
        <VideoCard v-for="item in heroItems" :key="item.id" :data="item" />
      </div>
    </section>

    <!-- 骨架占位：首屏未拉到数据时显示 Hero + 卡片网格的整套骨架，
         避免 Hero 凭空冒出来造成版面抖动 -->
    <template v-if="showSkeleton">
      <!-- 分类筛选态隐藏精选 hero，骨架也随之只保留网格，避免切换分类时 hero 骨架闪烁 -->
      <VideoHeroSkeleton v-if="!activeCategory" />
      <section data-testid="video-list-skeleton" class="mt-3 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <VideoCardSkeleton v-for="i in 12" :key="i" />
      </section>
    </template>

    <EmptyState v-else-if="showEmpty" :message="activeCategory ? t('taxonomy.emptyInCategory') : undefined" />

    <section v-if="showContent" :class="activeCategory ? 'mt-8' : 'mt-4'">
      <h2 v-if="activeCategory" class="mb-4 text-xl font-bold text-slate-950">{{ t('taxonomy.latestInCategory') }}</h2>
      <CardList :items="listItems" variant="grid" animated grid-gap-class="gap-5">
        <template #default="{ item }">
          <VideoCardSkeleton v-if="isSkeletonItem(item)" />
          <VideoCard v-else :data="item" />
        </template>
      </CardList>
      <InfiniteScrollSentinel
        data-testid="video-feed-sentinel"
        silent-loading
        :has-more="feed.hasMore.value"
        :loading-more="feed.loadingMore.value"
        :auto-load="!feed.autoLoadExhausted.value"
        @load-more="feed.loadMore"
        @continue="feed.continueAutoLoad"
      />
    </section>
  </div>
</template>

<style scoped>
.video-hero-overlay {
  background-color: rgb(0 0 0 / 72%) !important;
  color: #fff !important;
}

.video-hero-overlay :where(*) {
  color: #fff !important;
}

.video-hero-indicators button > span {
  background-color: rgb(255 255 255 / 50%) !important;
}

.video-hero-indicators button:hover > span {
  background-color: rgb(255 255 255 / 80%) !important;
}

.video-hero-indicators button[data-active="true"] > span {
  background-color: #fff !important;
}

.video-hero-side-grid-entering > * {
  opacity: 0;
}
</style>
