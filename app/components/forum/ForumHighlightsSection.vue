<script setup lang="ts">
import ForumHighlightCarousel from './ForumHighlightCarousel.vue'
import type { ForumHighlight } from '../../features/forum/model/forum-highlight'

defineProps<{ items: ForumHighlight[]; loading: boolean }>()
</script>

<template>
  <div v-if="loading || items.length" class="mb-5" data-testid="forum-highlights-section">
    <ForumHighlightCarousel :items="items" :loading="loading" />
  </div>
</template>
