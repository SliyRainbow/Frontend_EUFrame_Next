<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import PageHeader from '../../components/content/common/PageHeader.vue'
import CardList from '../../components/content/common/CardList.vue'
import EmptyState from '../../components/content/common/EmptyState.vue'
import VideoCard from '../../components/content/cards/VideoCard.vue'
import VideoCardSkeleton from '../../components/content/skeletons/VideoCardSkeleton.vue'
import VideoHeroSkeleton from '../../components/content/skeletons/VideoHeroSkeleton.vue'
import InfiniteScrollSentinel from '../../components/content/common/InfiniteScrollSentinel.vue'
import { useResourceFeed } from '../../composables/content/useResourceFeed'
import { useSeo } from '../../composables/ui/useSeo'
import { mapResourceToVideoCard } from '../../services/content/resource-feed-mappers'
import type { VideoCardData } from '../../types/content'

// loadMore 期间在 CardList 尾部追加几张骨架卡：与真实卡共用同一套 TransitionGroup
// 槽位，骨架 leave-active 走 position:absolute 抽离 flow，新卡在原位淡入——
// 视觉上是"骨架→真卡 原位替换"，而不是之前"底下一行骨架塌掉 + 上面冒出新卡"
// 那种空间断裂的"啪一下出现"。
type FeedSkeletonItem = { id: string; __skeleton: true }
type ListItem = VideoCardData | FeedSkeletonItem
function isSkeletonItem(item: ListItem): item is FeedSkeletonItem {
  return (item as FeedSkeletonItem).__skeleton === true
}

const { t } = useI18n()
const config = useRuntimeConfig()
const feed = useResourceFeed({
  type: 'video',
  sort: 'latest',
  size: 20,
  apiBase: config.public.apiBase,
  // 跨路由共享：从详情页返回时直接命中缓存的 items / cursor，不再触发骨架。
  cacheKey: 'video-feed:latest'
})

useSeo({
  title: () => t('seo.video.index.title'),
  description: () => t('seo.video.index.description')
})
const activeHeroIndex = ref(0)
let heroTimer: ReturnType<typeof setInterval> | null = null
const items = computed(() => feed.items.value.map(mapResourceToVideoCard))

// CardList 喂的"真卡 + loadMore 骨架"混合序列。骨架 id 用 `__skel_${i}`
// 唯一前缀避免与真卡 id 冲突（重复 key 会让 TransitionGroup 行为错乱）。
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

watch(() => heroSlides.value.length, (length) => {
  if (activeHeroIndex.value >= length) {
    activeHeroIndex.value = 0
  }
  startHeroAutoplay()
})

// useAsyncData 在 setup 阶段会自动初始化 feed（首次走 fetch、命中缓存则即时返回），
// 这里只负责轮播 timer 的启动 / 停止。
onMounted(() => {
  startHeroAutoplay()
})

onBeforeUnmount(() => {
  stopHeroAutoplay()
})
</script>

<template>
  <div>
    <PageHeader
      icon="i-lucide-video"
      :title="t('pages.video.title')"
      :description="t('pages.video.description')"
    />

    <section v-if="showContent" data-testid="video-hero" class="mt-3 grid gap-3 lg:grid-cols-[1.15fr_1.85fr]">
      <div
        v-if="activeHero"
        data-testid="video-hero-carousel"
        class="group relative aspect-video min-h-56 overflow-hidden rounded-lg bg-slate-100 ring-1 ring-slate-100 dark:bg-slate-800 dark:ring-slate-800 lg:aspect-auto lg:h-full"
        @mouseenter="stopHeroAutoplay"
        @mouseleave="startHeroAutoplay"
      >
        <img
          v-if="activeHero.coverUrl"
          data-testid="video-hero-cover"
          class="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
          :src="activeHero.coverUrl"
          :alt="activeHero.title"
        >
        <div
          v-else
          data-testid="video-hero-empty-cover"
          class="absolute inset-0 grid h-full w-full place-items-center text-slate-400 dark:text-slate-500"
        >
          <UIcon name="i-lucide-film" class="size-10" />
        </div>
        <div class="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-4 text-white">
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
              class="h-1.5 rounded-full transition"
              :class="index === activeHeroIndex ? 'w-5 bg-white' : 'w-1.5 bg-white/50 hover:bg-white/80'"
              :aria-label="item.title"
              @click="setActiveHero(index)"
            />
          </div>
        </div>
      </div>
      <div data-testid="video-hero-side-grid" class="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <VideoCard v-for="item in heroItems" :key="item.id" :data="item" />
      </div>
    </section>

    <!-- 骨架占位：首屏未拉到数据时显示 Hero + 卡片网格的整套骨架，
         避免 Hero 凭空冒出来造成版面抖动 -->
    <template v-if="showSkeleton">
      <VideoHeroSkeleton />
      <section data-testid="video-list-skeleton" class="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <VideoCardSkeleton v-for="i in 12" :key="i" />
      </section>
    </template>

    <EmptyState v-else-if="showEmpty" />

    <section v-if="showContent" class="mt-4">
      <CardList :items="listItems" variant="grid" animated>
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
