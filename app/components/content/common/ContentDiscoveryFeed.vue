<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import type { ContentType } from '../../../features/content/api/taxonomy'
import { CONTENT_CARD_GRID_CLASSES } from '../../../features/content/presentation/cardLayout'
import { useContentDiscovery } from '../../../composables/content/useContentDiscovery'
import { useContentDiscoveryFeed } from '../../../composables/content/useContentDiscoveryFeed'
import type { ContentFeedHandle } from '../../../composables/content/useContentFeed'
import { useWaterfallGrid } from '../../../composables/ui/useWaterfallGrid'
import { useReducedMotion } from '../../../composables/ui/useReducedMotion'
import { useRequestScope, type ScopedRequest } from '../../../composables/ui/useRequestScope'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRecommendationImpressions } from '../../../composables/recommendation/useRecommendationImpressions'
import { scrollMainToWithCalibration } from '../../../utils/scrollCalibration'
import { scrollMainTo, suspendScrollAnchoring } from '../../../utils/scrollNavigation'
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
}>()
const { t } = useI18n()
const { category, sort } = useContentDiscovery(props.type)
const size = props.type === 'MUSIC' ? 12 : props.type === 'GALLERY' ? 24 : 20
const feed = props.feed ?? useContentDiscoveryFeed(props.type, size)
const root = ref<HTMLElement | null>(null)
useRecommendationImpressions(root, () => feed.items.value)
const resultsElement = ref<HTMLElement | null>(null)
const headerAnchor = ref<HTMLElement | null>(null)
const stickySentinel = ref<HTMLElement | null>(null)
const headerStuck = ref(false)
let stickyContainer: HTMLElement | null = null
let stickyResizeObserver: ResizeObserver | null = null

function syncHeaderStuck() {
  const sentinel = stickySentinel.value
  const container = stickyContainer
  if (!sentinel || !container) return
  headerStuck.value = sentinel.getBoundingClientRect().bottom <= container.getBoundingClientRect().top + 0.5
}

onMounted(() => {
  const sentinel = stickySentinel.value
  if (!sentinel) return
  stickyContainer = sentinel.closest<HTMLElement>('[data-testid="app-content"]')
  if (!stickyContainer) return
  stickyContainer.addEventListener('scroll', syncHeaderStuck, { passive: true })
  if (typeof ResizeObserver !== 'undefined') {
    stickyResizeObserver = new ResizeObserver(syncHeaderStuck)
    stickyResizeObserver.observe(stickyContainer)
  }
  syncHeaderStuck()
})

onBeforeUnmount(() => {
  stickyContainer?.removeEventListener('scroll', syncHeaderStuck)
  stickyContainer = null
  stickyResizeObserver?.disconnect()
  stickyResizeObserver = null
})
const grid = ref<HTMLElement | null>(null)
const refreshing = ref(false)
const { sessionKey } = useAuthSession()
const failedAction = ref<'refresh' | 'more' | null>(null)
const scope = computed(() => `${sessionKey.value}:${category.value}:${sort.value}`)
const refreshRequests = useRequestScope(scope)
const reducedMotion = useReducedMotion()
useWaterfallGrid(grid)
watch(scope, () => { failedAction.value = null })
watch(feed.error, (error) => { if (!error) failedAction.value = null })
const skeleton = computed(() => ({ VIDEO: VideoCardSkeleton, MUSIC: MusicMiniCardSkeleton, GAME: GameCardSkeleton,
  LITERATURE: LiteratureBookCardSkeleton, GALLERY: GalleryCardSkeleton })[props.type])
const layout = computed(() => CONTENT_CARD_GRID_CLASSES[props.type])

/** 筛选后从新结果开头继续阅读；异步内容高度变化沿用全站滚动校准。 */
async function scrollToResults() {
  refreshRequests.invalidate()
  await nextTick()
  const element = resultsElement.value
  const main = element?.closest<HTMLElement>('[data-testid="app-content"]')
  if (!element || !main) return
  scrollMainToWithCalibration(main, Math.max(0, Math.ceil(resultsTop(main))))
}

/** 使用不随吸顶移动的起点，保持分页刷新与筛选后的定位一致。 */
function resultsTop(main: HTMLElement): number {
  const element = headerAnchor.value ?? resultsElement.value
  if (!element) return main.scrollTop
  return main.scrollTop + element.getBoundingClientRect().top - main.getBoundingClientRect().top - main.clientTop
}

function firstVisibleItem(): HTMLElement | undefined {
  const container = grid.value
  return Array.from(container?.children ?? []).find((element): element is HTMLElement =>
    element instanceof HTMLElement && element.getClientRects().length > 0)
}

