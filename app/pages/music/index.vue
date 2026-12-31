<script setup lang="ts">
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import { computed } from 'vue'
import { useI18n } from '#imports'
import MusicFeatureCarousel from '../../components/content/music/MusicFeatureCarousel.vue'
import ContentCategoryHeader from '../../components/content/common/ContentCategoryHeader.vue'
import ContentDiscoverySection from '../../components/content/common/ContentDiscoverySection.vue'
import { useContentDiscovery } from '../../composables/content/useContentDiscovery'
import { useContentHeroFeed } from '../../composables/content/useContentHeroFeed'
import { useSeo } from '../../composables/ui/useSeo'
import { mapContentToMusicTrack } from '../../features/content/presentation/feedMappers'

const { t, locale } = useI18n()
const { category, name, description, section } = useContentDiscovery('MUSIC')
const hero = useContentHeroFeed('MUSIC', 5)
const items = computed(() => hero.items.value.map(item => mapContentToMusicTrack(item, 1, locale.value)))
useSeo({
  title: () => name.value ? t('taxonomy.seoTitle', { name: name.value, section: t(section.labelKey) }) : t('seo.music.title'),
  description: () => t('seo.music.description')
})
</script>

<template>
  <div>
    <h1 v-if="!category" class="sr-only">
      {{ t('pages.music.title') }}
    </h1>
    <div v-else class="mx-auto w-full max-w-[96rem]">
      <ContentCategoryHeader :back-to="section.path" :back-label="t(section.labelKey)" :name="name" :description="description" />
    </div>
    <ContentDiscoverySection type="MUSIC" :hero="hero">
      <template #hero>
        <LoadErrorState v-if="!category && hero.error.value && !items.length" compact :message="t('common.loadFailed')" :pending="hero.pending.value" @retry="hero.loadInitial" />
        <MusicFeatureCarousel v-if="!category && (!hero.loaded.value || items.length)" :items="items" :loading="!hero.loaded.value && !items.length && !hero.error.value" />
      </template>
    </ContentDiscoverySection>
  </div>
</template>
