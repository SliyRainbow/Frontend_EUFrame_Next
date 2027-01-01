<script setup lang="ts">
/**
 * 评价图片缩略图及全站统一大图灯箱浏览。
 *
 * 图片地址经统一校验，加载失败项按 URL 从缩略图条中剔除；
 * 点击任意缩略图即唤起全站 `ImageLightbox`，统一提供缩放平移、多图切换、胶片预览坞与关闭后焦点回归。
 */
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useI18n } from '#imports'
import type { LightboxImageItem } from '../../composables/ui/useImageLightbox'
import { safeImageUrl } from '../../utils/safeUrl'

const ImageLightbox = defineAsyncComponent(() => import('../content/common/ImageLightbox.vue'))

const props = defineProps<{ urls: string[] }>()

const { t } = useI18n()

const failed = ref<ReadonlySet<string>>(new Set())
const photos = computed(() => props.urls
  .map(url => safeImageUrl(url))
  .filter(url => url && !failed.value.has(url)))

const lightboxImages = computed<LightboxImageItem[]>(() => photos.value.map((url, index) => ({
  id: `evaluation-photo-${index}-${url}`,
  src: url,
  alt: t('pages.market.evaluations.photoOf', { index: index + 1, total: photos.value.length })
})))

const viewing = ref<number | null>(null)
const activeIndex = computed(() => {
  if (viewing.value === null || !lightboxImages.value.length) return null
  return Math.min(viewing.value, lightboxImages.value.length - 1)
})

watch(() => lightboxImages.value.length, (count) => {
  if (count === 0) viewing.value = null
})

function openViewer(index: number, event: Event) {
  const trigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null
  if (trigger && document.activeElement !== trigger) trigger.focus({ preventScroll: true })
  viewing.value = index
}

function markFailed(url: string) {
  failed.value = new Set([...failed.value, url])
}
</script>

<template>
  <div v-if="photos.length" data-testid="evaluation-photos" class="flex flex-wrap gap-2">
    <button
      v-for="(url, index) in photos"
      :key="url"
      type="button"
      :data-testid="`evaluation-photo-${index}`"
      :aria-label="t('pages.market.evaluations.photoOf', { index: index + 1, total: photos.length })"
      class="relative size-20 cursor-pointer overflow-hidden rounded-[var(--md-sys-shape-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] transition-colors hover:border-[var(--md-sys-color-primary)]"
      @click="openViewer(index, $event)"
    >
      <img decoding="async" :src="url" alt="" loading="lazy" class="absolute inset-0 size-full object-cover" @error="markFailed(url)">
    </button>

    <ImageLightbox
      v-if="activeIndex !== null"
      data-testid="evaluation-photo-viewer"
      :images="lightboxImages"
      :index="activeIndex"
      :title="t('pages.market.evaluations.photoOf', { index: activeIndex + 1, total: lightboxImages.length })"
      @select="viewing = $event"
      @close="viewing = null"
    />
  </div>
</template>