async function revealRefreshStart(request: ScopedRequest): Promise<boolean> {
  await nextTick()
  if (!request.current()) return false
  const start = headerAnchor.value ?? resultsElement.value
  const main = root.value?.closest<HTMLElement>('[data-testid="app-content"]')
  if (!start || !main || !main.contains(start)) return true
  const bounds = start.getBoundingClientRect()
  const viewport = main.getBoundingClientRect()
  const first = firstVisibleItem()?.getBoundingClientRect() ?? bounds
  const bottomInset = Number.parseFloat(getComputedStyle(main).scrollPaddingBottom) || 0
  const availableHeight = Math.max(1, main.clientHeight - bottomInset)
  const visibleEnd = Math.min(first.bottom, first.top + availableHeight)
  if (bounds.top >= viewport.top - 1 && visibleEnd <= viewport.bottom - bottomInset + 1) return true
  // 短屏优先保证探索列表的首条结果可读。
  const extra = Math.max(0, Math.min(first.bottom - bounds.top - availableHeight, first.top - bounds.top))
  const top = main.scrollTop + bounds.top - viewport.top - main.clientTop + extra
  return scrollMainTo(main, Math.ceil(top), { signal: request.signal, reducedMotion: reducedMotion.value })
}

async function refreshFeed(event?: MouseEvent) {
  if (refreshing.value) return
  refreshing.value = true
  failedAction.value = null
  const request = refreshRequests.begin(true)
  const main = root.value?.closest<HTMLElement>('[data-testid="app-content"]')
  const restoreAnchoring = main ? suspendScrollAnchoring(main, request.signal) : undefined
  const keyboardTrigger = event?.detail === 0 && event.target instanceof HTMLElement ? event.target : null
  try {
    // 先返回探索起点，再替换分页内容，避免列表缩短时截断滚动位置。
    if (!await revealRefreshStart(request) || !request.current()) return
    await (sort.value === 'recommended' ? feed.reshuffle() : feed.softRefresh())
    if (!request.current()) return
    if (feed.error.value) { failedAction.value = 'refresh'; return }
    await nextTick()
    if (request.current() && keyboardTrigger === document.activeElement) {
      firstVisibleItem()?.querySelector<HTMLElement>('a[href]')?.focus({ preventScroll: true })
    }
  } catch {
    if (request.current()) failedAction.value = 'refresh'
  } finally {
    restoreAnchoring?.()
    request.finish()
    refreshing.value = false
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
    <div ref="resultsElement" data-testid="content-discovery-results" class="relative min-w-0">
      <div data-testid="content-feed-intro" class="mx-auto mb-1 w-full max-w-[96rem]">
        <h2 data-testid="content-feed-heading" class="text-lg font-bold tracking-tight text-[var(--md-sys-color-on-surface)]">
          {{ t(`contentDiscovery.titles.${type}`) }}
        </h2>
        <p class="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t(`contentDiscovery.descriptions.${type}`) }}
        </p>
      </div>
      <div ref="stickySentinel" aria-hidden="true" class="pointer-events-none h-px w-full" />
      <span ref="headerAnchor" class="pointer-events-none block h-0 w-full" aria-hidden="true" />
      <ContentFeedHeader
        :type="type"
        :refreshing="refreshing"
        :stuck="headerStuck"
        @navigate="scrollToResults"
        @refresh="refreshFeed"
      />
      <div class="mx-auto w-full max-w-[96rem]">
        <LoadErrorState v-if="feed.error.value && !feed.items.value.length" data-testid="content-discovery-error" :message="t('contentDiscovery.loadFailed')" :pending="feed.pending.value" @retry="feed.loadInitial" />
        <div v-else-if="!feed.loaded.value && !feed.items.value.length" data-testid="content-discovery-skeleton" :class="layout" aria-hidden="true">
          <component :is="skeleton" v-for="index in 12" :key="index" />
        </div>
        <div v-else-if="!feed.items.value.length">
          <EmptyState plain :message="t(sort === 'recommended' ? 'contentDiscovery.emptyRecommendations' : category ? 'taxonomy.emptyInCategory' : 'contentDiscovery.empty')" />
        </div>
        <template v-else>
          <div ref="grid" data-testid="content-discovery-grid" :class="layout">
            <MixedContentCard v-for="item in feed.items.value" :key="item.id" :item="item" flush />
            <component :is="skeleton" v-for="index in (feed.loadingMore.value ? 6 : 0)" :key="'loading-' + index" />
          </div>
          <LoadErrorState v-if="failedAction || feed.error.value" data-testid="content-discovery-load-more-error" compact :message="t('contentDiscovery.loadFailed')" :pending="feed.loadingMore.value || refreshing" @retry="failedAction === 'more' ? loadMore() : refreshFeed()" />
          <InfiniteScrollSentinel v-else data-testid="content-discovery-sentinel" silent-loading :has-more="feed.hasMore.value" :loading-more="feed.loadingMore.value" :auto-load="!feed.autoLoadExhausted.value" @load-more="loadMore()" @continue="loadMore(true)" />
        </template>
      </div>
    </div>
  </section>
</template>
