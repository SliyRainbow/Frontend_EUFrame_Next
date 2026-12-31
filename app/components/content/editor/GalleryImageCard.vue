<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { GalleryImageDraft } from '../../../features/content/model/draft'

const props = defineProps<{
  image: GalleryImageDraft
  index: number
  count: number
  previewUrl: string
  cover: boolean
  selected: boolean
  invalid: boolean
}>()

const emit = defineEmits<{
  'select': []
  'move': [direction: -1 | 1]
  'set-cover': []
  'remove': []
}>()

const { t } = useI18n()
const described = computed(() => Boolean(props.image.title.trim() || props.image.caption.trim() || props.image.altText.trim()))
</script>

<template>
  <figure
    :data-testid="`gallery-image-${index}`"
    class="gallery-image-card group relative overflow-hidden rounded-lg bg-[var(--md-sys-color-surface-container-high)]"
    :class="{ 'gallery-image-card--selected': selected, 'gallery-image-card--invalid': invalid }"
  >
    <button type="button" class="block w-full" :aria-label="t('creator.gallery.editDetails', { number: index + 1 })" :aria-pressed="selected" @click="emit('select')">
      <img :src="previewUrl" :alt="image.altText || t('creator.gallery.imageNumber', { number: index + 1 })" loading="lazy" decoding="async" referrerpolicy="no-referrer" draggable="false" class="aspect-square w-full object-cover">
    </button>
    <span class="gallery-image-card__badge left-2">{{ index + 1 }}</span>
    <span v-if="cover" data-testid="gallery-image-cover-badge" class="gallery-image-card__badge right-2">{{ t('creator.gallery.cover') }}</span>
    <UIcon v-else-if="described" name="i-lucide-message-square-text" class="gallery-image-card__badge right-2 size-6 p-1" :aria-label="t('creator.gallery.hasDetails')" />

    <figcaption class="gallery-image-card__actions">
      <button type="button" class="gallery-image-card__action" :disabled="index === 0" :title="t('creator.gallery.moveBefore')" :aria-label="t('creator.gallery.moveBefore')" @click="emit('move', -1)">
        <UIcon name="i-lucide-arrow-left" class="size-4" />
      </button>
      <button type="button" class="gallery-image-card__action" :disabled="index === count - 1" :title="t('creator.gallery.moveAfter')" :aria-label="t('creator.gallery.moveAfter')" @click="emit('move', 1)">
        <UIcon name="i-lucide-arrow-right" class="size-4" />
      </button>
      <button :data-testid="`gallery-image-set-cover-${index}`" type="button" class="gallery-image-card__action" :disabled="cover" :title="t('creator.gallery.setCover')" :aria-label="t('creator.gallery.setCover')" @click="emit('set-cover')">
        <UIcon name="i-lucide-star" class="size-4" />
      </button>
      <button :data-testid="`gallery-image-remove-${index}`" type="button" class="gallery-image-card__action text-[var(--md-sys-color-error)]" :title="t('creator.gallery.remove')" :aria-label="t('creator.gallery.remove')" @click="emit('remove')">
        <UIcon name="i-lucide-trash-2" class="size-4" />
      </button>
    </figcaption>
  </figure>
</template>

<style scoped>
.gallery-image-card {
  outline: 2px solid transparent;
  outline-offset: 2px;
  transition: outline-color 150ms ease;
}

.gallery-image-card--selected {
  outline-color: var(--md-sys-color-primary);
}

.gallery-image-card--invalid {
  outline-color: var(--md-sys-color-error);
}

.gallery-image-card__badge {
  position: absolute;
  top: 8px;
  display: grid;
  min-width: 24px;
  height: 24px;
  place-items: center;
  border-radius: 9999px;
  padding: 0 8px;
  color: var(--md-sys-color-on-secondary-container);
  background: color-mix(in srgb, var(--md-sys-color-secondary-container) 88%, transparent);
  font-size: 0.75rem;
  font-weight: 600;
  pointer-events: none;
}

.gallery-image-card__actions {
  position: absolute;
  inset: auto 0 0;
  display: flex;
  justify-content: center;
  gap: 2px;
  padding: 4px;
  background: color-mix(in srgb, var(--md-sys-color-surface-container-highest) 92%, transparent);
  opacity: 0;
  transition: opacity 150ms ease;
}

.gallery-image-card:hover .gallery-image-card__actions,
.gallery-image-card:focus-within .gallery-image-card__actions,
.gallery-image-card--selected .gallery-image-card__actions {
  opacity: 1;
}

/* 触屏没有悬停：操作条常显 */
@media (hover: none) {
  .gallery-image-card__actions {
    opacity: 1;
  }
}

.gallery-image-card__action {
  display: grid;
  width: 32px;
  height: 32px;
  place-items: center;
  border-radius: 9999px;
  color: var(--md-sys-color-on-surface);
}

.gallery-image-card__action:hover:not(:disabled) {
  background: var(--md-sys-color-surface-container-low);
}

.gallery-image-card__action:disabled {
  opacity: 0.38;
}

@media (prefers-reduced-motion: reduce) {
  .gallery-image-card,
  .gallery-image-card__actions {
    transition: none;
  }
}
</style>
