<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import type { GalleryDetailDTO, GalleryImageView } from '../../../features/content/model/gallery-detail'

const props = defineProps<{
  images: GalleryImageView[]
  layoutStyle: GalleryDetailDTO['layoutStyle']
  title: string
}>()

const { t } = useI18n()
const activeIndex = ref(0)
const dialogOpen = ref(false)
const sheetOpen = ref(false)
const failed = ref(new Set<string>())
const visibleCount = ref(24)

// 缩放与平移响应式状态
const scale = ref(1)
const translateX = ref(0)
const translateY = ref(0)
const isDragging = ref(false)

// 手势记录辅助变量
let dragStartX = 0
let dragStartY = 0
let initialTranslateX = 0
let initialTranslateY = 0
let touchStartX = 0
let touchStartY = 0
let touchStartTime = 0
let initialPinchDistance = 0
let initialPinchScale = 1
let isPinching = false

const activeImage = computed(() => props.images[activeIndex.value] ?? null)
const visibleImages = computed(() => props.layoutStyle === 'SLIDESHOW' ? props.images.slice(0, 1) : props.images.slice(0, visibleCount.value))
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

function resetZoom() {
  scale.value = 1
  translateX.value = 0
  translateY.value = 0
  isDragging.value = false
}

function open(index: number) {
  activeIndex.value = index
  dialogOpen.value = true
  sheetOpen.value = false
  resetZoom()
}

function close() {
  dialogOpen.value = false
  sheetOpen.value = false
  resetZoom()
}

function move(delta: number) {
  if (props.images.length > 1) {
    activeIndex.value = (activeIndex.value + delta + props.images.length) % props.images.length
    resetZoom()
  }
}

function selectFromSheet(index: number) {
  activeIndex.value = index
  resetZoom()
}

function toggleSheet() {
  sheetOpen.value = !sheetOpen.value
}

// 鼠标滚轮自然无级缩放
function handleWheel(event: WheelEvent) {
  const delta = event.deltaY < 0 ? 0.25 : -0.25
  const newScale = Math.min(5, Math.max(1, scale.value + delta))
  if (newScale === 1) {
    resetZoom()
  } else {
    scale.value = Number(newScale.toFixed(2))
  }
}

// 双击快捷放大 / 还原
function handleDblClick() {
  if (scale.value > 1.1) {
    resetZoom()
  } else {
    scale.value = 2.5
    translateX.value = 0
    translateY.value = 0
  }
}

// 鼠标拖拽平移图片（当处于放大态时）
function handleMouseDown(event: MouseEvent) {
  if (scale.value <= 1) return
  isDragging.value = true
  dragStartX = event.clientX
  dragStartY = event.clientY
  initialTranslateX = translateX.value
  initialTranslateY = translateY.value
  event.preventDefault()
}

function handleMouseMove(event: MouseEvent) {
  if (!isDragging.value || scale.value <= 1) return
  const dx = event.clientX - dragStartX
  const dy = event.clientY - dragStartY
  translateX.value = initialTranslateX + dx
  translateY.value = initialTranslateY + dy
}

function handleMouseUp() {
  isDragging.value = false
}

// 移动端手势（双指捏合缩放 + 单指左右滑动手势切图）
function getTouchDistance(e: TouchEvent) {
  const first = e.touches[0]
  const second = e.touches[1]
  if (!first || !second) return 0
  const dx = first.clientX - second.clientX
  const dy = first.clientY - second.clientY
  return Math.hypot(dx, dy)
}

function handleTouchStart(event: TouchEvent) {
  if (event.touches.length === 2) {
    isPinching = true
    initialPinchDistance = getTouchDistance(event)
    initialPinchScale = scale.value
  } else if (event.touches.length === 1) {
    const touch = event.touches[0]
    if (!touch) return
    isPinching = false
    touchStartX = touch.clientX
    touchStartY = touch.clientY
    touchStartTime = Date.now()
    if (scale.value > 1) {
      isDragging.value = true
      dragStartX = touch.clientX
      dragStartY = touch.clientY
      initialTranslateX = translateX.value
      initialTranslateY = translateY.value
    }
  }
}

