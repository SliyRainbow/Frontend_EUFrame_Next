<script setup lang="ts">
/** 图集按图片比例预留加载区域，保留分批浏览与原图预览，并对单图加载状态做细粒度隔离。 */
import { computed, defineAsyncComponent, ref, shallowRef, triggerRef, watch, type ComponentPublicInstance } from 'vue'
import { useI18n } from '#imports'
import EmptyState from '../../ui/EmptyState.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import { safeImageUrl } from '../../../utils/safeUrl'
import { vImageFailure } from '../../../utils/imageFailure'
import type { GalleryDetailDTO, GalleryImageView } from '../../../features/content/model/galleryDetail'

const ImageLightbox = defineAsyncComponent(() => import('../common/ImageLightbox.vue'))

type GalleryImageLoadState
  = | { status: 'loaded', width: number, height: number }
    | { status: 'failed' }

const props = defineProps<{ images: GalleryImageView[], layoutStyle: GalleryDetailDTO['layoutStyle'], title: string }>()
const { t } = useI18n()
const activeIndex = ref(0)
const dialogOpen = ref(false)
const imageStates = shallowRef(new Map<string, GalleryImageLoadState>())
const visibleCount = ref(24)

/** 预解析图片固定元数据，避免单张图片加载完成时重复序列化与重建基础描述。 */
const normalizedImages = computed(() => props.images.map((image) => {
  const displayUrl = imageUrl(image, true)
  const sourceUrl = imageUrl(image, false)
  const registeredWidth = image.thumbnailWidth === undefined ? image.width : image.thumbnailWidth
  const registeredHeight = image.thumbnailHeight === undefined ? image.height : image.thumbnailHeight
  return {
    ...image,
    key: `${image.id}::${displayUrl}`,
    displayUrl,
    resolvedSourceUrl: sourceUrl,
    registeredWidth,
    registeredHeight,
    lightboxAlt: image.altText || image.title,
    lightboxCaption: [image.title, image.caption].filter(Boolean).join(' · ')
  }
}))

const visibleSlice = computed(() => normalizedImages.value.slice(0, props.layoutStyle === 'SLIDESHOW' ? 1 : visibleCount.value))

const visibleImages = computed(() => {
  const states = imageStates.value
  return visibleSlice.value.map((image) => {
    const state = states.get(image.displayUrl)
    const width = state?.status === 'loaded' ? state.width : image.registeredWidth
    const height = state?.status === 'loaded' ? state.height : image.registeredHeight
    const hasDimensions = Number.isFinite(width) && Number.isFinite(height) && (width ?? 0) > 0 && (height ?? 0) > 0
    return {
      ...image,
      status: image.displayUrl ? state?.status ?? 'loading' : 'failed',
      width: hasDimensions ? width! : undefined,
      height: hasDimensions ? height! : undefined,
      aspectRatio: hasDimensions ? `${width} / ${height}` : '1 / 1'
    }
  })
})
const canLoadMore = computed(() => props.layoutStyle !== 'SLIDESHOW' && visibleCount.value < props.images.length)

const layoutClass = computed(() => {
  if (props.layoutStyle === 'GRID') return 'grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4'
  if (props.layoutStyle === 'SLIDESHOW') return 'grid grid-cols-1 gap-4'
  return 'columns-2 gap-3.5 sm:columns-3 md:columns-4'
})

function imageUrl(image?: GalleryImageView | null, thumbnail = false) {
  if (!image) return ''
  return safeImageUrl(thumbnail ? image.thumbnailUrl : image.sourceUrl)
}

const lightboxImages = computed(() => normalizedImages.value.map(image => ({
  id: image.id, src: image.resolvedSourceUrl, thumbnail: image.displayUrl,
  alt: image.lightboxAlt, caption: image.lightboxCaption
})))

function open(index: number, event: MouseEvent) {
  const source = event.currentTarget
  if (source instanceof HTMLElement) {
    const trigger = source.matches('button') ? source : source.querySelector('button')
    trigger?.focus({ preventScroll: true })
  }
  activeIndex.value = index
  dialogOpen.value = true
}

function markLoaded(image: HTMLImageElement) {
  const source = image.getAttribute('src') ?? ''
  const width = image.naturalWidth
  const height = image.naturalHeight
  if (!source || !width || !height) return
  const current = imageStates.value.get(source)
  if (current?.status === 'loaded' && current.width === width && current.height === height) return
  imageStates.value.set(source, { status: 'loaded', width, height })
  triggerRef(imageStates)
}

/** 同步已完成的图片，避免缓存命中或客户端接管前遗漏加载事件。 */
function inspectImage(element: Element | ComponentPublicInstance | null) {
  if (element instanceof HTMLImageElement && element.complete) markLoaded(element)
}

function imageLoaded(event: Event) {
  if (event.target instanceof HTMLImageElement) markLoaded(event.target)
}

function markFailed(source: string) {
  if (imageStates.value.get(source)?.status === 'failed') return
  imageStates.value.set(source, { status: 'failed' })
  triggerRef(imageStates)
}

