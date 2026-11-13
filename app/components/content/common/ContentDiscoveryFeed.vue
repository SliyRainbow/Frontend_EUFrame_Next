<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from '#imports'
import type { ContentType } from '../../../features/content/api/content-taxonomy'
import { CONTENT_CARD_GRID_CLASSES } from '../../../features/content/presentation/content-card-layout'
import { useContentDiscovery } from '../../../composables/content/useContentDiscovery'
import { useContentDiscoveryFeed } from '../../../composables/content/useContentDiscoveryFeed'
import type { ContentFeedHandle } from '../../../composables/content/useContentFeed'
import { useWaterfallGrid } from '../../../composables/ui/useWaterfallGrid'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { scrollMainToWithCalibration } from '../../../utils/scroll-calibration'
import ContentFeedHeader from './ContentFeedHeader.vue'
import EmptyState from '../../ui/EmptyState.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import InfiniteScrollSentinel from './InfiniteScrollSentinel.vue'
import MixedContentCard from '../cards/MixedContentCard.vue'
import VideoCardSkeleton from '../skeletons/VideoCardSkeleton.vue'
import MusicMiniCardSkeleton from '../skeletons/MusicMiniCardSkeleton.vue'
import GameCardSkeleton from '../skeletons/GameCardSkeleton.vue'
import LiteratureBookCardSkeleton from '../skeletons/LiteratureBookCardSkeleton.vue'
import GalleryCardSkeleton from '../skeletons/GalleryCardSkeleton.vue'

const props = defineProps<{
  type: ContentType
  feed?: ContentFeedHandle
  featuredIds?: string[]
  refreshFeatured?: () => Promise<unknown>
}>()
const { t } = useI18n()
const { category, sort } = useContentDiscovery(props.type)
const size = props.type === 'MUSIC' ? 12 : props.type === 'GALLERY' ? 24 : 20
const feed = props.feed ?? useContentDiscoveryFeed(props.type, size)
const root = ref<HTMLElement | null>(null)
const grid = ref<HTMLElement | null>(null)
const refreshingPage = ref(false)
const featuredIds = computed(() => new Set(props.featuredIds ?? []))
const { sessionKey } = useAuthSession()
const failedAction = ref<'refresh' | 'more' | null>(null)
const scope = computed(() => `${sessionKey.value}:${category.value}:${sort.value}`)
const { scheduleRelayout } = useWaterfallGrid(grid)
watch(scope, () => { failedAction.value = null })
watch(feed.error, error => { if (!error) failedAction.value = null })
watch(featuredIds, () => { scheduleRelayout() })
const skeleton = computed(() => ({ VIDEO: VideoCardSkeleton, MUSIC: MusicMiniCardSkeleton, GAME: GameCardSkeleton,
  LITERATURE: LiteratureBookCardSkeleton, GALLERY: GalleryCardSkeleton })[props.type])
const layout = computed(() => CONTENT_CARD_GRID_CLASSES[props.type])

/** 筛选后从新结果开头继续阅读；异步内容高度变化沿用全站滚动校准。 */
async function scrollToResults() {
  await nextTick()
  const element = root.value
  const main = element?.closest<HTMLElement>('[data-testid="app-content"]')
  if (!element || !main) return
  const top = element.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop
  scrollMainToWithCalibration(main, Math.max(0, Math.ceil(top)))
}

async function refreshPage() {
  if (refreshingPage.value) return
  refreshingPage.value = true
  failedAction.value = null
  const requestedScope = scope.value
  try {
    const results = await Promise.allSettled([
      sort.value === 'recommended' ? feed.reshuffle() : feed.softRefresh(),
      !category.value ? props.refreshFeatured?.() : undefined
    ])
    if (requestedScope === scope.value) {
      if (results[0]?.status === 'rejected' || feed.error.value) failedAction.value = 'refresh'
      await scrollToResults()
    }
  } finally {
    refreshingPage.value = false
  }
}
async function loadMore(continueWindow = false) {
  const current = scope.value
  failedAction.value = null
  try {
    if (continueWindow) await feed.continueAutoLoad()
    else await feed.loadMore()
  } catch { if (current === scope.value) failedAction.value = 'more' }
}
</script>

<template>
  <section ref="root" data-testid="content-discovery-feed" :data-type="type" class="min-w-0">
    <ContentFeedHeader
      :type="type"
      :refreshing="refreshingPage"
      class="sticky -top-4 z-30 -mx-4 mb-4 bg-[var(--md-sys-color-surface)] px-4 py-3 sm:-top-5 sm:-mx-5 sm:px-5"
      @navigate="scrollToResults"
      @refresh="refreshPage"
    />
    <LoadErrorState v-if="feed.error.value && !feed.items.value.length" data-testid="content-discovery-error" :message="t('contentDiscovery.loadFailed')" :pending="feed.pending.value" @retry="feed.loadInitial" />
    <div v-else-if="!feed.loaded.value && !feed.items.value.length" data-testid="content-discovery-skeleton" :class="layout" aria-hidden="true">
      <component :is="skeleton" v-for="index in 12" :key="index" :class="type === 'GALLERY' ? 'mb-3.5 break-inside-avoid' : ''" />
    </div>
    <EmptyState v-else-if="!feed.items.value.length" :message="t(category ? 'taxonomy.emptyInCategory' : 'contentDiscovery.empty')" />
    <template v-else>
      <div ref="grid" data-testid="content-discovery-grid" :class="layout">
        <MixedContentCard v-for="item in feed.items.value" :key="item.id" :item="item" :flush="type !== 'GALLERY'" :class="featuredIds.has(String(item.id)) ? 'xl:hidden' : ''" />
        <component :is="skeleton" v-for="index in (feed.loadingMore.value ? 6 : 0)" :key="'loading-' + index" :class="type === 'GALLERY' ? 'mb-3.5 break-inside-avoid' : ''" />
      </div>
      <LoadErrorState v-if="failedAction || feed.error.value" data-testid="content-discovery-load-more-error" compact :message="t('contentDiscovery.loadFailed')" :pending="feed.loadingMore.value || refreshingPage" @retry="failedAction === 'more' ? loadMore() : refreshPage()" />
      <InfiniteScrollSentinel v-else data-testid="content-discovery-sentinel" silent-loading :has-more="feed.hasMore.value" :loading-more="feed.loadingMore.value" :auto-load="!feed.autoLoadExhausted.value" @load-more="loadMore()" @continue="loadMore(true)" />
    </template>
  </section>
</template>
