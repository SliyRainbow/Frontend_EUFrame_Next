<script setup lang="ts">
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import { computed } from 'vue'
import { useI18n } from '#imports'
import MusicFeatureCarousel from '../../components/content/music/MusicFeatureCarousel.vue'
import ContentCategoryHeader from '../../components/content/common/ContentCategoryHeader.vue'
import ContentDiscoveryFeed from '../../components/content/common/ContentDiscoveryFeed.vue'
import { useContentDiscovery } from '../../composables/content/useContentDiscovery'
import { useContentHeroFeed } from '../../composables/content/useContentHeroFeed'
import { useSeo } from '../../composables/ui/useSeo'
import { mapContentToMusicTrack } from '../../features/content/presentation/content-feed-mappers'

const { t } = useI18n()
const { category, name, description, section } = useContentDiscovery('MUSIC')
const hero = useContentHeroFeed('MUSIC', 5)
const items = computed(() => hero.items.value.map(item => mapContentToMusicTrack(item)))
useSeo({
  title: () => name.value ? t('taxonomy.seoTitle', { name: name.value, section: t(section.labelKey) }) : t('seo.music.title'),
  description: () => t('seo.music.description')
})
</script>

<template>
  <div>
    <h1 v-if="!category" class="sr-only">{{ t('pages.music.title') }}</h1>
    <ContentCategoryHeader v-else :back-to="section.path" :back-label="t(section.labelKey)" :name="name" :description="description" />
    <div class="space-y-8">
      <LoadErrorState v-if="!category && hero.error.value && !items.length" compact :message="t('common.loadFailed')" :pending="hero.pending.value" @retry="hero.loadInitial" />
      <MusicFeatureCarousel v-if="!category && (!hero.loaded.value || items.length)" :items="items" :loading="!hero.loaded.value && !items.length && !hero.error.value" />
      <ContentDiscoveryFeed type="MUSIC" :refresh-featured="hero.reshuffle" />
    </div>
  </div>
</template>
