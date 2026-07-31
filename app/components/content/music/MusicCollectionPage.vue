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

const props = defineProps<{ sort: ContentFeedSort }>()
const { t } = useI18n()
const config = useRuntimeConfig()
const feed = useContentFeed({ type: 'music', sort: props.sort, size: 20, apiBase: config.public.apiBase, cacheKey: `music-feed:${props.sort}` })
useFeedRevalidation(feed)
const loadMoreError = ref(false)
const tracks = computed(() => feed.items.value.map((content, index) => mapContentToMusicTrack(content, index + 1)))
const title = computed(() => t(`pages.music.collections.${props.sort}.title`))
const description = computed(() => t(`pages.music.collections.${props.sort}.description`))
const showInitialLoading = computed(() => !feed.loaded.value && !feed.error.value && !tracks.value.length)
const showInitialError = computed(() => Boolean(feed.error.value) && !tracks.value.length)
const showEmpty = computed(() => feed.loaded.value && !feed.error.value && !tracks.value.length)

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
      <NuxtLink to="/music/explore/popular" class="collection-tab" :class="sort === 'popular' ? 'is-active' : ''" :aria-current="sort === 'popular' ? 'page' : undefined">{{ t('pages.music.collections.popular.tab') }}</NuxtLink>
      <NuxtLink to="/music/explore/latest" class="collection-tab" :class="sort === 'latest' ? 'is-active' : ''" :aria-current="sort === 'latest' ? 'page' : undefined">{{ t('pages.music.collections.latest.tab') }}</NuxtLink>
    </nav>

    <section v-if="showInitialLoading" data-testid="music-collection-skeleton" class="space-y-1">
      <MusicTrackSkeleton v-for="index in 10" :key="index" />
    </section>

    <section v-else-if="showInitialError" data-testid="music-collection-error" role="alert" class="border-y border-red-200 py-10 text-center text-sm text-red-700 dark:border-red-900/70 dark:text-red-300">
      <p>{{ t('pages.music.collections.loadFailed') }}</p>
      <button type="button" class="mt-3 font-semibold text-blue-600 hover:text-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 dark:text-blue-400" @click="feed.loadInitial">{{ t('pages.music.collections.retry') }}</button>
    </section>

    <EmptyState v-else-if="showEmpty" :message="t(`pages.music.collections.${sort}.empty`)" />

    <section v-else data-testid="music-collection-list" class="divide-y divide-slate-100 dark:divide-slate-800/80">
      <MusicTrackCard v-for="track in tracks" :key="track.id" :data="track" :show-rank="sort === 'popular'" />
      <div v-if="feed.loadingMore.value" data-testid="music-collection-loading-more" class="space-y-1 py-1">
        <MusicTrackSkeleton v-for="index in 4" :key="index" :show-rank="sort === 'popular'" />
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
        @load-more="loadMore"
      />
    </section>
  </div>
</template>

<style scoped>
.collection-tab{position:relative;padding:.65rem .1rem;color:rgb(100 116 139);font-weight:600;transition:color .16s}.collection-tab:hover{color:rgb(37 99 235)}.collection-tab:focus-visible{outline:2px solid rgb(59 130 246);outline-offset:2px}.collection-tab.is-active{color:rgb(37 99 235)}.collection-tab.is-active::after{position:absolute;inset-inline:0;bottom:-1px;height:2px;background:currentColor;content:""}.dark .collection-tab{color:rgb(148 163 184)}.dark .collection-tab:hover,.dark .collection-tab.is-active{color:rgb(96 165 250)}
</style>
