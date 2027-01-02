<script setup lang="ts">
/**
 * 商城商品详情主舞台媒体画廊组件。
 *
 * 融合主图介绍视频与商品图册：配置视频时首屏默认激活视频舞台，并在左上角提供无遮挡的「视频 / 图册」胶囊切换及缩略图轨首格视频入口；
 * 买家主动切换带规格图的款式时自动切至对应规格图，点击大图可打开灯箱检视原图。
 */
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import { useI18n } from '#imports'
import LoadErrorState from '../ui/LoadErrorState.vue'
import { safeImageUrl, safeMediaUrl } from '../../utils/safeUrl'

const ImageLightbox = defineAsyncComponent(() => import('../content/common/ImageLightbox.vue'))
const ShowcaseVideoPlayer = defineAsyncComponent(() => import('../media/ShowcaseVideoPlayer.vue'))

const props = withDefaults(defineProps<{
  productId: string
  title: string
  coverUrl: string | null
  videoUrl?: string | null
  imageUrls: string[]
  skuId: string | null
  skuImageUrl: string | null
}>(), {
  videoUrl: null
})

const { t } = useI18n()
const selectedImage = ref<string | null>(null)
const failedImages = ref(new Set<string>())
const loadedImages = ref(new Set<string>())
const previewIndex = ref<number | null>(null)
const displayedImage = ref<HTMLImageElement | null>(null)
const fallbackFlightImage = ref<HTMLImageElement | null>(null)

defineExpose({
  getDisplayedImage: () => displayedImage.value ?? fallbackFlightImage.value
})

const safeVideoSrc = computed(() => safeMediaUrl(props.videoUrl))
const hasVideo = computed(() => Boolean(safeVideoSrc.value))

const images = computed(() => {
  const gallery = [...new Set(props.imageUrls.map(url => safeImageUrl(url)).filter(Boolean))]
  const cover = safeImageUrl(props.coverUrl)
  return gallery.length ? gallery : cover ? [cover] : []
})

const videoPoster = computed(() => {
  const cover = safeImageUrl(props.coverUrl)
  if (cover && !failedImages.value.has(cover)) return cover
  return images.value.find(url => !failedImages.value.has(url)) ?? ''
})

const activeMode = ref<'video' | 'image'>(hasVideo.value ? 'video' : 'image')
const showingVideo = computed(() => hasVideo.value && activeMode.value === 'video')
const hasRail = computed(() => images.value.length > 1 || (hasVideo.value && images.value.length >= 1))

/** 规格切换优先展示规格图；用户随后选择的图册图片覆盖该选择。 */
const displayImage = computed(() => selectedImage.value ?? (safeImageUrl(props.skuImageUrl) || images.value[0] || ''))
const activeIndex = computed(() => images.value.indexOf(displayImage.value))
const previewImages = computed(() => {
  const urls = images.value.includes(displayImage.value) ? images.value : [displayImage.value, ...images.value].filter(Boolean)
  return urls.map(src => ({ id: src, src, alt: props.title }))
})

function selectVideoMode() {
  if (!hasVideo.value) return
  previewIndex.value = null
  activeMode.value = 'video'
}

function selectPhotosMode() {
  activeMode.value = 'image'
}

function selectGalleryImage(image: string) {
  selectedImage.value = image
  activeMode.value = 'image'
}

function openPreview() {
  previewIndex.value = previewImages.value.findIndex(image => image.src === displayImage.value)
}

function retryImage() {
  failedImages.value.delete(displayImage.value)
  loadedImages.value.delete(displayImage.value)
}

watch(() => props.skuId, (nextSkuId, prevSkuId) => {
  selectedImage.value = null
  if (prevSkuId !== undefined && nextSkuId !== prevSkuId && safeImageUrl(props.skuImageUrl)) {
    activeMode.value = 'image'
  }
})

watch(hasVideo, (available) => {
  activeMode.value = available ? 'video' : 'image'
})

watch(() => props.productId, () => {
  selectedImage.value = null
  previewIndex.value = null
  failedImages.value.clear()
  loadedImages.value.clear()
  activeMode.value = hasVideo.value ? 'video' : 'image'
})

watch(displayImage, () => { previewIndex.value = null })
</script>

