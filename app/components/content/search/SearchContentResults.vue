<script setup lang="ts">
import { computed } from 'vue'
import GalleryCard from '../cards/GalleryCard.vue'
import GameCard from '../cards/GameCard.vue'
import LiteratureBookCard from '../cards/LiteratureBookCard.vue'
import MusicTrackCard from '../cards/MusicTrackCard.vue'
import VideoCard from '../cards/VideoCard.vue'
import MixedContentCard from '../cards/MixedContentCard.vue'
import MasonryGrid from '../common/MasonryGrid.vue'
import { mapSearchContentToFeedItem, type SearchContentItem } from '../../../services/search/search'
import {
  mapContentToGalleryCard, mapContentToGameCard, mapContentToLiteratureBook,
  mapContentToMusicTrack, mapContentToVideoCard
} from '../../../features/content/presentation/content-feed-mappers'

const props = withDefaults(defineProps<{
  items: SearchContentItem[]
  type: SearchContentItem['type'] | 'ALL'
  offset?: number
}>(), { offset: 0 })
// Leave room for the horizontal book card's cover, text and statistics.
const MIXED_COLUMN_BREAKPOINTS = [
  { minWidth: 1168, columns: 4 },
  { minWidth: 872, columns: 3 },
  { minWidth: 576, columns: 2 },
  { minWidth: 0, columns: 1 }
]
const content = computed(() => props.items
  .filter(item => props.type === 'ALL' || item.type === props.type)
  .map(mapSearchContentToFeedItem))
const videos = computed(() => content.value.map(mapContentToVideoCard))
const music = computed(() => content.value.map((item, index) => mapContentToMusicTrack(item, props.offset + index + 1)))
const books = computed(() => content.value.map(mapContentToLiteratureBook))
const galleries = computed(() => content.value.map(mapContentToGalleryCard))
const games = computed(() => content.value.map(mapContentToGameCard))
</script>

<template>
  <MasonryGrid
    v-if="type === 'ALL'"
    data-testid="search-content-feed"
    :items="content"
    :gap="16"
    :column-breakpoints="MIXED_COLUMN_BREAKPOINTS"
  >
    <template #default="{ item }"><MixedContentCard :item="item" /></template>
  </MasonryGrid>
  <div v-else-if="type === 'VIDEO'" data-testid="search-video-list" class="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
    <VideoCard v-for="item in videos" :key="item.id" :data="item" />
  </div>
  <div v-else-if="type === 'MUSIC'" data-testid="search-music-list" class="divide-y divide-slate-100 dark:divide-slate-800/80">
    <MusicTrackCard v-for="item in music" :key="item.id" :data="item" />
  </div>
  <div v-else-if="type === 'LITERATURE'" data-testid="search-literature-list" class="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
    <LiteratureBookCard v-for="item in books" :key="item.id" :data="item" />
  </div>
  <div v-else-if="type === 'GALLERY'" data-testid="search-gallery-list" class="columns-2 gap-3.5 [column-gap:14px] sm:columns-3 md:columns-4 lg:columns-5 xl:columns-6">
    <div v-for="item in galleries" :key="item.id" class="mb-3.5 break-inside-avoid">
      <GalleryCard :data="item" />
    </div>
  </div>
  <div v-else data-testid="search-game-list" class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
    <GameCard v-for="item in games" :key="item.id" :data="item" />
  </div>
</template>
