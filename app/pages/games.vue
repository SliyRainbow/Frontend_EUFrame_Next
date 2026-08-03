<script setup lang="ts">
import { computed } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import GameFeatureShowcase from '../components/content/cards/GameFeatureShowcase.vue'
import GameCard from '../components/content/cards/GameCard.vue'
import GameCardSkeleton from '../components/content/skeletons/GameCardSkeleton.vue'
import EmptyState from '../components/content/common/EmptyState.vue'
import InfiniteScrollSentinel from '../components/content/common/InfiniteScrollSentinel.vue'
import { useContentFeed } from '../composables/content/useContentFeed'
import { useFeedRevalidation } from '../composables/content/useFeedRevalidation'
import { useSeo } from '../composables/ui/useSeo'
import { mapContentToGameCard } from '../features/content/presentation/content-feed-mappers'

const { t } = useI18n()
const config = useRuntimeConfig()

const popular = useContentFeed({
  type: 'game',
  sort: 'popular',
  size: 8,
  apiBase: config.public.apiBase,
  cacheKey: 'game-discovery:popular'
})
const latest = useContentFeed({
  type: 'game',
  sort: 'latest',
  size: 20,
  apiBase: config.public.apiBase,
  cacheKey: 'game-feed:latest'
})
useFeedRevalidation(popular)
useFeedRevalidation(latest)

useSeo({
  title: () => t('seo.games.title'),
  description: () => t('seo.games.description')
})

const popularGames = computed(() => popular.items.value.map(mapContentToGameCard))
const latestGames = computed(() => latest.items.value.map(mapContentToGameCard))
const showcaseGames = computed(() => popularGames.value.slice(0, 6))
const allEmpty = computed(() => popular.loaded.value && latest.loaded.value && !popularGames.value.length && !latestGames.value.length)
const popularInitialLoading = computed(() => !popular.loaded.value && popular.pending.value && !popularGames.value.length)
const popularInitialError = computed(() => Boolean(popular.error.value) && !popularGames.value.length)
const popularEmpty = computed(() => popular.loaded.value && !popular.error.value && !popularGames.value.length)
const latestInitialLoading = computed(() => !latest.loaded.value && latest.pending.value && !latestGames.value.length)
const latestInitialError = computed(() => Boolean(latest.error.value) && !latestGames.value.length)
const latestEmpty = computed(() => latest.loaded.value && !latest.error.value && !latestGames.value.length)

</script>

<template>
  <div>
    <EmptyState v-if="allEmpty" :message="t('pages.common.empty')" />

    <div v-else class="space-y-10">
      <section data-testid="games-showcase">
        <header class="mb-4">
          <h2 class="text-xl font-bold text-slate-950">{{ t('pages.games.shelves.popular.title') }}</h2>
          <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">{{ t('pages.games.shelves.popular.subtitle') }}</p>
        </header>

        <div v-if="popularInitialLoading" data-testid="games-popular-skeleton" class="grid overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-slate-900 lg:grid-cols-[minmax(0,1.6fr)_minmax(17rem,0.75fr)]">
          <div class="ef-shimmer h-64 sm:h-72 lg:h-[24rem]" />
          <div class="space-y-4 p-5"><div class="ef-shimmer h-6 rounded" /><div class="ef-shimmer h-16 rounded" /><div class="grid grid-cols-4 gap-2 pt-8"><div v-for="index in 4" :key="index" class="ef-shimmer aspect-video rounded" /></div></div>
        </div>
        <div v-else-if="popularInitialError" role="alert" class="border-y border-red-200 py-10 text-center text-sm text-red-700 dark:border-red-900/70 dark:text-red-300">
          <p>{{ t('pages.games.shelves.popular.error') }}</p>
          <button type="button" class="mt-3 font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400" @click="popular.loadInitial">{{ t('pages.games.sections.retry') }}</button>
        </div>
        <EmptyState v-else-if="popularEmpty" :message="t('pages.games.shelves.popular.empty')" />
        <GameFeatureShowcase v-else :items="showcaseGames" />
      </section>

      <section data-testid="games-latest">
        <header class="mb-4">
          <h2 class="text-xl font-bold text-slate-950">
            {{ t('pages.games.sections.latest') }}
          </h2>
          <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {{ t('pages.games.sections.latestSubtext') }}
          </p>
        </header>

        <div v-if="latestInitialLoading" data-testid="games-skeleton" class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <GameCardSkeleton v-for="index in 8" :key="index" ratio="16:9" />
        </div>
        <div v-else-if="latestInitialError" data-testid="games-error" role="alert" class="border-y border-red-200 py-10 text-center text-sm text-red-700 dark:border-red-900/70 dark:text-red-300">
          <p>{{ t('pages.games.sections.loadFailed') }}</p>
          <button type="button" class="mt-3 font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400" @click="latest.loadInitial">
            {{ t('pages.games.sections.retry') }}
          </button>
        </div>
        <EmptyState v-else-if="latestEmpty" :message="t('pages.games.sections.empty')" />
        <template v-else>
          <div data-testid="games-grid" class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            <GameCard v-for="game in latestGames" :key="game.id" :data="game" />
            <GameCardSkeleton v-for="index in (latest.loadingMore.value ? 4 : 0)" :key="`loading-${index}`" ratio="16:9" />
          </div>
          <InfiniteScrollSentinel
            data-testid="games-feed-sentinel"
            silent-loading
            :has-more="latest.hasMore.value"
            :loading-more="latest.loadingMore.value"
            @load-more="latest.loadMore"
          />
        </template>
      </section>
    </div>
  </div>
</template>
