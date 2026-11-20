<script setup lang="ts">
import { useI18n } from '#imports'
import LoadErrorState from '../ui/LoadErrorState.vue'
import ForumHighlightCarousel from './ForumHighlightCarousel.vue'
import { useForumHighlights } from '../../composables/forum/useForumHighlights'

const { t } = useI18n()
const { items, pending, error, refresh } = useForumHighlights()
</script>

<template>
  <div v-if="pending || error || items.length" class="mb-5" data-testid="forum-highlights-section">
    <LoadErrorState v-if="error" compact :message="t('forum.highlight.loadFailed')" :pending="pending" @retry="!pending && refresh()" />
    <ForumHighlightCarousel v-else :items="items" :loading="pending && !items.length" />
  </div>
</template>