function handleTouchMove(event: TouchEvent) {
  if (isPinching && event.touches.length === 2) {
    const currentDistance = getTouchDistance(event)
    if (initialPinchDistance > 0) {
      const pinchRatio = currentDistance / initialPinchDistance
      const nextScale = Math.min(5, Math.max(1, initialPinchScale * pinchRatio))
      scale.value = Number(nextScale.toFixed(2))
      if (scale.value === 1) {
        translateX.value = 0
        translateY.value = 0
      }
    }
    event.preventDefault()
  } else if (isDragging.value && scale.value > 1 && event.touches.length === 1) {
    const touch = event.touches[0]
    if (!touch) return
    const dx = touch.clientX - dragStartX
    const dy = touch.clientY - dragStartY
    translateX.value = initialTranslateX + dx
    translateY.value = initialTranslateY + dy
    event.preventDefault()
  }
}

function handleTouchEnd(event: TouchEvent) {
  if (isPinching && event.touches.length < 2) {
    isPinching = false
    if (scale.value < 1.05) resetZoom()
    return
  }
  if (isDragging.value) {
    isDragging.value = false
    return
  }
  // 仅在 1x 原图自适应模式下响应单指左右快速滑动手势切图
  if (scale.value <= 1.05 && event.changedTouches.length === 1) {
    const touch = event.changedTouches[0]
    if (!touch) return
    const touchEndX = touch.clientX
    const touchEndY = touch.clientY
    const deltaX = touchEndX - touchStartX
    const deltaY = touchEndY - touchStartY
    const deltaTime = Date.now() - touchStartTime

    // 水平位移 > 45px 且横向滑动幅度明显大于纵向滑动，判定为左右切图
    if (Math.abs(deltaX) > 45 && Math.abs(deltaX) > Math.abs(deltaY) * 1.5 && deltaTime < 400) {
      if (deltaX > 0) {
        move(-1) // 右滑 -> 查看上一张
      } else {
        move(1)  // 左滑 -> 查看下一张
      }
    }
  }
}

function markFailed(image: GalleryImageView) {
  failed.value = new Set([...failed.value, image.id])
}

function showMore() {
  visibleCount.value = Math.min(props.images.length, visibleCount.value + 24)
}

function handleKeydown(event: KeyboardEvent) {
  if (!dialogOpen.value) return
  if (event.key === 'Escape') {
    event.preventDefault()
    if (sheetOpen.value) sheetOpen.value = false
    else close()
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault()
    move(-1)
  } else if (event.key === 'ArrowRight') {
    event.preventDefault()
    move(1)
  }
}

onMounted(() => {
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', handleKeydown)
    window.addEventListener('mouseup', handleMouseUp)
  }
})

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', handleKeydown)
    window.removeEventListener('mouseup', handleMouseUp)
  }
})

watch(() => props.images.map(image => image.id).join('|'), () => {
  visibleCount.value = 24
  activeIndex.value = 0
  dialogOpen.value = false
  sheetOpen.value = false
  resetZoom()
})
</script>

