<script setup lang="ts">
import { computed } from 'vue'
import type { ContentFeedItem } from '../../../features/content/model/content-feed'
import { mapContentToGalleryCard, mapContentToGameCard, mapContentToLiteratureBook, mapContentToMusicTrack, mapContentToVideoCard } from '../../../features/content/presentation/content-feed-mappers'
import GalleryCard from './GalleryCard.vue'
import GameCard from './GameCard.vue'
import LiteratureBookCard from './LiteratureBookCard.vue'
import MusicTrackCard from './MusicTrackCard.vue'
import VideoCard from './VideoCard.vue'

const props = defineProps<{ content: ContentFeedItem }>()
const type = computed(() => props.content.type?.toUpperCase() ?? '')
</script>

<template>
  <VideoCard v-if="type === 'VIDEO'" :data="mapContentToVideoCard(content)" />
  <MusicTrackCard v-else-if="type === 'MUSIC'" :data="mapContentToMusicTrack(content, 0)" :show-rank="false" />
  <GameCard v-else-if="type === 'GAME'" :data="mapContentToGameCard(content)" />
  <GalleryCard v-else-if="type === 'GALLERY'" :data="mapContentToGalleryCard(content)" />
  <LiteratureBookCard v-else-if="type === 'LITERATURE'" :data="mapContentToLiteratureBook(content)" />
  <article v-else class="md3-card rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 p-3 dark:border-slate-800">
    <h3 class="line-clamp-2 text-sm font-semibold text-slate-900 dark:text-slate-100">{{ content.title }}</h3>
    <p v-if="content.summary" class="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">{{ content.summary }}</p>
  </article>
</template>
