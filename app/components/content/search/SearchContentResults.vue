<script setup lang="ts">
import { computed, ref } from 'vue'
import MixedContentCard from '../cards/MixedContentCard.vue'
import MasonryGrid from '../common/MasonryGrid.vue'
import { useWaterfallGrid } from '../../../composables/ui/useWaterfallGrid'
import { CONTENT_CARD_COLUMNS, CONTENT_CARD_GRID_CLASSES } from '../../../features/content/presentation/content-card-layout'
import { mapSearchContentToFeedItem, type SearchContentItem } from '../../../features/search/api/search'

const props = defineProps<{
  items: SearchContentItem[]
  type: SearchContentItem['type'] | 'ALL'
}>()
const grid = ref<HTMLElement | null>(null)
useWaterfallGrid(grid)
const content = computed(() => props.items
  .filter(item => props.type === 'ALL' || item.type === props.type)
  .map(mapSearchContentToFeedItem))
</script>

<template>
  <MasonryGrid
    v-if="type === 'ALL'"
    data-testid="search-content-feed"
    :items="content"
    :gap="16"
    :column-breakpoints="CONTENT_CARD_COLUMNS"
  >
    <template #default="{ item }"><MixedContentCard :item="item" /></template>
  </MasonryGrid>
  <div v-else ref="grid" :data-testid="`search-${type.toLowerCase()}-list`" :class="CONTENT_CARD_GRID_CLASSES[type]">
    <MixedContentCard v-for="item in content" :key="item.id" :item="item" :flush="type !== 'GALLERY'" />
  </div>
</template>
