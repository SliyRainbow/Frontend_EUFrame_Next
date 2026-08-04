<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { gsap } from 'gsap'
import { useI18n, useRuntimeConfig } from '#imports'
import CardList from '../../components/content/common/CardList.vue'
import EmptyState from '../../components/content/common/EmptyState.vue'
import VideoCard from '../../components/content/cards/VideoCard.vue'
import VideoCardSkeleton from '../../components/content/skeletons/VideoCardSkeleton.vue'
import VideoHeroSkeleton from '../../components/content/skeletons/VideoHeroSkeleton.vue'
import InfiniteScrollSentinel from '../../components/content/common/InfiniteScrollSentinel.vue'
import { useContentFeed } from '../../composables/content/useContentFeed'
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
const feed = useContentFeed({
  type: 'video',
  sort: 'latest',
  size: 20,
  apiBase: config.public.apiBase,
  // 跨路由共享：从详情页返回时直接命中缓存的 items / cursor，不再触发骨架。
  cacheKey: 'video-feed:latest'
})
useFeedRevalidation(feed)

useSeo({
  title: () => t('seo.video.index.title'),
  description: () => t('seo.video.index.description')
})
const activeHeroIndex = ref(0)
let heroTimer: ReturnType<typeof setInterval> | null = null
const heroSideGridRef = ref<HTMLElement | null>(null)
const heroSideGridEntering = ref(false)
let heroSideGridTargets: HTMLElement[] = []
let heroSideGridRevealed = false
const items = computed(() => feed.items.value.map(mapContentToVideoCard))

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
  if (heroSlides.value.length < 2) return
  heroTimer = setInterval(() => {
    activeHeroIndex.value = (activeHeroIndex.value + 1) % heroSlides.value.length
  }, 5000)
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

watch(() => heroSlides.value.length, (length) => {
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
    <h1 class="sr-only">{{ t('pages.video.title') }}</h1>

    <section v-if="showContent" data-testid="video-hero" class="mt-3 grid gap-3 lg:grid-cols-[1.15fr_1.85fr]">
      <div
        v-if="activeHero"
        data-testid="video-hero-carousel"
        class="group relative aspect-video min-h-0 overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-slate-100 dark:bg-slate-800 lg:aspect-auto lg:h-full"
        @mouseenter="stopHeroAutoplay"
        @mouseleave="startHeroAutoplay"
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
        <div data-testid="video-hero-overlay" class="video-hero-overlay absolute inset-x-0 bottom-0 bg-black/70 p-4 text-white">
          <div class="mb-2 flex items-center gap-2 text-xs text-white/80">
            <span class="font-semibold">{{ t('pages.video.sections.featured') }}</span>
            <span>{{ t('pages.video.sections.subtext') }}</span>
          </div>
          <h2 data-testid="video-hero-title" class="line-clamp-2 text-lg font-bold leading-snug">{{ activeHero.title }}</h2>
          <div class="mt-3 flex gap-1.5">
            <button
              v-for="(item, index) in heroSlides"
              :key="item.id"
              type="button"
              :data-testid="`video-hero-indicator-${index}`"
              :data-active="index === activeHeroIndex ? 'true' : 'false'"
              class="h-1.5 rounded-full transition"
              :class="index === activeHeroIndex ? 'w-5 bg-white' : 'w-1.5 bg-white/50 hover:bg-white/80'"
              :aria-label="item.title"
              @click="setActiveHero(index)"
            />
          </div>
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
      <VideoHeroSkeleton />
      <section data-testid="video-list-skeleton" class="mt-3 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <VideoCardSkeleton v-for="i in 12" :key="i" />
      </section>
    </template>

    <EmptyState v-else-if="showEmpty" />

    <section v-if="showContent" class="mt-4">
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
        @load-more="feed.loadMore"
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

.video-hero-overlay [data-testid^="video-hero-indicator-"] {
  background-color: rgb(255 255 255 / 50%) !important;
}

.video-hero-overlay [data-testid^="video-hero-indicator-"]:hover {
  background-color: rgb(255 255 255 / 80%) !important;
}

.video-hero-overlay [data-testid^="video-hero-indicator-"][data-active="true"] {
  background-color: #fff !important;
}

.video-hero-side-grid-entering > * {
  opacity: 0;
}
</style>
