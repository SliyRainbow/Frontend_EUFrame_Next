<script setup lang="ts">
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import { computed } from 'vue'
import { useI18n } from '#imports'
import GameFeatureShowcase from '../../components/content/cards/GameFeatureShowcase.vue'
import ContentCategoryHeader from '../../components/content/common/ContentCategoryHeader.vue'
import ContentDiscoverySection from '../../components/content/common/ContentDiscoverySection.vue'
import EmptyState from '../../components/ui/EmptyState.vue'
import { useContentDiscovery } from '../../composables/content/useContentDiscovery'
import { useContentHeroFeed } from '../../composables/content/useContentHeroFeed'
import { useSeo } from '../../composables/ui/useSeo'
import { mapContentToGameCard } from '../../features/content/presentation/feedMappers'

const { t, locale } = useI18n()
const { category: activeCategory, name: categoryName, description: categoryDescription, section } = useContentDiscovery('GAME')
const popular = useContentHeroFeed('GAME', 6)
const popularGames = computed(() => popular.items.value.slice(0, 6).map(item => mapContentToGameCard(item, locale.value)))
const showPopularSkeleton = computed(() => !popular.loaded.value && !popularGames.value.length && !popular.error.value)
const showPopularEmpty = computed(() => popular.loaded.value && !popularGames.value.length)
useSeo({
  title: () => categoryName.value ? t('taxonomy.seoTitle', { name: categoryName.value, section: t(section.labelKey) }) : t('seo.games.title'),
  description: () => t('seo.games.description')
})
</script>

<template>
  <div>
    <h1 v-if="!activeCategory" class="sr-only">
      {{ t('pages.games.title') }}
    </h1>
    <div v-if="activeCategory" class="mx-auto w-full max-w-[96rem]">
      <ContentCategoryHeader
        :back-to="section.path"
        :back-label="t(section.labelKey)"
        :name="categoryName"
        :description="categoryDescription"
      />
    </div>

    <ContentDiscoverySection type="GAME" :hero="popular">
      <template #hero>
        <div v-if="!activeCategory" data-testid="games-showcase">
          <GameFeatureShowcase v-if="showPopularSkeleton" :items="[]" loading />
          <LoadErrorState v-else-if="popular.error.value && !popularGames.length" data-testid="games-popular-error" :message="t('common.loadFailed')" :pending="popular.pending.value" @retry="popular.loadInitial" />
          <EmptyState v-else-if="showPopularEmpty" :message="t('pages.games.shelves.popular.empty')" />
          <GameFeatureShowcase v-else :items="popularGames" />
        </div>
      </template>
    </ContentDiscoverySection>
  </div>
</template>