<template>
  <section data-testid="gallery-image-collection" class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface)] p-3 sm:p-4">
    <!-- 图集多图瀑布流 / 网格布局 -->
    <div v-if="images.length" :class="layoutClass" :data-layout="layoutStyle">
      <figure
        v-for="(image, index) in visibleImages"
        :key="image.id"
        data-testid="gallery-detail-image"
        :class="[
          'group relative mb-3.5 cursor-zoom-in overflow-hidden rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-high)] shadow-xs transition-all duration-300 hover:shadow-md',
          layoutStyle === 'MASONRY' ? 'break-inside-avoid' : ''
        ]"
        @click="open(index)"
      >
        <div class="relative overflow-hidden">
          <img
            v-if="imageUrl(image, true) && !failed.has(image.id)"
            decoding="async"
            :src="imageUrl(image, true)"
            :alt="image.altText"
            class="h-auto w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            loading="lazy"
            @error="markFailed(image)"
          >
          <div v-else class="grid aspect-square place-items-center text-[var(--md-sys-color-on-surface-variant)]">
            <UIcon name="i-lucide-image-off" class="size-8 opacity-60" />
          </div>

          <div class="pointer-events-none absolute inset-0 bg-black/0 transition-colors duration-200 group-hover:bg-black/10" />

          <button
            type="button"
            class="absolute right-2.5 top-2.5 size-8 rounded-full bg-black/40 text-white grid place-items-center shadow-sm opacity-0 transition-opacity duration-200 group-hover:opacity-100 hover:bg-black/70 hover:scale-105 active:scale-95 cursor-pointer"
            :aria-label="t('gallery.detail.openImage', { number: index + 1 })"
            @click.stop="open(index)"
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

    <p v-else class="p-8 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]">
      {{ t('gallery.detail.emptyImages') }}
    </p>

    <!-- 加载更多图片 -->
    <div v-if="canLoadMore" class="mt-5 flex justify-center">
      <button
        type="button"
        data-testid="gallery-load-more-images"
        class="inline-flex items-center gap-1.5 rounded-full bg-[var(--md-sys-color-secondary-container)] px-5 py-2.5 text-sm font-semibold text-[var(--md-sys-color-on-secondary-container)] shadow-xs transition hover:scale-105 active:scale-95 cursor-pointer"
        @click="showMore"
      >
        <UIcon name="i-lucide-arrow-down" class="size-4" />
        {{ t('gallery.detail.loadMoreImages', { remaining: images.length - visibleCount }) }}
      </button>
    </div>

    <!-- 现代专业全屏半透明图片灯箱 (支持鼠标滚轮自由无级缩放 / 双指捏合放大 / 左右滑动手势切图) -->
    <Teleport to="body">
      <Transition name="lightbox-fade">
        <div
          v-if="dialogOpen"
          class="gallery-lightbox-overlay fixed inset-0 z-[100] h-screen w-screen overflow-hidden bg-black/95 text-white select-none pointer-events-auto"
          role="dialog"
          aria-modal="true"
          :aria-label="activeImage?.title || title"
        >
          <!-- 极简透明悬浮顶栏 -->
          <div class="gallery-lightbox__headline absolute top-0 inset-x-0 z-40 flex items-center justify-between gap-4 px-4 py-3 sm:px-6 sm:py-4 bg-gradient-to-b from-black/80 to-transparent pointer-events-auto">
            <div class="min-w-0 flex-1 drop-shadow-md">
              <div class="truncate text-sm font-bold sm:text-base text-white">
                {{ activeImage?.title || title }}
              </div>
              <div v-if="activeImage?.caption" class="truncate text-xs text-white/70">
                {{ activeImage.caption }}
              </div>
            </div>

            <div class="flex items-center gap-2.5 sm:gap-3">
              <!-- 缩放倍率提示（处于放大态时显示，点击一键复原） -->
              <button
                v-if="scale > 1"
                type="button"
                class="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/15 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-white backdrop-blur-md transition hover:bg-white/25 active:scale-95 cursor-pointer shadow-md"
                title="点击重置缩放"
                @click.stop="resetZoom"
              >
                <UIcon name="i-lucide-rotate-ccw" class="size-3" />
                <span>{{ Math.round(scale * 100) }}%</span>
              </button>

              <!-- 序号胶囊 (点击展开快速选图) -->
              <button
                type="button"
                class="group inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/60 px-3.5 py-1 text-xs font-semibold tabular-nums text-white backdrop-blur-md transition hover:bg-white/20 active:scale-95 cursor-pointer shadow-md"
                :title="sheetOpen ? '收起图集缩略图' : '点击展开图集快速选图'"
                @click.stop="toggleSheet"
              >
                <UIcon name="i-lucide-layout-grid" class="size-3.5 opacity-75 group-hover:opacity-100" />
                <span>{{ activeIndex + 1 }} / {{ images.length }}</span>
                <UIcon name="i-lucide-chevron-down" class="size-3 transition-transform duration-200" :class="sheetOpen ? 'rotate-180' : ''" />
              </button>

              <!-- 关闭按钮 -->
              <button
                type="button"
                class="size-9 rounded-full grid place-items-center bg-white/10 hover:bg-white/25 active:scale-95 text-white transition-all cursor-pointer"
                :aria-label="t('gallery.detail.close')"
                @click="close"
              >
                <UIcon name="i-lucide-x" class="size-5.5" />
              </button>
            </div>
          </div>

          <!-- 全景自适应大图展示视口 (支持滚轮缩放、双击缩放、拖拽平移与手势) -->
          <div
            class="gallery-lightbox__content absolute inset-0 z-10 flex items-center justify-center p-4 sm:p-8 touch-none"
            :class="scale > 1 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-out'"
            @wheel.prevent="handleWheel"
            @dblclick.prevent="handleDblClick"
            @mousedown="handleMouseDown"
            @mousemove="handleMouseMove"
            @touchstart="handleTouchStart"
            @touchmove="handleTouchMove"
            @touchend="handleTouchEnd"
            @click="scale <= 1 && close()"
          >
            <img
              v-if="activeImage && imageUrl(activeImage)"
              :key="activeImage.id"
              loading="lazy"
              decoding="async"
              :src="imageUrl(activeImage)"
              :alt="activeImage.altText"
              class="gallery-lightbox__image max-h-[84vh] max-w-[90vw] object-contain drop-shadow-[0_12px_40px_rgba(0,0,0,0.85)] will-change-transform select-none pointer-events-auto"
              :style="{
                transform: `translate3d(${translateX}px, ${translateY}px, 0) scale(${scale})`,
                transition: isDragging || isPinching ? 'none' : 'transform 180ms cubic-bezier(0.32, 0.72, 0, 1)'
              }"
              @click.stop
            >
            <div v-else :key="'placeholder'" class="grid size-full place-items-center text-white/60">
              <UIcon name="i-lucide-image-off" class="size-16" />
            </div>
          </div>

          <!-- 悬浮左右切换大按钮（未放大时固定两侧；放大时自动降低透明度避免遮挡） -->
          <button
            v-if="images.length > 1"
            type="button"
            class="gallery-lightbox__navigation gallery-lightbox__navigation--previous fixed left-4 sm:left-6 top-1/2 z-30 size-12 sm:size-14 -mt-6 sm:-mt-7 rounded-full grid place-items-center bg-black/60 hover:bg-black/90 text-white border border-white/20 backdrop-blur-md shadow-2xl transition-all cursor-pointer select-none"
            :class="scale > 1 ? 'opacity-30 hover:opacity-100' : 'opacity-100'"
            :aria-label="t('gallery.detail.previous')"
            @click.stop="move(-1)"
          >
            <UIcon name="i-lucide-chevron-left" class="size-7 sm:size-8" />
          </button>

          <button
            v-if="images.length > 1"
            type="button"
            class="gallery-lightbox__navigation gallery-lightbox__navigation--next fixed right-4 sm:right-6 top-1/2 z-30 size-12 sm:size-14 -mt-6 sm:-mt-7 rounded-full grid place-items-center bg-black/60 hover:bg-black/90 text-white border border-white/20 backdrop-blur-md shadow-2xl transition-all cursor-pointer select-none"
            :class="scale > 1 ? 'opacity-30 hover:opacity-100' : 'opacity-100'"
            :aria-label="t('gallery.detail.next')"
            @click.stop="move(1)"
          >
            <UIcon name="i-lucide-chevron-right" class="size-7 sm:size-8" />
          </button>

          <!-- 缩略图选图抽屉 -->
          <Transition name="sheet-slide">
            <div
              v-show="sheetOpen && images.length > 1"
              class="gallery-thumbnail-drawer absolute bottom-0 inset-x-0 z-40 max-h-[38vh] border-t border-white/15 bg-black/95 p-4 shadow-2xl"
              @click.stop
            >
              <div class="mb-2 flex items-center justify-between px-1 text-xs text-white/75">
                <span class="font-bold tracking-wider">选择图片快速跳转</span>
                <span class="tabular-nums font-mono">{{ activeIndex + 1 }} / {{ images.length }}</span>
              </div>
              <div
                class="flex items-center gap-2.5 overflow-x-auto py-1 overscroll-contain [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.25)_transparent]"
              >
                <button
                  v-for="(img, idx) in images"
                  :key="img.id"
                  type="button"
                  class="group relative size-16 sm:size-20 shrink-0 overflow-hidden rounded-xl border-2 transition duration-150 cursor-pointer"
                  :class="idx === activeIndex ? 'border-white ring-2 ring-white/50 opacity-100 shadow-md' : 'border-transparent opacity-50 hover:opacity-90'"
                  @click="selectFromSheet(idx)"
                >
                  <img
                    v-if="imageUrl(img, true)"
                    decoding="async"
                    :src="imageUrl(img, true)"
                    :alt="img.altText"
                    class="size-full object-cover"
                    loading="lazy"
                  >
                  <span class="absolute bottom-1 right-1 rounded bg-black/75 px-1 py-0.2 text-[9px] tabular-nums font-mono text-white">
                    {{ idx + 1 }}
                  </span>
                </button>
              </div>
            </div>
          </Transition>
        </div>
      </Transition>
    </Teleport>
  </section>
</template>

<style scoped>
.lightbox-fade-enter-active,
.lightbox-fade-leave-active {
  transition: opacity 180ms ease;
}

.lightbox-fade-enter-from,
.lightbox-fade-leave-to {
  opacity: 0;
}

/* 缩略图抽屉滑入滑出 */
.sheet-slide-enter-active,
.sheet-slide-leave-active {
  transition: transform 180ms ease;
}

.sheet-slide-enter-from,
.sheet-slide-leave-to {
  transform: translateY(100%);
}

@media (prefers-reduced-motion: reduce) {
  .lightbox-fade-enter-active,
  .lightbox-fade-leave-active,
  .sheet-slide-enter-active,
  .sheet-slide-leave-active {
    transition: none !important;
  }
}
</style>
