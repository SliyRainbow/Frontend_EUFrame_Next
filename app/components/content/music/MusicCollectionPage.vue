<script setup lang="ts">
import LoadErrorState from '../../ui/LoadErrorState.vue'
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import type { ContentFeedSort } from '../../../features/content/model/feed'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useContentFeed } from '../../../composables/content/useContentFeed'
import { useWaterfallGrid } from '../../../composables/ui/useWaterfallGrid'
import { mapContentToMusicTrack } from '../../../features/content/presentation/feedMappers'
import { MUSIC_CARD_GRID_CLASS } from '../../../features/content/presentation/cardLayout'
import PageHeader from '../../ui/PageHeader.vue'
import EmptyState from '../../ui/EmptyState.vue'
import InfiniteScrollSentinel from '../common/InfiniteScrollSentinel.vue'
import ContentFeedbackCard from '../../recommendation/ContentFeedbackCard.vue'
import MusicMiniCard from '../cards/MusicMiniCard.vue'
import MusicMiniCardSkeleton from '../skeletons/MusicMiniCardSkeleton.vue'

/**
 * 「查看全部」的两份榜单。地址（/music/explore/popular）与文案用这个 key，取数用它对应的排序：
 * 热门是随时间衰减的热度，和首页的「热门」货架同一口径。
 */
type MusicCollection = 'popular' | 'latest'
const COLLECTION_SORT: Record<MusicCollection, ContentFeedSort> = { popular: 'trending', latest: 'latest' }

const props = defineProps<{ collection: MusicCollection }>()
const { t, locale } = useI18n()
const config = useRuntimeConfig()

// 子分类筛选统一由 /music 首页 + 全局侧栏承担；本「查看全部」页只按榜单无差别列出。
const feed = useContentFeed({
  type: 'music',
  sort: COLLECTION_SORT[props.collection],
  size: 20,
  apiBase: config.public.apiBase,
  cacheKey: `music-feed:${props.collection}`
})
const { sessionKey } = useAuthSession()
watch(sessionKey, () => { void feed.loadInitial() }, { flush: 'post' })

const grid = ref<HTMLElement | null>(null)
const loadMoreError = ref(false)
useWaterfallGrid(grid)
const tracks = computed(() => feed.items.value.map((content, index) => mapContentToMusicTrack(content, index + 1, locale.value)))
const title = computed(() => t(`pages.music.collections.${props.collection}.title`))
const description = computed(() => t(`pages.music.collections.${props.collection}.description`))
const ranked = computed(() => props.collection === 'popular')
const showInitialLoading = computed(() => !feed.loaded.value && !tracks.value.length && !feed.error.value)
const showEmpty = computed(() => feed.loaded.value && !tracks.value.length && !feed.error.value)

async function loadMore(continueWindow = false) {
  loadMoreError.value = false
  try {
    if (continueWindow) await feed.continueAutoLoad()
    else await feed.loadMore()
  } catch {
    loadMoreError.value = true
  }
}
</script>

<template>
  <div data-testid="music-collection-page">
    <PageHeader icon="i-lucide-music" :title="title" :description="description">
      <template #actions>
        <NuxtLink to="/music" class="text-sm font-semibold text-slate-500 hover:text-blue-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 dark:text-slate-400 dark:hover:text-blue-400">{{ t('pages.music.collections.back') }}</NuxtLink>
      </template>
    </PageHeader>

    <nav :aria-label="t('pages.music.collections.navigation')" class="mb-3 flex gap-5 border-b border-slate-200 text-sm dark:border-slate-800">
      <NuxtLink to="/music/explore/popular" class="collection-tab" :class="collection === 'popular' ? 'is-active' : ''" :aria-current="collection === 'popular' ? 'page' : undefined">{{ t('pages.music.collections.popular.tab') }}</NuxtLink>
      <NuxtLink to="/music/explore/latest" class="collection-tab" :class="collection === 'latest' ? 'is-active' : ''" :aria-current="collection === 'latest' ? 'page' : undefined">{{ t('pages.music.collections.latest.tab') }}</NuxtLink>
    </nav>

    <LoadErrorState v-if="feed.error.value && !tracks.length" data-testid="music-collection-error" :message="t('common.loadFailed')" :pending="feed.pending.value" @retry="feed.loadInitial" />
    <section v-else-if="showInitialLoading" data-testid="music-collection-skeleton" :class="MUSIC_CARD_GRID_CLASS">
      <MusicMiniCardSkeleton v-for="index in 10" :key="index" />
    </section>

    <EmptyState v-else-if="showEmpty" plain :message="t(`pages.music.collections.${collection}.empty`)" />

    <template v-else>
      <section ref="grid" data-testid="music-collection-list" :class="MUSIC_CARD_GRID_CLASS">
        <ContentFeedbackCard v-for="(track, index) in tracks" :key="track.id" :item="feed.items.value[index]!">
          <MusicMiniCard :data="track" :rank="ranked ? track.rank : 0" />
        </ContentFeedbackCard>
        <MusicMiniCardSkeleton v-for="index in (feed.loadingMore.value ? 4 : 0)" :key="'loading-' + index" />
      </section>
      <LoadErrorState v-if="loadMoreError" data-testid="music-collection-load-more-error" compact :pending="feed.loadingMore.value" :message="t('pages.music.collections.loadMoreFailed')" @retry="loadMore" />
      <InfiniteScrollSentinel
        v-else
        data-testid="music-collection-sentinel"
        silent-loading
        :has-more="feed.hasMore.value"
        :loading-more="feed.loadingMore.value"
        :auto-load="!feed.autoLoadExhausted.value"
        @load-more="loadMore()"
        @continue="loadMore(true)"
      />
    </template>
  </div>
</template>

<style scoped>
.collection-tab{position:relative;padding:.65rem .1rem;color:var(--md-sys-color-on-surface-variant);font-weight:600;transition:color .16s,background-color .16s}.collection-tab:hover,.collection-tab.is-active{color:var(--md-sys-color-primary)}.collection-tab.is-active::after{position:absolute;inset-inline:0;bottom:-1px;height:2px;background:currentColor;content:""}
</style>
