<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import EmptyState from '../../components/content/common/EmptyState.vue'
import HorizontalShelf from '../../components/content/common/HorizontalShelf.vue'
import MusicMiniCard from '../../components/content/cards/MusicMiniCard.vue'
import { useContentFeed } from '../../composables/content/useContentFeed'
import { useFeedRevalidation } from '../../composables/content/useFeedRevalidation'
import { useSeo } from '../../composables/ui/useSeo'
import { fetchDiscoveryContent } from '../../features/content/api/content-discovery'
import { mapContentToMusicTrack } from '../../features/content/presentation/content-feed-mappers'
import type { ContentFeedItem } from '../../features/content/model/content-feed'

const { t } = useI18n()
const config = useRuntimeConfig()
const popular = useContentFeed({ type: 'music', sort: 'popular', size: 12, apiBase: config.public.apiBase, cacheKey: 'music-discovery:popular' })
const latest = useContentFeed({ type: 'music', sort: 'latest', size: 12, apiBase: config.public.apiBase, cacheKey: 'music-discovery:latest' })
useFeedRevalidation(popular)
useFeedRevalidation(latest)
const randomItems = ref<ContentFeedItem[]>([])
const randomLoading = ref(false)
const randomLoaded = ref(false)
const randomError = ref<unknown>(null)

const popularTracks = computed(() => popular.items.value.map((content, index) => mapContentToMusicTrack(content, index + 1)))
const latestTracks = computed(() => latest.items.value.map((content, index) => mapContentToMusicTrack(content, index + 1)))
const randomTracks = computed(() => randomItems.value.map((content, index) => mapContentToMusicTrack(content, index + 1)))
const allCompleteEmpty = computed(() => popular.loaded.value && latest.loaded.value && randomLoaded.value && !popularTracks.value.length && !latestTracks.value.length && !randomTracks.value.length)

async function shuffleRandom() {
  if (randomLoading.value) return
  randomLoading.value = true
  randomError.value = null
  try {
    randomItems.value = await fetchDiscoveryContent({ type: 'music', size: 12, apiBase: config.public.apiBase })
    randomLoaded.value = true
  } catch (error) {
    randomError.value = error
    randomLoaded.value = true
  } finally {
    randomLoading.value = false
  }
}

void shuffleRandom()
useSeo({ title: () => t('seo.music.title'), description: () => t('seo.music.description') })
</script>

<template>
  <div>
    <h1 class="sr-only">{{ t('pages.music.title') }}</h1>
    <div class="space-y-10">
      <HorizontalShelf
        data-testid="music-random-shelf"
        :title="t('pages.music.shelves.random.title')"
        :subtitle="t('pages.music.shelves.random.subtitle')"
        :header-only="allCompleteEmpty"
        :loading="!allCompleteEmpty && randomLoading && !randomTracks.length"
        :empty="!allCompleteEmpty && randomLoaded && !randomTracks.length && !randomError"
        :error="!allCompleteEmpty && Boolean(randomError) && !randomTracks.length"
        animated
      >
        <template #actions>
          <button type="button" data-testid="music-random-shuffle" class="inline-flex items-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 dark:bg-blue-300 dark:text-[var(--md-sys-color-on-primary)] dark:hover:bg-blue-200 dark:hover:text-[var(--md-sys-color-on-primary-container)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:opacity-60" :disabled="randomLoading" @click="shuffleRandom">
            <UIcon name="i-lucide-shuffle" :class="randomLoading ? 'animate-spin' : ''" />
            {{ randomLoading ? t('pages.music.shelves.random.loading') : t('pages.music.shelves.random.shuffle') }}
          </button>
        </template>
        <template #error>
          <p>{{ t('pages.music.shelves.random.error') }}</p>
          <button type="button" class="mt-3 font-semibold underline" @click="shuffleRandom">{{ t('pages.music.shelves.random.retry') }}</button>
        </template>
        <template #empty>{{ t('pages.music.shelves.random.empty') }}</template>
        <div v-for="track in randomTracks" :key="track.id" class="w-36 shrink-0 sm:w-40 xl:w-44 2xl:w-48">
          <MusicMiniCard :data="track" />
        </div>
      </HorizontalShelf>

      <HorizontalShelf
        data-testid="music-popular-shelf"
        :title="t('pages.music.shelves.popular.title')"
        :subtitle="t('pages.music.shelves.popular.subtitle')"
        :header-only="allCompleteEmpty"
        :loading="!allCompleteEmpty && !popular.loaded.value && popular.pending.value"
        :empty="!allCompleteEmpty && popular.loaded.value && !popularTracks.length && !popular.error.value"
        :error="!allCompleteEmpty && Boolean(popular.error.value) && !popularTracks.length"
        animated
      >
        <template #actions><NuxtLink data-testid="music-popular-more" to="/music/explore/popular" class="text-sm font-semibold text-blue-600 hover:text-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 dark:text-blue-400 dark:hover:text-blue-300">{{ t('pages.music.viewAll') }}</NuxtLink></template>
        <template #error>{{ t('pages.music.shelves.popular.error') }}</template>
        <template #empty>{{ t('pages.music.shelves.popular.empty') }}</template>
        <div v-for="(track, index) in popularTracks" :key="track.id" class="w-36 shrink-0 sm:w-40 xl:w-44 2xl:w-48">
          <MusicMiniCard :data="track" :rank="index + 1" />
        </div>
      </HorizontalShelf>

      <HorizontalShelf
        data-testid="music-latest-shelf"
        :title="t('pages.music.shelves.latest.title')"
        :subtitle="t('pages.music.shelves.latest.subtitle')"
        :header-only="allCompleteEmpty"
        :loading="!allCompleteEmpty && !latest.loaded.value && latest.pending.value"
        :empty="!allCompleteEmpty && latest.loaded.value && !latestTracks.length && !latest.error.value"
        :error="!allCompleteEmpty && Boolean(latest.error.value) && !latestTracks.length"
        animated
      >
        <template #actions><NuxtLink data-testid="music-latest-more" to="/music/explore/latest" class="text-sm font-semibold text-blue-600 hover:text-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 dark:text-blue-400 dark:hover:text-blue-300">{{ t('pages.music.viewAll') }}</NuxtLink></template>
        <template #error>{{ t('pages.music.shelves.latest.error') }}</template>
        <template #empty>{{ t('pages.music.shelves.latest.empty') }}</template>
        <div v-for="track in latestTracks" :key="track.id" class="w-36 shrink-0 sm:w-40 xl:w-44 2xl:w-48">
          <MusicMiniCard :data="track" />
        </div>
      </HorizontalShelf>
      <EmptyState v-if="allCompleteEmpty" :message="t('pages.common.empty')" />
    </div>
  </div>
</template>
