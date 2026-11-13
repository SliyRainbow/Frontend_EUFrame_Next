<script setup lang="ts">
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import { computed } from 'vue'
import { useI18n } from '#imports'
import GameFeatureShowcase from '../../components/content/cards/GameFeatureShowcase.vue'
import ContentCategoryHeader from '../../components/content/common/ContentCategoryHeader.vue'
import ContentDiscoveryFeed from '../../components/content/common/ContentDiscoveryFeed.vue'
import EmptyState from '../../components/content/common/EmptyState.vue'
import { useContentDiscovery } from '../../composables/content/useContentDiscovery'
import { useContentHeroFeed } from '../../composables/content/useContentHeroFeed'
import { useSeo } from '../../composables/ui/useSeo'
import { mapContentToGameCard } from '../../features/content/presentation/content-feed-mappers'

const { t } = useI18n()
const { category: activeCategory, name: categoryName, description: categoryDescription, section } = useContentDiscovery('GAME')
const popular = useContentHeroFeed('GAME', 6)
const popularGames = computed(() => popular.items.value.map(mapContentToGameCard))
const showcaseGames = popularGames
const showPopularSkeleton = computed(() => !popular.loaded.value && !popularGames.value.length && !popular.error.value)
const showPopularEmpty = computed(() => popular.loaded.value && !popularGames.value.length)
useSeo({
  title: () => categoryName.value ? t('taxonomy.seoTitle', { name: categoryName.value, section: t(section.labelKey) }) : t('seo.games.title'),
  description: () => t('seo.games.description')
})
</script>

<template>
  <div>
    <h1 v-if="!activeCategory" class="sr-only">{{ t('pages.games.title') }}</h1>
    <ContentCategoryHeader
      v-if="activeCategory"
      :back-to="section.path"
      :back-label="t(section.labelKey)"
      :name="categoryName"
      :description="categoryDescription"
    />


    <div class="space-y-10">
      <section v-if="!activeCategory" data-testid="games-showcase" :aria-label="t('pages.games.shelves.popular.title')">
        <GameFeatureShowcase v-if="showPopularSkeleton" :items="[]" loading />
        <LoadErrorState v-else-if="popular.error.value && !popularGames.length" data-testid="games-popular-error" :message="t('common.loadFailed')" :pending="popular.pending.value" @retry="popular.loadInitial" />
        <EmptyState v-else-if="showPopularEmpty" :message="t('pages.games.shelves.popular.empty')" />
        <GameFeatureShowcase v-else :items="showcaseGames" />
      </section>

      <ContentDiscoveryFeed type="GAME" :refresh-featured="popular.reshuffle" />
    </div>
  </div>
</template>
