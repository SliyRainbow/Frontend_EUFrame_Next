<script setup lang="ts">
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import { computed } from 'vue'
import { useI18n } from '#imports'
import GalleryFeatureShowcase from '../../components/content/cards/GalleryFeatureShowcase.vue'
import ContentCategoryHeader from '../../components/content/common/ContentCategoryHeader.vue'
import ContentDiscoverySection from '../../components/content/common/ContentDiscoverySection.vue'
import { useContentDiscovery } from '../../composables/content/useContentDiscovery'
import { useContentHeroFeed } from '../../composables/content/useContentHeroFeed'
import { useSeo } from '../../composables/ui/useSeo'
import { mapContentToGalleryCard } from '../../features/content/presentation/feedMappers'

const { t, locale } = useI18n()
const { category, name, description, section } = useContentDiscovery('GALLERY')
const hero = useContentHeroFeed('GALLERY', 6)
const items = computed(() => hero.items.value.map(item => mapContentToGalleryCard(item, locale.value)))
useSeo({
  title: () => name.value ? t('taxonomy.seoTitle', { name: name.value, section: t(section.labelKey) }) : t('seo.gallery.title'),
  description: () => t('seo.gallery.description')
})
</script>

<template>
  <div>
    <h1 v-if="!category" class="sr-only">
      {{ t('pages.gallery.title') }}
    </h1>
    <div v-else class="mx-auto w-full max-w-[96rem]">
      <ContentCategoryHeader :back-to="section.path" :back-label="t(section.labelKey)" :name="name" :description="description" />
    </div>
    <ContentDiscoverySection type="GALLERY" :hero="hero">
      <template #hero>
        <LoadErrorState v-if="!category && hero.error.value && !items.length" compact :message="t('common.loadFailed')" :pending="hero.pending.value" @retry="hero.loadInitial" />
        <GalleryFeatureShowcase v-if="!category && (!hero.loaded.value || items.length)" :items="items" :loading="!hero.loaded.value && !items.length && !hero.error.value" />
      </template>
    </ContentDiscoverySection>
  </div>
</template>
