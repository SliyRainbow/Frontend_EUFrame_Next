<script setup lang="ts">
import { useI18n } from '#imports'
import MusicCollectionPage from '../../../components/content/music/MusicCollectionPage.vue'
import { useSeo } from '../../../composables/ui/useSeo'

const { t } = useI18n()
useSeo({ title: () => t('seo.musicPopular.title'), description: () => t('seo.musicPopular.description') })
</script>

<template>
  <MusicCollectionPage collection="popular" />
</template>