function retryImage(source: string) {
  if (imageStates.value.get(source)?.status !== 'failed') return
  imageStates.value.delete(source)
  triggerRef(imageStates)
}

function isImagePending(status: string): boolean {
  return status === 'loading'
}

function showMore() { visibleCount.value = Math.min(props.images.length, visibleCount.value + 24) }

watch(() => normalizedImages.value.map(image => `${image.key}::${image.resolvedSourceUrl}`).join('\n'), () => {
  visibleCount.value = 24
  imageStates.value = new Map()
  activeIndex.value = 0
  dialogOpen.value = false
})
</script>

<template>
  <section data-testid="gallery-image-collection" class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface)] p-3 sm:p-4">
    <div v-if="images.length" :class="layoutClass" :data-layout="layoutStyle">
      <figure
        v-for="(image, index) in visibleImages"
        :key="image.key"
        data-testid="gallery-detail-image"
        :aria-busy="image.status === 'loading' || undefined"
        :class="[
          'group relative mb-3.5 overflow-hidden rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-high)] shadow-xs [contain:layout_paint]',
          image.status === 'loaded' ? 'cursor-zoom-in transition-shadow duration-300 hover:shadow-md' : '',
          layoutStyle === 'MASONRY' ? 'break-inside-avoid' : ''
        ]"
        @click="image.status === 'loaded' && open(index, $event)"
      >
        <div data-testid="gallery-image-frame" class="relative overflow-hidden" :style="image.status === 'failed' ? undefined : { aspectRatio: image.aspectRatio }">
          <img
            v-if="image.status !== 'failed'"
            :ref="inspectImage"
            v-image-failure="markFailed"
            :src="image.displayUrl"
            :alt="image.altText"
            :width="image.width"
            :height="image.height"
            class="absolute inset-0 size-full object-contain transition-transform duration-300 group-hover:scale-[1.02]"
            :class="{ 'opacity-0': image.status === 'loading' }"
            :aria-hidden="image.status === 'loading' || undefined"
            :loading="index === 0 ? 'eager' : 'lazy'"
            :fetchpriority="index === 0 ? 'high' : undefined"
            decoding="async"
            @load="imageLoaded"
          >
          <div v-if="image.status === 'loading'" data-testid="gallery-image-skeleton" class="size-full ef-shimmer" role="img" :aria-label="t('gallery.detail.imageLoading', { number: index + 1 })" />
          <LoadErrorState v-else-if="image.status === 'failed'" compact :pending="isImagePending(image.status)" :message="t('gallery.detail.imageLoadFailed')" :retryable="Boolean(image.displayUrl)" :retry-test-id="`gallery-image-retry-${index}`" @retry="retryImage(image.displayUrl)" />

          <div v-if="image.status === 'loaded'" class="pointer-events-none absolute inset-0 bg-black/0 transition-colors duration-200 group-hover:bg-black/10" />

          <button
            v-if="image.status === 'loaded'"
            type="button"
            class="absolute right-2.5 top-2.5 size-8 rounded-full bg-black/40 text-white grid place-items-center shadow-sm opacity-0 transition-opacity duration-200 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-black/70 hover:scale-105 active:scale-95 cursor-pointer"
            :aria-label="t('gallery.detail.openImage', { number: index + 1 })"
            @click.stop="open(index, $event)"
          >
            <UIcon name="i-lucide-maximize-2" class="size-4" />
          </button>
        </div>

        <figcaption v-if="image.title || image.caption" class="px-3.5 py-2.5 text-xs leading-normal text-[var(--md-sys-color-on-surface-variant)]">
          <strong v-if="image.title" class="font-bold text-[var(--md-sys-color-on-surface)]">{{ image.title }}</strong>
          <span v-if="image.title && image.caption"> · </span>
          <span v-if="image.caption" class="opacity-80">{{ image.caption }}</span>
        </figcaption>
      </figure>
    </div>

    <EmptyState v-else data-testid="gallery-images-empty" icon="i-lucide-images" :title="t('gallery.detail.emptyImagesTitle')" :message="t('gallery.detail.emptyImages')" />

    <div v-if="canLoadMore" class="mt-5 flex justify-center">
      <button
        type="button"
        data-testid="gallery-load-more-images"
        class="ui-action ui-action--tonal"
        @click="showMore"
      >
        <UIcon name="i-lucide-arrow-down" class="size-4" />
        {{ t('gallery.detail.loadMoreImages', { remaining: images.length - visibleCount }) }}
      </button>
    </div>
    <div v-else-if="layoutStyle === 'SLIDESHOW' && images.length > 1" class="mt-5 flex justify-center">
      <button type="button" data-testid="gallery-view-all-images" class="ui-action ui-action--tonal" @click="open(0, $event)">
        <UIcon name="i-lucide-images" class="size-4" />{{ t('gallery.detail.viewAllImages', { count: images.length }) }}
      </button>
    </div>

    <ImageLightbox
      v-if="dialogOpen && images.length" :title="title" :images="lightboxImages" :index="activeIndex"
      @select="activeIndex = $event" @close="dialogOpen = false"
    />
  </section>
</template>
