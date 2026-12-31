<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ActionLink from '../../ui/ActionLink.vue'
import { safeImageUrl } from '../../../utils/safeUrl'
import { vImageFailure } from '../../../utils/imageFailure'
import type { GalleryCardData } from '../../../types/content'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'
import ContentPublisherAvatar from '../common/ContentPublisherAvatar.vue'
import ContentCoverScrim from '../common/ContentCoverScrim.vue'
import ContentCardTags from '../common/ContentCardTags.vue'
import ContentCoverToolbar from '../common/ContentCoverToolbar.vue'

const props = withDefaults(defineProps<{ data: GalleryCardData, active?: boolean, loading?: 'eager' | 'lazy' }>(), { active: false, loading: 'lazy' })
const emit = defineEmits<{ 'tags-open-change': [open: boolean] }>()
const { t } = useI18n()
const isLongCover = computed(() => Number(props.data.coverWidth) > 0 && Number(props.data.coverHeight) > Number(props.data.coverWidth) * 2)
const coverUrl = computed(() => safeImageUrl(props.data.coverUrl))
const failedCover = ref('')
watch(coverUrl, () => { failedCover.value = '' })

function onCoverError(source: string) {
  failedCover.value = source
}
</script>

<template>
  <article data-testid="gallery-feature-card" :data-active="active" class="gallery-feature__entry gallery-feature-card" :class="{ 'is-active': active, 'is-long-cover': isLongCover }">
    <NuxtLink
      :to="`/gallery/${encodeURIComponent(data.id)}`" :aria-label="data.title" :aria-description="data.editorRecommendation?.trim() || undefined"
      data-testid="gallery-feature-link" class="gallery-feature-card__link"
    ><md-ripple /></NuxtLink>
    <div data-testid="gallery-feature-artwork" class="gallery-feature__artwork">
      <img
        v-if="coverUrl && coverUrl !== failedCover" :key="coverUrl" v-image-failure="onCoverError" data-testid="gallery-feature-cover"
        class="gallery-feature-card__image" :src="coverUrl" alt="" :loading="loading"
        decoding="async" draggable="false"
      >
      <ContentCoverPlaceholder v-else kind="gallery" :title="data.title" />
    </div>
    <div class="gallery-feature__caption">
      <ContentCoverToolbar class="gallery-feature-card__toolbar">
        <div v-if="active && data.tags.length" data-carousel-swipe-ignore class="gallery-feature-card__tags" @keydown.stop @keydown.left.prevent @keydown.right.prevent>
          <ContentCardTags :key="data.id" :tags="data.tags" @open-change="emit('tags-open-change', $event)" />
        </div>
        <template #action>
          <ActionLink :to="`/gallery/${encodeURIComponent(data.id)}`" data-testid="gallery-feature-browse" data-carousel-swipe-ignore class="gallery-feature-card__action ui-carousel-action" icon="i-lucide-images">
            {{ t('pages.gallery.shelves.popular.viewWork') }}
          </ActionLink>
        </template>
      </ContentCoverToolbar>
      <div class="gallery-feature-card__details">
        <ContentCoverScrim class="gallery-feature-card__scrim" />
        <h3 data-testid="gallery-feature-title" class="gallery-feature-card__title line-clamp-2 break-words text-sm font-semibold leading-5">
          {{ data.title }}
        </h3>
        <p v-if="data.editorRecommendation?.trim()" data-testid="gallery-feature-summary" class="gallery-feature-card__summary text-xs leading-5">
          {{ data.editorRecommendation.trim() }}
        </p>
        <div class="gallery-feature__meta text-xs">
          <span class="gallery-feature-card__publisher" :title="data.author">
            <ContentPublisherAvatar :src="data.avatarUrl" :loading="loading" />
            <span class="truncate">{{ data.author }}</span>
          </span>
          <span class="gallery-feature-card__stats">
            <span data-testid="gallery-feature-views" class="inline-flex items-center gap-1 tabular-nums"><UIcon name="i-lucide-eye" class="size-3.5" aria-hidden="true" />{{ data.views }}</span>
            <span data-testid="gallery-feature-likes" class="inline-flex items-center gap-1 tabular-nums"><UIcon name="i-lucide-heart" class="size-3.5" aria-hidden="true" />{{ data.likes }}</span>
          </span>
        </div>
      </div>
    </div>
  </article>
</template>

<style src="../../../assets/css/gallery-feature-showcase.css" />
