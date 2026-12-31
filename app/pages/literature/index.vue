<script setup lang="ts">
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import { computed } from 'vue'
import { useI18n } from '#imports'
import LiteratureFeatureCarousel from '../../components/content/cards/LiteratureFeatureCarousel.vue'
import ContentCategoryHeader from '../../components/content/common/ContentCategoryHeader.vue'
import ContentDiscoverySection from '../../components/content/common/ContentDiscoverySection.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import { useContentDiscovery } from '../../composables/content/useContentDiscovery'
import { useContentHeroFeed } from '../../composables/content/useContentHeroFeed'
import { useSeo } from '../../composables/ui/useSeo'
import { mapContentToLiteratureBook } from '../../features/content/presentation/feedMappers'

const { t, locale } = useI18n()
const { category: activeCategory, name: categoryName, description: categoryDescription, section } = useContentDiscovery('LITERATURE')
const popular = useContentHeroFeed('LITERATURE', 6)
const popularBooks = computed(() => popular.items.value.map(item => mapContentToLiteratureBook(item, locale.value)))
const showPopularSkeleton = computed(() => !popular.loaded.value && !popularBooks.value.length && !popular.error.value)
const showPopularEmpty = computed(() => popular.loaded.value && !popularBooks.value.length)
useSeo({
  title: () => categoryName.value ? t('taxonomy.seoTitle', { name: categoryName.value, section: t(section.labelKey) }) : t('seo.literature.title'),
  description: () => t('seo.literature.description')
})
</script>

<template>
  <div>
    <h1 v-if="!activeCategory" class="sr-only">
      {{ t('pages.literature.title') }}
    </h1>
    <div v-if="activeCategory" class="mx-auto w-full max-w-[96rem]">
      <ContentCategoryHeader
        :back-to="section.path"
        :back-label="t(section.labelKey)"
        :name="categoryName"
        :description="categoryDescription"
      />
    </div>

    <ContentDiscoverySection type="LITERATURE" :hero="popular">
      <template #hero>
        <section v-if="!activeCategory" data-testid="literature-editorial" :aria-label="t('pages.literature.shelves.popular.title')">
          <LoadErrorState v-if="popular.error.value && !popularBooks.length" data-testid="literature-popular-error" :message="t('common.loadFailed')" :pending="popular.pending.value" @retry="popular.loadInitial" />
          <EmptyState v-else-if="showPopularEmpty" :message="t('pages.literature.shelves.popular.empty')" />
          <LiteratureFeatureCarousel v-else :items="popularBooks" :loading="showPopularSkeleton" />
        </section>
      </template>
    </ContentDiscoverySection>
  </div>
</template>
