<script setup lang="ts">
import { computed, ref } from 'vue'
import MixedContentCard from '../cards/MixedContentCard.vue'
import MasonryGrid from '../common/MasonryGrid.vue'
import { useWaterfallGrid } from '../../../composables/ui/useWaterfallGrid'
import { CONTENT_CARD_COLUMNS, CONTENT_CARD_GRID_CLASSES, useContentCardGap } from '../../../features/content/presentation/content-card-layout'
import { mapContentSummaryToFeedItem, type ContentSummary } from '../../../features/content/model/content-summary'

const props = defineProps<{
  items: ContentSummary[]
  type: ContentSummary['type'] | 'ALL'
}>()
const grid = ref<HTMLElement | null>(null)
const gap = useContentCardGap()
useWaterfallGrid(grid)
const content = computed(() => props.items
  .filter(item => props.type === 'ALL' || item.type === props.type)
  .map(mapContentSummaryToFeedItem))
</script>

<template>
  <MasonryGrid
    v-if="type === 'ALL'"
    data-testid="search-content-feed"
    :items="content"
    :gap="gap"
    :column-breakpoints="CONTENT_CARD_COLUMNS"
  >
    <template #default="{ item }"><MixedContentCard :item="item" /></template>
  </MasonryGrid>
  <div v-else ref="grid" :data-testid="`search-${type.toLowerCase()}-list`" :class="CONTENT_CARD_GRID_CLASSES[type]">
    <MixedContentCard v-for="item in content" :key="item.id" :item="item" flush />
  </div>
</template>