<template>
  <div data-testid="product-image-gallery" class="product-gallery" :class="{ 'product-gallery--multiple': hasRail }">
    <div data-testid="market-detail-image-stage" class="product-gallery__stage relative aspect-square overflow-hidden rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-low)]">
      <!-- 顶部无遮挡「视频 / 图册」双态切换胶囊 -->
      <div
        v-if="hasVideo && images.length > 0"
        data-testid="market-detail-media-switch"
        role="group"
        :aria-label="t('pages.market.detail.mediaModeSwitch')"
        class="absolute top-3 left-3 z-10 inline-flex items-center rounded-full border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface)]/88 p-0.5 text-xs shadow-sm backdrop-blur-md"
      >
        <button
          type="button"
          data-testid="market-detail-mode-video"
          :aria-pressed="showingVideo"
          class="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-primary)]"
          :class="showingVideo
            ? 'bg-[var(--md-sys-color-primary)] font-semibold text-[var(--md-sys-color-on-primary)]'
            : 'text-[var(--md-sys-color-on-surface)] hover:text-[var(--md-sys-color-primary)]'"
          @click="selectVideoMode"
        >
          <UIcon name="i-lucide-play" class="size-3 fill-current" aria-hidden="true" />
          <span>{{ t('pages.market.detail.videoTab') }}</span>
        </button>
        <button
          type="button"
          data-testid="market-detail-mode-photos"
          :aria-pressed="!showingVideo"
          class="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-primary)]"
          :class="!showingVideo
            ? 'bg-[var(--md-sys-color-primary)] font-semibold text-[var(--md-sys-color-on-primary)]'
            : 'text-[var(--md-sys-color-on-surface)] hover:text-[var(--md-sys-color-primary)]'"
          @click="selectPhotosMode"
        >
          <UIcon name="i-lucide-images" class="size-3" aria-hidden="true" />
          <span>{{ t('pages.market.detail.photosTab') }}</span>
        </button>
      </div>

      <!-- 主图介绍视频舞台 -->
      <template v-if="showingVideo">
        <ShowcaseVideoPlayer
          :src="safeVideoSrc"
          :poster="videoPoster"
          :title="title"
          :active="showingVideo"
          test-id-prefix="market-detail-video"
        />
        <img
          v-if="displayImage"
          ref="fallbackFlightImage"
          :src="displayImage"
          alt=""
          aria-hidden="true"
          class="pointer-events-none invisible absolute inset-0 size-full object-contain"
        >
      </template>

      <!-- 商品图片舞台 -->
      <template v-else>
        <LoadErrorState
          v-if="displayImage && failedImages.has(displayImage)"
          compact
          :pending="Boolean(displayImage) && !loadedImages.has(displayImage) && !failedImages.has(displayImage)"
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
        <span v-if="images.length > 1 && activeIndex >= 0" class="pointer-events-none absolute bottom-3 left-3 rounded-full bg-[var(--md-sys-color-surface)] px-2.5 py-1.5 text-xs tabular-nums text-[var(--md-sys-color-on-surface)]" :aria-label="t('pages.market.detail.imagePosition', { index: activeIndex + 1, total: images.length })">
          {{ activeIndex + 1 }} / {{ images.length }}
        </span>
      </template>
    </div>

    <div v-if="hasRail" class="product-gallery__rail">
      <div data-testid="market-detail-gallery" class="product-gallery__thumbnails" :aria-label="t('pages.market.detail.gallery')">
        <button
          v-if="hasVideo"
          type="button"
          data-testid="market-detail-gallery-video"
          :aria-label="t('pages.market.detail.galleryVideo')"
          :aria-current="showingVideo || undefined"
          :class="[
            'relative size-14 shrink-0 cursor-pointer overflow-hidden rounded-[var(--md-sys-shape-small)] border bg-[var(--md-sys-color-surface-container)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-primary)]',
            showingVideo
              ? 'border-[var(--md-sys-color-primary)] ring-1 ring-[var(--md-sys-color-primary)]'
              : 'border-[var(--md-sys-color-outline-variant)] hover:border-[var(--md-sys-color-primary)]'
          ]"
          @click="selectVideoMode"
        >
          <img
            v-if="videoPoster"
            :src="videoPoster"
            alt=""
            class="size-full object-cover brightness-75"
            loading="lazy"
            @error="failedImages.add(videoPoster)"
          >
          <span class="absolute inset-0 grid place-items-center bg-black/25">
            <span class="grid size-6 place-items-center rounded-full bg-black/65 text-white backdrop-blur-xs">
              <UIcon name="i-lucide-play" class="ml-0.5 size-3.5 fill-current" aria-hidden="true" />
            </span>
          </span>
        </button>

        <button
          v-for="(image, index) in images"
          :key="image"
          type="button"
          :data-testid="`market-detail-gallery-${index}`"
          :aria-label="t('pages.market.detail.galleryImage', { index: index + 1 })"
          :aria-current="(!showingVideo && displayImage === image) || undefined"
          :class="[
            'relative size-14 shrink-0 cursor-pointer overflow-hidden rounded-[var(--md-sys-shape-small)] border bg-[var(--md-sys-color-surface-container-low)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-primary)]',
            !showingVideo && displayImage === image
              ? 'border-[var(--md-sys-color-primary)] ring-1 ring-[var(--md-sys-color-primary)]'
              : 'border-[var(--md-sys-color-outline-variant)] hover:border-[var(--md-sys-color-primary)]'
          ]"
          @click="selectGalleryImage(image)"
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
.product-gallery__thumbnails { display: flex; gap: .75rem; overflow-x: auto; padding: .25rem; }
@container product (min-width: 42rem) {
  .product-gallery--multiple { grid-template-columns: 4.5rem minmax(0, 1fr); }
  .product-gallery--multiple .product-gallery__stage { grid-area: 1 / 2; }
  .product-gallery__rail { position: relative; grid-area: 1 / 1; min-height: 0; }
  .product-gallery__thumbnails { position: absolute; inset: 0; flex-direction: column; overflow-x: hidden; overflow-y: auto; }
}
</style>
