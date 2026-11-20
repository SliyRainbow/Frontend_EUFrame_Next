<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ImageLightbox from '../content/common/ImageLightbox.vue'
import LoadErrorState from '../ui/LoadErrorState.vue'
import { safeImageUrl } from '../../utils/safe-url'

const props = defineProps<{
  productId: string
  title: string
  coverUrl: string | null
  imageUrls: string[]
  skuId: string | null
  skuImageUrl: string | null
}>()

const { t } = useI18n()
const selectedImage = ref<string | null>(null)
const failedImages = ref(new Set<string>())
const loadedImages = ref(new Set<string>())
const previewIndex = ref<number | null>(null)
const displayedImage = ref<HTMLImageElement | null>(null)
defineExpose({ getDisplayedImage: () => displayedImage.value })

const images = computed(() => {
  const gallery = [...new Set(props.imageUrls.map(url => safeImageUrl(url)).filter(Boolean))]
  const cover = safeImageUrl(props.coverUrl)
  return gallery.length ? gallery : cover ? [cover] : []
})

/** 规格切换优先展示规格图；用户随后选择的图册图片覆盖该选择。 */
const displayImage = computed(() => selectedImage.value ?? (safeImageUrl(props.skuImageUrl) || images.value[0] || ''))
const activeIndex = computed(() => images.value.indexOf(displayImage.value))
const previewImages = computed(() => {
  const urls = images.value.includes(displayImage.value) ? images.value : [displayImage.value, ...images.value].filter(Boolean)
  return urls.map(src => ({ id: src, src, alt: props.title }))
})

function openPreview() {
  previewIndex.value = previewImages.value.findIndex(image => image.src === displayImage.value)
}

function retryImage() {
  failedImages.value.delete(displayImage.value)
  loadedImages.value.delete(displayImage.value)
}

watch(() => props.skuId, () => { selectedImage.value = null })
watch(() => props.productId, () => {
  selectedImage.value = null
  previewIndex.value = null
  failedImages.value.clear()
  loadedImages.value.clear()
})
watch(displayImage, () => { previewIndex.value = null })
</script>

<template>
  <div data-testid="product-image-gallery" class="product-gallery" :class="{ 'product-gallery--multiple': images.length > 1 }">
    <div data-testid="market-detail-image-stage" class="product-gallery__stage relative aspect-square overflow-hidden rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-low)]">
      <LoadErrorState
        v-if="displayImage && failedImages.has(displayImage)"
        compact
        class="absolute inset-0 justify-center"
        :message="t('pages.market.detail.imageLoadFailed')"
        retry-test-id="market-detail-image-retry"
        @retry="retryImage"
      />
      <button
        v-else-if="displayImage"
        type="button"
        data-testid="market-detail-image-preview"
        class="group absolute inset-0 size-full cursor-zoom-in focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[var(--md-sys-color-primary)]"
        :aria-label="t('pages.market.detail.previewImage')"
        @click="openPreview"
      >
        <span v-if="!loadedImages.has(displayImage)" class="ef-shimmer absolute inset-0" aria-hidden="true" />
        <img
          ref="displayedImage"
          :key="displayImage"
          data-testid="market-detail-cover"
          :src="displayImage"
          :alt="title"
          class="absolute inset-0 size-full object-contain"
          fetchpriority="high"
          decoding="async"
          @load="loadedImages.add(displayImage)"
          @error="failedImages.add(displayImage)"
        >
        <span class="absolute bottom-3 right-3 grid size-9 place-items-center rounded-full bg-[var(--md-sys-color-surface)] text-[var(--md-sys-color-on-surface)]" aria-hidden="true">
          <UIcon name="i-lucide-expand" class="size-4" aria-hidden="true" />
        </span>
      </button>
      <div v-else class="absolute inset-0 flex flex-col items-center justify-center gap-3 text-[var(--md-sys-color-on-surface-variant)]">
        <UIcon name="i-lucide-image" class="size-12" aria-hidden="true" />
        <span class="text-sm">{{ t('pages.market.detail.noImage') }}</span>
      </div>
      <span v-if="images.length > 1 && activeIndex >= 0" class="absolute bottom-3 left-3 pointer-events-none rounded-full bg-[var(--md-sys-color-surface)] px-2.5 py-1.5 text-xs tabular-nums text-[var(--md-sys-color-on-surface)]" :aria-label="t('pages.market.detail.imagePosition', { index: activeIndex + 1, total: images.length })">
        {{ activeIndex + 1 }} / {{ images.length }}
      </span>
    </div>

    <div v-if="images.length > 1" class="product-gallery__rail">
      <div data-testid="market-detail-gallery" class="product-gallery__thumbnails" :aria-label="t('pages.market.detail.gallery')">
        <button
          v-for="(image, index) in images"
          :key="image"
          type="button"
          :data-testid="`market-detail-gallery-${index}`"
          :aria-label="t('pages.market.detail.galleryImage', { index: index + 1 })"
          :aria-current="displayImage === image || undefined"
          :class="[
            'relative size-14 shrink-0 overflow-hidden rounded-[var(--md-sys-shape-small)] border bg-[var(--md-sys-color-surface-container-low)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-primary)]',
            displayImage === image
              ? 'border-[var(--md-sys-color-primary)] ring-1 ring-[var(--md-sys-color-primary)]'
              : 'border-[var(--md-sys-color-outline-variant)] hover:border-[var(--md-sys-color-primary)]'
          ]"
          @click="selectedImage = image"
        >
          <UIcon v-if="failedImages.has(image)" name="i-lucide-image-off" class="mx-auto size-5 text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true" />
          <img v-else :src="image" alt="" class="size-full object-cover" loading="lazy" @error="failedImages.add(image)">
        </button>
      </div>
    </div>

    <ImageLightbox
      v-if="previewIndex !== null"
      :images="previewImages"
      :index="previewIndex"
      :title="title"
      @select="previewIndex = $event"
      @close="previewIndex = null"
    />
  </div>
</template>

<style scoped>
.product-gallery { display: grid; gap: .75rem; min-width: 0; }
.product-gallery__stage, .product-gallery__rail { min-width: 0; }
.product-gallery__stage { width: 100%; max-height: var(--product-image-max-height, none); }
.product-gallery__thumbnails { display: flex; gap: .75rem; overflow-x: auto; padding: .25rem; scrollbar-width: thin; }
@container product (min-width: 44rem) {
  .product-gallery--multiple { grid-template-columns: 4.5rem minmax(0, 1fr); }
  .product-gallery--multiple .product-gallery__stage { grid-area: 1 / 2; }
  .product-gallery__rail { position: relative; grid-area: 1 / 1; min-height: 0; }
  .product-gallery__thumbnails { position: absolute; inset: 0; flex-direction: column; overflow-x: hidden; overflow-y: auto; }
}
</style>
