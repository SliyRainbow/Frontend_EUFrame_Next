<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import type { ContentFeedSort } from '../../../features/content/model/content-feed'
import { useContentFeed } from '../../../composables/content/useContentFeed'
import { useFeedRevalidation } from '../../../composables/content/useFeedRevalidation'
import { mapContentToMusicTrack } from '../../../features/content/presentation/content-feed-mappers'
import PageHeader from '../common/PageHeader.vue'
import EmptyState from '../common/EmptyState.vue'
import InfiniteScrollSentinel from '../common/InfiniteScrollSentinel.vue'
import MusicTrackCard from '../cards/MusicTrackCard.vue'
import MusicTrackSkeleton from '../skeletons/MusicTrackSkeleton.vue'

/**
 * 「查看全部」的两份榜单。地址（/music/explore/popular）与文案用这个 key，取数用它对应的排序：
 * 热门是随时间衰减的热度，和首页的「热门」货架同一口径。
 */
type MusicCollection = 'popular' | 'latest'
const COLLECTION_SORT: Record<MusicCollection, ContentFeedSort> = { popular: 'trending', latest: 'latest' }

const props = defineProps<{ collection: MusicCollection }>()
const { t } = useI18n()
const config = useRuntimeConfig()

// 子分类筛选统一由 /music 首页 + 全局侧栏承担；本「查看全部」页只按榜单无差别列出。
const feed = useContentFeed({
  type: 'music',
  sort: COLLECTION_SORT[props.collection],
  size: 20,
  apiBase: config.public.apiBase,
  cacheKey: `music-feed:${props.collection}`
})
useFeedRevalidation(feed)

const loadMoreError = ref(false)
const tracks = computed(() => feed.items.value.map((content, index) => mapContentToMusicTrack(content, index + 1)))
const title = computed(() => t(`pages.music.collections.${props.collection}.title`))
const description = computed(() => t(`pages.music.collections.${props.collection}.description`))
const ranked = computed(() => props.collection === 'popular')
const showInitialLoading = computed(() => !feed.loaded.value && !tracks.value.length)
const showEmpty = computed(() => feed.loaded.value && !tracks.value.length)

async function loadMore() {
  loadMoreError.value = false
  try {
    await feed.loadMore()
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

    <section v-if="showInitialLoading" data-testid="music-collection-skeleton" class="space-y-1">
      <MusicTrackSkeleton v-for="index in 10" :key="index" />
    </section>

    <EmptyState v-else-if="showEmpty" :message="t(`pages.music.collections.${collection}.empty`)" />

    <section v-else data-testid="music-collection-list" class="divide-y divide-slate-100 dark:divide-slate-800/80">
      <MusicTrackCard v-for="track in tracks" :key="track.id" :data="track" :show-rank="ranked" />
      <div v-if="feed.loadingMore.value" data-testid="music-collection-loading-more" class="space-y-1 py-1">
        <MusicTrackSkeleton v-for="index in 4" :key="index" :show-rank="ranked" />
      </div>
      <div v-if="loadMoreError" data-testid="music-collection-load-more-error" role="status" class="py-5 text-center text-sm text-red-600 dark:text-red-300">
        <span>{{ t('pages.music.collections.loadMoreFailed') }}</span>
        <button type="button" class="ml-2 font-semibold text-blue-600 hover:text-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 dark:text-blue-400" @click="loadMore">{{ t('pages.music.collections.retry') }}</button>
      </div>
      <InfiniteScrollSentinel
        v-if="!loadMoreError"
        data-testid="music-collection-sentinel"
        silent-loading
        :has-more="feed.hasMore.value"
        :loading-more="feed.loadingMore.value"
        :auto-load="!feed.autoLoadExhausted.value"
        @load-more="loadMore"
        @continue="feed.continueAutoLoad"
      />
    </section>
  </div>
</template>

<style scoped>
.collection-tab{position:relative;padding:.65rem .1rem;color:var(--md-sys-color-on-surface-variant);font-weight:600;transition:color .16s,background-color .16s}.collection-tab:hover,.collection-tab.is-active{color:var(--md-sys-color-primary)}.collection-tab.is-active::after{position:absolute;inset-inline:0;bottom:-1px;height:2px;background:currentColor;content:""}
</style>
