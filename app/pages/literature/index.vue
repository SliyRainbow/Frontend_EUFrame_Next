<script setup lang="ts">
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import { computed } from 'vue'
import { useI18n } from '#imports'
import LiteratureFeatureCarousel from '../../components/content/cards/LiteratureFeatureCarousel.vue'
import ContentCategoryHeader from '../../components/content/common/ContentCategoryHeader.vue'
import ContentDiscoveryFeed from '../../components/content/common/ContentDiscoveryFeed.vue'
import EmptyState from '../../components/content/common/EmptyState.vue'
import { useContentDiscovery } from '../../composables/content/useContentDiscovery'
import { useContentHeroFeed } from '../../composables/content/useContentHeroFeed'
import { useSeo } from '../../composables/ui/useSeo'
import { mapContentToLiteratureBook } from '../../features/content/presentation/content-feed-mappers'

const { t } = useI18n()
const { category: activeCategory, name: categoryName, description: categoryDescription, section } = useContentDiscovery('LITERATURE')
const popular = useContentHeroFeed('LITERATURE', 6)
const popularBooks = computed(() => popular.items.value.map(mapContentToLiteratureBook))
const carouselBooks = popularBooks
const showPopularSkeleton = computed(() => !popular.loaded.value && !popularBooks.value.length && !popular.error.value)
const showPopularEmpty = computed(() => popular.loaded.value && !popularBooks.value.length)
useSeo({
  title: () => categoryName.value ? t('taxonomy.seoTitle', { name: categoryName.value, section: t(section.labelKey) }) : t('seo.literature.title'),
  description: () => t('seo.literature.description')
})
</script>

<template>
  <div>
    <h1 v-if="!activeCategory" class="sr-only">{{ t('pages.literature.title') }}</h1>
    <ContentCategoryHeader
      v-if="activeCategory"
      :back-to="section.path"
      :back-label="t(section.labelKey)"
      :name="categoryName"
      :description="categoryDescription"
    />


    <div class="space-y-10">
      <section v-if="!activeCategory" data-testid="literature-editorial" :aria-label="t('pages.literature.shelves.popular.title')">
        <div v-if="showPopularSkeleton" data-testid="literature-popular-skeleton" class="literature-feature overflow-hidden rounded-[var(--md-sys-shape-extra-large)] border-y border-slate-200 dark:border-slate-800">
          <div class="literature-feature__layout">
            <div data-testid="literature-popular-skeleton-content" class="literature-feature__content">
              <div data-testid="literature-popular-skeleton-cover" class="literature-feature__cover ef-shimmer" />
              <div class="literature-feature__details flex min-w-0 flex-col justify-center gap-3">
                <div data-testid="literature-popular-skeleton-title" class="ef-shimmer h-10 w-3/4 rounded-[var(--md-sys-shape-extra-large)]" />
                <div data-testid="literature-popular-skeleton-summary" class="ef-shimmer h-24 w-full rounded-[var(--md-sys-shape-extra-large)]" />
                <div data-testid="literature-popular-skeleton-metrics" class="ef-shimmer h-12 w-full rounded-[var(--md-sys-shape-extra-large)]" />
              </div>
            </div>
            <div class="literature-feature__ranking space-y-3">
              <div data-testid="literature-popular-skeleton-heading" class="ef-shimmer h-5 w-2/5 rounded-[var(--md-sys-shape-extra-large)]" />
              <div v-for="index in 6" :key="index" data-testid="literature-popular-skeleton-rank" class="ef-shimmer min-h-16 w-full rounded-[var(--md-sys-shape-extra-large)]" />
            </div>
          </div>
        </div>
        <LoadErrorState v-else-if="popular.error.value && !popularBooks.length" data-testid="literature-popular-error" :message="t('common.loadFailed')" :pending="popular.pending.value" @retry="popular.loadInitial" />
        <EmptyState v-else-if="showPopularEmpty" :message="t('pages.literature.shelves.popular.empty')" />
        <LiteratureFeatureCarousel v-else :items="carouselBooks" />
      </section>

      <ContentDiscoveryFeed type="LITERATURE" :refresh-featured="popular.reshuffle" />
    </div>
  </div>
</template>
