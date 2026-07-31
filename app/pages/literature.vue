<script setup lang="ts">
import { computed } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import LiteratureFeatureCarousel from '../components/content/cards/LiteratureFeatureCarousel.vue'
import LiteratureBookCard from '../components/content/cards/LiteratureBookCard.vue'
import LiteratureBookCardSkeleton from '../components/content/skeletons/LiteratureBookCardSkeleton.vue'
import EmptyState from '../components/content/common/EmptyState.vue'
import InfiniteScrollSentinel from '../components/content/common/InfiniteScrollSentinel.vue'
import { useContentFeed } from '../composables/content/useContentFeed'
import { useFeedRevalidation } from '../composables/content/useFeedRevalidation'
import { useSeo } from '../composables/ui/useSeo'
import { mapContentToLiteratureBook } from '../features/content/presentation/content-feed-mappers'

const { t } = useI18n()
const config = useRuntimeConfig()

const popular = useContentFeed({
  type: 'literature',
  sort: 'popular',
  size: 10,
  apiBase: config.public.apiBase,
  cacheKey: 'literature-discovery:popular'
})
const latest = useContentFeed({
  type: 'literature',
  sort: 'latest',
  size: 20,
  apiBase: config.public.apiBase,
  cacheKey: 'literature-feed:latest'
})
useFeedRevalidation(popular)
useFeedRevalidation(latest)

useSeo({
  title: () => t('seo.literature.title'),
  description: () => t('seo.literature.description')
})

const popularBooks = computed(() => popular.items.value.map(mapContentToLiteratureBook))
const latestBooks = computed(() => latest.items.value.map(mapContentToLiteratureBook))
const carouselBooks = computed(() => popularBooks.value.slice(0, 6))
const allEmpty = computed(() => popular.loaded.value && latest.loaded.value && !popularBooks.value.length && !latestBooks.value.length)
const popularInitialLoading = computed(() => !popular.loaded.value && popular.pending.value && !popularBooks.value.length)
const popularInitialError = computed(() => Boolean(popular.error.value) && !popularBooks.value.length)
const popularEmpty = computed(() => popular.loaded.value && !popular.error.value && !popularBooks.value.length)
const latestInitialLoading = computed(() => !latest.loaded.value && latest.pending.value && !latestBooks.value.length)
const latestInitialError = computed(() => Boolean(latest.error.value) && !latestBooks.value.length)
const latestEmpty = computed(() => latest.loaded.value && !latest.error.value && !latestBooks.value.length)
</script>

<template>
  <div>
    <EmptyState v-if="allEmpty" :message="t('pages.common.empty')" />

    <div v-else class="space-y-10">
      <section data-testid="literature-editorial">
        <header class="mb-4">
          <h2 class="text-xl font-bold text-slate-950 dark:text-white">{{ t('pages.literature.shelves.popular.title') }}</h2>
          <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">{{ t('pages.literature.shelves.popular.subtitle') }}</p>
        </header>
        <div v-if="popularInitialLoading" data-testid="literature-popular-skeleton" class="grid gap-6 border-y border-slate-200 py-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(18rem,0.75fr)] dark:border-slate-800">
          <div class="grid grid-cols-[7.5rem_1fr] gap-5 sm:grid-cols-[10rem_1fr]"><div class="ef-shimmer aspect-[3/4] rounded-md" /><div class="space-y-3 py-2"><div class="ef-shimmer h-6 rounded" /><div class="ef-shimmer h-20 rounded" /><div class="ef-shimmer h-4 w-2/3 rounded" /></div></div>
          <div class="space-y-3"><div v-for="index in 6" :key="index" class="ef-shimmer h-10 rounded" /></div>
        </div>
        <div v-else-if="popularInitialError" role="alert" class="border-y border-red-200 py-10 text-center text-sm text-red-700 dark:border-red-900/70 dark:text-red-300"><p>{{ t('pages.literature.shelves.popular.error') }}</p><button type="button" class="mt-3 font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400" @click="popular.loadInitial">{{ t('pages.literature.sections.retry') }}</button></div>
        <EmptyState v-else-if="popularEmpty" :message="t('pages.literature.shelves.popular.empty')" />
        <LiteratureFeatureCarousel v-else :items="carouselBooks" />
      </section>

      <section data-testid="literature-latest">
        <header class="mb-4">
          <h2 class="text-xl font-bold text-slate-950 dark:text-white">
            {{ t('pages.literature.sections.latest') }}
          </h2>
          <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {{ t('pages.literature.sections.latestSubtext') }}
          </p>
        </header>

        <div v-if="latestInitialLoading" data-testid="literature-skeleton" class="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          <LiteratureBookCardSkeleton v-for="index in 9" :key="index" />
        </div>
        <div v-else-if="latestInitialError" data-testid="literature-error" role="alert" class="border-y border-red-200 py-10 text-center text-sm text-red-700 dark:border-red-900/70 dark:text-red-300">
          <p>{{ t('pages.literature.sections.loadFailed') }}</p>
          <button type="button" class="mt-3 font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400" @click="latest.loadInitial">
            {{ t('pages.literature.sections.retry') }}
          </button>
        </div>
        <EmptyState v-else-if="latestEmpty" :message="t('pages.literature.sections.empty')" />
        <template v-else>
          <div data-testid="literature-book-grid" class="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            <LiteratureBookCard v-for="book in latestBooks" :key="book.id" :data="book" />
            <LiteratureBookCardSkeleton v-for="index in (latest.loadingMore.value ? 4 : 0)" :key="`loading-${index}`" />
          </div>
          <InfiniteScrollSentinel
            data-testid="literature-feed-sentinel"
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
