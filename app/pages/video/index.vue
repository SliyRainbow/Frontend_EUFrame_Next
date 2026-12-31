<script setup lang="ts">
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import VideoFeatureCarousel from '../../components/content/cards/VideoFeatureCarousel.vue'
import ContentCategoryHeader from '../../components/content/common/ContentCategoryHeader.vue'
import ContentDiscoverySection from '../../components/content/common/ContentDiscoverySection.vue'
import { useContentHeroFeed } from '../../composables/content/useContentHeroFeed'
import { useContentDiscovery } from '../../composables/content/useContentDiscovery'
import { useSeo } from '../../composables/ui/useSeo'
import { mapContentToVideoCard } from '../../features/content/presentation/feedMappers'

const { t, locale } = useI18n()
const { category: activeCategory, name: categoryName, description: categoryDescription, section } = useContentDiscovery('VIDEO')
const popularFeed = useContentHeroFeed('VIDEO', 5)
const activeHeroIndex = ref(0)
const heroSlides = computed(() => popularFeed.items.value.slice(0, 5).map(item => mapContentToVideoCard(item, locale.value)))
const heroVisible = computed(() => !popularFeed.loaded.value || Boolean(heroSlides.value.length) || Boolean(popularFeed.error.value))

useSeo({
  title: () => categoryName.value
    ? t('taxonomy.seoTitle', { name: categoryName.value, section: t(section.labelKey) })
    : t('seo.video.index.title'),
  description: () => t('seo.video.index.description')
})
</script>

<template>
  <div>
    <div v-if="activeCategory" class="mx-auto w-full max-w-[96rem]">
      <ContentCategoryHeader
        :back-to="section.path"
        :back-label="t(section.labelKey)"
        :name="categoryName"
        :description="categoryDescription"
      />
    </div>
    <h1 v-else class="sr-only">
      {{ t('pages.video.title') }}
    </h1>

    <ContentDiscoverySection type="VIDEO" :hero="popularFeed">
      <template #hero>
        <div v-if="!activeCategory && heroVisible" data-testid="video-hero">
          <LoadErrorState
            v-if="popularFeed.error.value && !heroSlides.length" data-testid="video-popular-error"
            :message="t('common.loadFailed')" :pending="popularFeed.pending.value" @retry="popularFeed.loadInitial"
          />
          <VideoFeatureCarousel
            v-else v-model:active-index="activeHeroIndex" :items="heroSlides"
            :loading="!popularFeed.loaded.value && !heroSlides.length"
          />
        </div>
      </template>
    </ContentDiscoverySection>
  </div>
</template>
