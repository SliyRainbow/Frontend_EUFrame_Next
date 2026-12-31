<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { ContentType } from '../../../features/content/api/taxonomy'
import type { ContentFeedHandle } from '../../../composables/content/useContentFeed'
import { useContentDiscovery } from '../../../composables/content/useContentDiscovery'
import { useContentDiscoveryFeed } from '../../../composables/content/useContentDiscoveryFeed'
import ContentDiscoveryFeed from './ContentDiscoveryFeed.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import { usePageLoadState } from '../../../composables/ui/usePageLoadState'

const props = defineProps<{ type: ContentType, hero: ContentFeedHandle }>()
const { t } = useI18n()
const { category } = useContentDiscovery(props.type)
const size = props.type === 'MUSIC' ? 12 : props.type === 'GALLERY' ? 24 : 20
const feed = useContentDiscoveryFeed(props.type, size)
const heroActive = computed(() => !category.value)
const { pending, showPageError, retry } = usePageLoadState(() => [
  { key: `${props.type}:${category.value}:feed`, pending: feed.pending.value, loaded: feed.loaded.value,
    error: feed.error.value, hasContent: feed.items.value.length > 0, refresh: () => feed.loadInitial() },
  ...(heroActive.value
    ? [{ key: `${props.type}:hero`, pending: props.hero.pending.value, loaded: props.hero.loaded.value,
        error: props.hero.error.value, hasContent: props.hero.items.value.length > 0, refresh: () => props.hero.loadInitial() }]
    : [])
])
</script>

<template>
  <div data-testid="content-discovery-section" class="min-w-0">
    <div v-if="showPageError" data-testid="content-section-error" class="mx-auto grid min-h-[60dvh] w-full max-w-[96rem] place-items-center">
      <LoadErrorState data-testid="content-discovery-error" :message="t('common.loadFailed')" :pending="pending" @retry="retry()" />
    </div>
    <div v-else :class="type === 'LITERATURE' || type === 'GAME' ? 'space-y-10' : 'space-y-8'">
      <div v-if="heroActive" class="mx-auto w-full max-w-[96rem]">
        <slot name="hero" />
      </div>
      <ContentDiscoveryFeed :type="type" :feed="feed" />
    </div>
  </div>
</template>
