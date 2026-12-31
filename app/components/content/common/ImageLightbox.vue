<script setup lang="ts">
/**
 * 通用全屏图片灯箱：承载无损原图缩放平移、多图切换与底部悬浮胶片预览坞。
 *
 * 针对多图高清原画场景提供两项性能保障：
 * 1. 主图带宽优先：图集规模较大时，优先等待当前主图完成加载（或达到短超时上限）后再装载未缓存缩略图；
 * 2. 横向虚拟窗口：长图集仅挂载可视滚动窗口及缓冲区内的缩略图节点，两侧以精确等宽占位维持滚动条几何比例。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, triggerRef, watch } from 'vue'
import { useI18n } from '#imports'
import type { LightboxImageItem } from '../../../composables/ui/useImageLightbox'
import { useReducedMotion } from '../../../composables/ui/useReducedMotion'
import { downloadImageFile } from '../../../utils/imageDownload'
import UIcon from '../../ui/UIcon.vue'

const THUMB_SIZE = 52
const THUMB_GAP = 8
const THUMB_STRIDE = THUMB_SIZE + THUMB_GAP
const VIRTUAL_THRESHOLD = 24
const VIRTUAL_OVERSCAN = 6
const LARGE_GALLERY_THRESHOLD = 12
const ACTIVE_PRIORITY_TIMEOUT_MS = 360
const MIN_SCALE = 1
const MAX_SCALE = 5
const ZOOM_STEP = 0.5
const PAN_STEP = 64

const props = withDefaults(defineProps<{
  images: LightboxImageItem[]
  index: number
  title: string
  allowDownload?: boolean
}>(), {
  allowDownload: true
})
const emit = defineEmits<{ close: [], select: [index: number] }>()
const { t } = useI18n()
const reducedMotion = useReducedMotion()
const dialog = ref<HTMLDialogElement | null>(null)
const stage = ref<HTMLElement | null>(null)
const image = ref<HTMLImageElement | null>(null)
const strip = ref<HTMLElement | null>(null)
const active = computed(() => props.images[props.index])
const multiple = computed(() => props.images.length > 1)
const showThumbnails = ref(false)
const scale = ref(1)
const offset = ref({ x: 0, y: 0 })
const fingers = new Map<number, { x: number, y: number }>()
const failed = ref(false)
const activeReady = ref(false)
const downloading = ref(false)
const zoomAnnouncement = ref('')
const canManipulateImage = computed(() => Boolean(active.value?.src && !failed.value))
const canZoomIn = computed(() => canManipulateImage.value && scale.value < MAX_SCALE)
const canZoomOut = computed(() => canManipulateImage.value && scale.value > MIN_SCALE)
const canResetZoom = computed(() => canManipulateImage.value && (scale.value > MIN_SCALE || offset.value.x !== 0 || offset.value.y !== 0))
const showPanControls = computed(() => canManipulateImage.value && scale.value > MIN_SCALE)
const canDownload = computed(() => Boolean(props.allowDownload && active.value?.src && !failed.value))
const blobRevokeTimers = new Map<string, ReturnType<typeof setTimeout>>()
const warmThumbnails = shallowRef(new Set<string>())
const stripScrollLeft = ref(0)
const stripViewportWidth = ref(672)
const pixels = ref<{ width: number, height: number } | null>(null)

let opener: HTMLElement | null = null
let priorityTimer: ReturnType<typeof setTimeout> | null = null
let start = { x: 0, y: 0 }
let origin = { x: 0, y: 0 }
let pinchDistance = 0
let pinchScale = 1
let wasPinched = false
let suppressClick = false

/** 小尺寸图片最高按 2 倍像素放大检视，大幅原图自适应受控画布高度。 */
const pictureStyle = computed(() => {
  if (!pixels.value) return undefined
  const { width, height } = pixels.value
  const magnification = Math.max(1, Math.min(2, 420 / Math.max(width, height)))
  return { '--preview-width': width * magnification + 'px', '--preview-ratio': width / height }
})

const allowFilmstripSources = computed(() => props.images.length <= LARGE_GALLERY_THRESHOLD || activeReady.value)
const stripOverflowing = ref(false)

const virtualWindow = computed(() => {
  const total = props.images.length
  if (total <= VIRTUAL_THRESHOLD) {
    return {
      start: 0,
      end: total,
      leadingSpace: 0,
      trailingSpace: 0,
      items: props.images.map((entry, itemIndex) => ({ entry, index: itemIndex }))
    }
  }
  const rawStart = Math.floor(stripScrollLeft.value / THUMB_STRIDE) - VIRTUAL_OVERSCAN
  const windowSize = Math.max(VIRTUAL_THRESHOLD, Math.ceil(stripViewportWidth.value / THUMB_STRIDE) + VIRTUAL_OVERSCAN * 2)
  const startIndex = Math.max(0, Math.min(rawStart, total - windowSize))
  const endIndex = Math.min(total, startIndex + windowSize)
  const trailingCount = total - endIndex
  return {
    start: startIndex,
    end: endIndex,
    leadingSpace: startIndex > 0 ? startIndex * THUMB_STRIDE - THUMB_GAP : 0,
    trailingSpace: trailingCount > 0 ? trailingCount * THUMB_STRIDE - THUMB_GAP : 0,
    items: props.images.slice(startIndex, endIndex).map((entry, offsetIndex) => ({
      entry,
      index: startIndex + offsetIndex
    }))
  }
})

function clearPriorityTimer() {
  if (priorityTimer !== null) {
    clearTimeout(priorityTimer)
    priorityTimer = null
  }
}

function schedulePriorityFallback() {
  clearPriorityTimer()
  if (!active.value?.src || props.images.length <= LARGE_GALLERY_THRESHOLD) {
    activeReady.value = true
    return
  }
  priorityTimer = setTimeout(() => {
    priorityTimer = null
    activeReady.value = true
  }, ACTIVE_PRIORITY_TIMEOUT_MS)
}

function rememberWarmUrl(url?: string) {
  if (!url || warmThumbnails.value.has(url)) return
  warmThumbnails.value.add(url)
  triggerRef(warmThumbnails)
}

function thumbnailUrl(entry: LightboxImageItem, itemIndex: number): string {
  const candidate = entry.thumbnail || entry.src
  if (!candidate) return ''
  if (itemIndex === props.index || allowFilmstripSources.value || warmThumbnails.value.has(candidate)) {
    return candidate
  }
  return ''
}

function measureImage() {
  const img = image.value
  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    pixels.value = { width: img.naturalWidth, height: img.naturalHeight }
    activeReady.value = true
    clearPriorityTimer()
    rememberWarmUrl(active.value?.thumbnail || active.value?.src)
  }
}

function select(delta: number) {
  if (multiple.value) emit('select', (props.index + delta + props.images.length) % props.images.length)
}

function pan(x: number, y: number) {
  if (!stage.value || !image.value) return
  const roomX = Math.max(0, (image.value.offsetWidth * scale.value - stage.value.clientWidth) / 2)
  const roomY = Math.max(0, (image.value.offsetHeight * scale.value - stage.value.clientHeight) / 2)
  offset.value = { x: Math.min(roomX, Math.max(-roomX, x)), y: Math.min(roomY, Math.max(-roomY, y)) }
}

function panBy(dx: number, dy: number) {
  if (!showPanControls.value) return
  pan(offset.value.x + dx, offset.value.y + dy)
}

function zoom(value: number, options: { announce?: boolean } = {}) {
  const previous = scale.value
  const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.round(value * 100) / 100))
  scale.value = next
  pan(offset.value.x, offset.value.y)
  if (options.announce !== false && next !== previous) {
    zoomAnnouncement.value = t('imageViewer.zoomStatus', { percent: Math.round(next * 100) })
  }
}

function zoomBy(delta: number) {
  if (!canManipulateImage.value) return
  zoom(scale.value + delta)
}

function resetZoom() {
  if (!canManipulateImage.value) return
  scale.value = MIN_SCALE
  offset.value = { x: 0, y: 0 }
  zoomAnnouncement.value = t('imageViewer.zoomResetStatus')
}

function reset() {
  scale.value = MIN_SCALE
  offset.value = { x: 0, y: 0 }
  zoomAnnouncement.value = ''
  fingers.clear()
  wasPinched = false
  failed.value = false
  pixels.value = null
  activeReady.value = false
  schedulePriorityFallback()
  void nextTick(measureImage)
}

function distance() {
  const [a, b] = fingers.values()
  return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
}

function pointerDown(event: PointerEvent) {
  if (event.button !== 0 || !stage.value || (event.target instanceof Element && event.target.closest('button'))) return
  suppressClick = false
  fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  if (fingers.size === 1) {
    wasPinched = false
    start = { x: event.clientX, y: event.clientY }
    origin = { ...offset.value }
  } else if (fingers.size === 2) {
    wasPinched = true
    pinchDistance = distance()
    pinchScale = scale.value
  }
  if (event.target instanceof Element) event.target.setPointerCapture(event.pointerId)
}

function pointerMove(event: PointerEvent) {
  if (!fingers.has(event.pointerId)) return
  fingers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  if (fingers.size === 2 && pinchDistance > 0) zoom(pinchScale * distance() / pinchDistance)
  else if (!wasPinched && scale.value > 1) pan(origin.x + event.clientX - start.x, origin.y + event.clientY - start.y)
}

function pointerUp(event: PointerEvent) {
  if (!fingers.delete(event.pointerId)) return
  const dx = event.clientX - start.x
  const dy = event.clientY - start.y
  suppressClick = wasPinched || Math.abs(dx) + Math.abs(dy) > 8
  if (!wasPinched && event.type === 'pointerup' && event.pointerType !== 'mouse'
    && scale.value === 1 && Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) select(dx > 0 ? -1 : 1)
}

function onCancel(event: Event) {
  event.preventDefault()
  if (showThumbnails.value) showThumbnails.value = false
  else emit('close')
}

function keydown(event: KeyboardEvent) {
  if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return
  if (dialog.value && event.target instanceof Node && !dialog.value.contains(event.target)) return

  if (canManipulateImage.value) {
    if (event.key === '+' || event.key === '=') {
      event.preventDefault()
      zoomBy(ZOOM_STEP)
      return
    }
    if (event.key === '-') {
      event.preventDefault()
      zoomBy(-ZOOM_STEP)
      return
    }
    if (event.key === '0') {
      event.preventDefault()
      resetZoom()
      return
    }
  }

  if (showPanControls.value) {
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      panBy(0, PAN_STEP)
      return
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      panBy(0, -PAN_STEP)
      return
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      panBy(PAN_STEP, 0)
      return
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      panBy(-PAN_STEP, 0)
      return
    }
  }

  if (scale.value === MIN_SCALE && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
    event.preventDefault()
    select(event.key === 'ArrowLeft' ? -1 : 1)
  }
}

function imageFailed() {
  failed.value = true
  activeReady.value = true
  clearPriorityTimer()
}

function revokePendingBlobUrls() {
  for (const [objectUrl, timer] of blobRevokeTimers) {
    clearTimeout(timer)
    URL.revokeObjectURL(objectUrl)
  }
  blobRevokeTimers.clear()
}

async function downloadActiveImage() {
  const current = active.value
  if (!canDownload.value || !current?.src || downloading.value) return
  downloading.value = true
  try {
    await downloadImageFile(current.src, {
      alt: current.alt,
      title: props.title,
      index: props.index,
      total: props.images.length,
      onBlobUrlCreated(objectUrl) {
        const timer = setTimeout(() => {
          URL.revokeObjectURL(objectUrl)
          blobRevokeTimers.delete(objectUrl)
        }, 60_000)
        blobRevokeTimers.set(objectUrl, timer)
      }
    })
  } finally {
    downloading.value = false
  }
}

function syncStripMetrics() {
  const element = strip.value
  if (!element) return
  stripScrollLeft.value = element.scrollLeft
  if (element.clientWidth > 0) stripViewportWidth.value = element.clientWidth
  stripOverflowing.value = element.scrollWidth > element.clientWidth + 2
}

function centerActiveThumbnail(smooth: boolean) {
  const element = strip.value
  if (!element) return
  if (element.clientWidth > 0) stripViewportWidth.value = element.clientWidth
  const totalWidth = props.images.length * THUMB_STRIDE - THUMB_GAP
  const maxScroll = Math.max(0, totalWidth - stripViewportWidth.value)
  stripOverflowing.value = maxScroll > 2
  const target = Math.max(0, Math.min(maxScroll, props.index * THUMB_STRIDE - (stripViewportWidth.value - THUMB_SIZE) / 2))
  stripScrollLeft.value = target
  element.scrollTo?.({ left: target, behavior: smooth && !reducedMotion.value ? 'smooth' : 'auto' })
}

function onStripWheel(event: WheelEvent) {
  const element = strip.value
  if (!element || element.scrollWidth <= element.clientWidth) return
  if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
    event.preventDefault()
    element.scrollLeft += event.deltaY
    stripScrollLeft.value = element.scrollLeft
  }
}

watch(() => active.value?.id, reset)
watch(showThumbnails, (openState) => {
  if (openState) void nextTick(() => centerActiveThumbnail(false))
})
watch(() => props.index, () => {
  if (showThumbnails.value) void nextTick(() => centerActiveThumbnail(true))
})

onMounted(() => {
  opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
  dialog.value?.showModal()
  schedulePriorityFallback()
  measureImage()
})

onBeforeUnmount(() => {
  clearPriorityTimer()
  revokePendingBlobUrls()
  dialog.value?.close()
  if (opener?.isConnected) opener.focus({ preventScroll: true })
})
</script>

<template>
  <dialog ref="dialog" class="image-lightbox" :aria-label="title" @cancel="onCancel" @keydown="keydown">
    <span
      class="sr-only"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-testid="image-lightbox-zoom-status"
    >{{ zoomAnnouncement }}</span>
    <div
      ref="stage"
      class="image-lightbox__stage"
      :class="{
        'is-zoomed': scale > 1,
        'has-caption': Boolean(active?.caption),
        'has-footer': multiple || Boolean(active?.caption),
        'has-filmstrip': multiple && showThumbnails
      }"
      @pointerdown="pointerDown" @pointermove="pointerMove" @pointerup="pointerUp" @pointercancel="pointerUp"
      @wheel.prevent="zoom(scale + ($event.deltaY < 0 ? 0.25 : -0.25))"
      @click.self="!suppressClick && scale === 1 && emit('close')"
    >
      <div class="image-lightbox__picture" :class="{ 'is-measured': pixels }" :style="pictureStyle">
        <img
          v-if="active?.src && !failed"
          ref="image"
          class="image-lightbox__image"
          :src="active.src"
          :alt="active.alt || title"
          decoding="async"
          draggable="false"
          :style="{ transform: 'translate(' + offset.x + 'px,' + offset.y + 'px) scale(' + scale + ')' }"
          @dblclick.stop="zoom(scale === 1 ? 2 : 1)" @load="measureImage" @error="imageFailed"
        >
        <span v-else role="status">{{ t('common.loadFailed') }}</span>
        <div class="image-lightbox__tools" :class="{ 'is-attached': !multiple && scale === 1 && !failed }">
          <button
            v-if="canDownload"
            type="button"
            data-testid="image-lightbox-download"
            class="image-lightbox__control"
            :aria-label="t(downloading ? 'imageViewer.downloading' : 'imageViewer.download')"
            :title="t(downloading ? 'imageViewer.downloading' : 'imageViewer.download')"
            :aria-busy="downloading || undefined"
            :aria-disabled="downloading ? 'true' : undefined"
            @click="downloadActiveImage"
          >
            <UIcon :name="downloading ? 'i-lucide-loader-circle' : 'i-lucide-download'" :class="{ 'motion-safe:animate-spin': downloading }" aria-hidden="true" />
          </button>
          <template v-if="canManipulateImage">
            <button
              type="button"
              data-testid="image-lightbox-zoom-out"
              class="image-lightbox__control"
              :aria-label="t('imageViewer.zoomOut')"
              :title="t('imageViewer.zoomOut')"
              :disabled="!canZoomOut"
              @click="zoomBy(-ZOOM_STEP)"
            >
              <UIcon name="i-lucide-zoom-out" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid="image-lightbox-zoom-in"
              class="image-lightbox__control"
              :aria-label="t('imageViewer.zoomIn')"
              :title="t('imageViewer.zoomIn')"
              :disabled="!canZoomIn"
              @click="zoomBy(ZOOM_STEP)"
            >
              <UIcon name="i-lucide-zoom-in" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid="image-lightbox-zoom-reset"
              class="image-lightbox__control"
              :aria-label="t('imageViewer.resetZoom')"
              :title="t('imageViewer.resetZoom')"
              :disabled="!canResetZoom"
              @click="resetZoom"
            >
              <UIcon name="i-lucide-rotate-ccw" aria-hidden="true" />
            </button>
          </template>
          <button type="button" autofocus class="image-lightbox__control" :aria-label="t('gallery.detail.close')" :title="t('gallery.detail.close')" @click="emit('close')">
            <UIcon name="i-lucide-x" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>

    <template v-if="multiple">
      <button type="button" class="image-lightbox__control image-lightbox__step previous" :aria-label="t('gallery.detail.previous')" @click="select(-1)">
        <UIcon name="i-lucide-chevron-left" />
      </button>
      <button type="button" class="image-lightbox__control image-lightbox__step next" :aria-label="t('gallery.detail.next')" @click="select(1)">
        <UIcon name="i-lucide-chevron-right" />
      </button>
    </template>

    <div
      v-if="showPanControls"
      role="group"
      :aria-label="t('imageViewer.panControls')"
      data-testid="image-lightbox-pan-controls"
      class="image-lightbox__pan-controls"
    >
      <button
        type="button"
        data-testid="image-lightbox-pan-up"
        class="image-lightbox__control image-lightbox__pan-btn image-lightbox__pan-up"
        :aria-label="t('imageViewer.panUp')"
        :title="t('imageViewer.panUp')"
        @click="panBy(0, PAN_STEP)"
      >
        <UIcon name="i-lucide-arrow-up" aria-hidden="true" />
      </button>
      <button
        type="button"
        data-testid="image-lightbox-pan-left"
        class="image-lightbox__control image-lightbox__pan-btn image-lightbox__pan-left"
        :aria-label="t('imageViewer.panLeft')"
        :title="t('imageViewer.panLeft')"
        @click="panBy(PAN_STEP, 0)"
      >
        <UIcon name="i-lucide-arrow-left" aria-hidden="true" />
      </button>
      <button
        type="button"
        data-testid="image-lightbox-pan-down"
        class="image-lightbox__control image-lightbox__pan-btn image-lightbox__pan-down"
        :aria-label="t('imageViewer.panDown')"
        :title="t('imageViewer.panDown')"
        @click="panBy(0, -PAN_STEP)"
      >
        <UIcon name="i-lucide-arrow-down" aria-hidden="true" />
      </button>
      <button
        type="button"
        data-testid="image-lightbox-pan-right"
        class="image-lightbox__control image-lightbox__pan-btn image-lightbox__pan-right"
        :aria-label="t('imageViewer.panRight')"
        :title="t('imageViewer.panRight')"
        @click="panBy(-PAN_STEP, 0)"
      >
        <UIcon name="i-lucide-arrow-right" aria-hidden="true" />
      </button>
    </div>

    <div v-if="multiple || active?.caption" class="image-lightbox__footer">
      <p v-if="active?.caption" class="image-lightbox__caption">
        {{ active.caption }}
      </p>
      <button
        v-if="multiple"
        type="button"
        data-testid="image-lightbox-toggle"
        class="image-lightbox__control image-lightbox__toggle"
        :class="{ 'is-open': showThumbnails }"
        :aria-label="t('imageViewer.choose')"
        :aria-expanded="showThumbnails"
        @click="showThumbnails = !showThumbnails"
      >
        <UIcon name="i-lucide-layout-grid" class="size-4 shrink-0" aria-hidden="true" />
        <span aria-live="polite" class="tabular-nums">{{ index + 1 }} / {{ images.length }}</span>
        <UIcon name="i-lucide-chevron-up" class="image-lightbox__chevron size-3.5 shrink-0" :class="{ 'is-open': showThumbnails }" aria-hidden="true" />
      </button>

      <Transition name="lightbox-dock">
        <div v-if="multiple && showThumbnails" data-testid="image-lightbox-dock" class="image-lightbox__dock">
          <div
            ref="strip"
            data-testid="image-lightbox-strip"
            class="image-lightbox__strip"
            :class="{ 'is-scrollable': stripOverflowing }"
            @scroll.passive="syncStripMetrics"
            @wheel="onStripWheel"
          >
            <span v-if="virtualWindow.leadingSpace > 0" class="image-lightbox__spacer" :style="{ flex: `0 0 ${virtualWindow.leadingSpace}px` }" aria-hidden="true" />
            <button
              v-for="item in virtualWindow.items"
              :key="item.entry.id"
              type="button"
              class="image-lightbox__thumb"
              :aria-pressed="index === item.index"
              :aria-label="t('gallery.detail.openImage', { number: item.index + 1 })"
              @click="emit('select', item.index)"
            >
              <img
                v-if="thumbnailUrl(item.entry, item.index)"
                :src="thumbnailUrl(item.entry, item.index)"
                alt=""
                loading="lazy"
                decoding="async"
                draggable="false"
                @load="rememberWarmUrl(item.entry.thumbnail || item.entry.src)"
              >
              <span v-else class="image-lightbox__thumb-placeholder ef-shimmer" aria-hidden="true" />
            </button>
            <span v-if="virtualWindow.trailingSpace > 0" class="image-lightbox__spacer" :style="{ flex: `0 0 ${virtualWindow.trailingSpace}px` }" aria-hidden="true" />
          </div>
        </div>
      </Transition>
    </div>
  </dialog>
</template>

<style scoped>
.image-lightbox {
  position: fixed;
  inset: 0;
  margin: 0;
  border: 0;
  padding: 0;
  width: 100%;
  height: 100dvh;
  max-width: none;
  max-height: none;
  overflow: hidden;
  overscroll-behavior: contain;
  background: transparent;
  color: white;
}
.image-lightbox::backdrop {
  background: rgb(8 9 13 / 80%);
  backdrop-filter: blur(8px);
}
.image-lightbox__stage {
  --bottom-space: max(3.5rem, env(safe-area-inset-bottom));
  --available-height: calc(100dvh - max(3.5rem, env(safe-area-inset-top)) - var(--bottom-space));
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  padding: max(3.5rem, env(safe-area-inset-top)) 1rem var(--bottom-space);
  overflow: hidden;
  touch-action: none;
  user-select: none;
  transition: padding-bottom 200ms cubic-bezier(0.2, 0, 0, 1);
}
.image-lightbox__stage.has-footer {
  --bottom-space: max(4.25rem, calc(env(safe-area-inset-bottom) + 3.5rem));
}
.image-lightbox__stage.has-footer.has-caption {
  --bottom-space: max(6.25rem, calc(env(safe-area-inset-bottom) + 5.5rem));
}
.image-lightbox__stage.has-filmstrip {
  --bottom-space: max(8.75rem, calc(env(safe-area-inset-bottom) + 8rem));
}
.image-lightbox__stage.has-filmstrip.has-caption {
  --bottom-space: max(11rem, calc(env(safe-area-inset-bottom) + 10.25rem));
}
.image-lightbox__picture { position: relative; max-width: 100%; max-height: 100%; }
.image-lightbox__picture.is-measured {
  width: min(100%, var(--preview-width), calc(var(--available-height) * var(--preview-ratio)));
}
.is-measured > .image-lightbox__image { width: 100%; }
.image-lightbox__image {
  display: block;
  width: auto;
  height: auto;
  max-width: 100%;
  max-height: var(--available-height);
  min-width: 0;
  min-height: 0;
  object-fit: contain;
  box-shadow: 0 0.75rem 2.5rem rgb(0 0 0 / 42%);
  cursor: zoom-in;
}
.is-zoomed .image-lightbox__image { cursor: grab; }
.is-zoomed .image-lightbox__image:active { cursor: grabbing; }

.image-lightbox__control {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.4375rem;
  min-width: 2.625rem;
  min-height: 2.625rem;
  border: 1px solid rgb(255 255 255 / 14%);
  border-radius: var(--md-sys-shape-full);
  background: rgb(22 23 29 / 74%);
  backdrop-filter: blur(16px) saturate(140%);
  box-shadow: 0 6px 20px rgb(0 0 0 / 28%);
  color: white;
  cursor: pointer;
  transition: background-color 160ms ease, border-color 160ms ease, transform 160ms ease;
}
.image-lightbox__control:hover:not(:disabled):not([aria-disabled="true"]) {
  background: rgb(44 46 56 / 88%);
  border-color: rgb(255 255 255 / 24%);
}
.image-lightbox__control:disabled,
.image-lightbox__control[aria-disabled="true"] {
  cursor: not-allowed;
  opacity: 0.48;
}
.image-lightbox__control[aria-busy="true"]:disabled,
.image-lightbox__control[aria-busy="true"][aria-disabled="true"] {
  cursor: wait;
  opacity: 0.72;
}
.image-lightbox__control:focus-visible,
.image-lightbox__thumb:focus-visible {
  outline: 2px solid white;
  outline-offset: 2px;
}

.image-lightbox__tools {
  position: fixed;
  top: max(0.75rem, env(safe-area-inset-top));
  right: max(0.75rem, env(safe-area-inset-right));
  display: flex;
  gap: 0.5rem;
}
.image-lightbox__tools.is-attached { position: absolute; inset: auto 0 calc(100% + 0.5rem) auto; }
.image-lightbox__step { position: absolute; top: 50%; transform: translateY(-50%); }
.previous { left: max(0.75rem, env(safe-area-inset-left)); }
.next { right: max(0.75rem, env(safe-area-inset-right)); }

.image-lightbox__pan-controls {
  position: fixed;
  right: max(0.75rem, env(safe-area-inset-right));
  bottom: max(0.75rem, env(safe-area-inset-bottom));
  z-index: 2;
  display: grid;
  grid-template-columns: repeat(3, auto);
  grid-template-rows: repeat(2, auto);
  gap: 0.375rem;
}
.image-lightbox__pan-up {
  grid-column: 2;
  grid-row: 1;
}
.image-lightbox__pan-left {
  grid-column: 1;
  grid-row: 2;
}
.image-lightbox__pan-down {
  grid-column: 2;
  grid-row: 2;
}
.image-lightbox__pan-right {
  grid-column: 3;
  grid-row: 2;
}

.image-lightbox__footer {
  position: absolute;
  inset: auto 0 max(0.75rem, env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  padding: 0 1rem;
  pointer-events: none;
}
.image-lightbox__footer > * { pointer-events: auto; }

.image-lightbox__caption {
  max-width: min(86vw, 38rem);
  overflow: hidden;
  border-radius: var(--md-sys-shape-full);
  background: rgb(14 15 20 / 62%);
  backdrop-filter: blur(12px);
  padding: 0.25rem 0.875rem;
  font-size: 0.8125rem;
  line-height: 1.25rem;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: rgb(255 255 255 / 92%);
}

.image-lightbox__toggle {
  min-height: 2.25rem;
  padding-inline: 0.875rem;
  font-size: 0.8125rem;
  font-weight: 600;
}
.image-lightbox__toggle.is-open {
  background: rgb(52 55 68 / 88%);
  border-color: rgb(255 255 255 / 28%);
}
.image-lightbox__chevron {
  opacity: 0.8;
  transition: transform 200ms cubic-bezier(0.2, 0, 0, 1);
}
.image-lightbox__chevron.is-open {
  transform: rotate(180deg);
}

.image-lightbox__dock {
  width: fit-content;
  max-width: min(calc(100vw - 1.5rem), 42rem);
  border: 1px solid rgb(255 255 255 / 14%);
  border-radius: 1.25rem;
  background: rgb(18 19 25 / 78%);
  backdrop-filter: blur(20px) saturate(150%);
  box-shadow: 0 12px 36px rgb(0 0 0 / 42%);
  padding: 0.25rem;
}
.image-lightbox__strip {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  max-width: 100%;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scrollbar-width: none;
  padding: 0.25rem;
}
.image-lightbox__strip.is-scrollable {
  mask-image: linear-gradient(to right, transparent, #000 0.75rem, #000 calc(100% - 0.75rem), transparent);
}
.image-lightbox__strip::-webkit-scrollbar { display: none; }
.image-lightbox__spacer { display: block; height: 1px; pointer-events: none; }

.image-lightbox__thumb {
  position: relative;
  flex: 0 0 3.25rem;
  width: 3.25rem;
  height: 3.25rem;
  padding: 0;
  border: 0;
  border-radius: 0.75rem;
  overflow: hidden;
  background: rgb(255 255 255 / 8%);
  opacity: 0.54;
  cursor: pointer;
  transition: opacity 160ms ease, transform 180ms cubic-bezier(0.2, 0, 0, 1), box-shadow 180ms ease;
}
.image-lightbox__thumb:hover {
  opacity: 0.88;
}
.image-lightbox__thumb[aria-pressed="true"] {
  opacity: 1;
  transform: scale(1.03);
  box-shadow: 0 0 0 2px rgb(255 255 255 / 96%), 0 4px 12px rgb(0 0 0 / 40%);
}
.image-lightbox__thumb img,
.image-lightbox__thumb-placeholder {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.lightbox-dock-enter-active,
.lightbox-dock-leave-active {
  transition: opacity 180ms cubic-bezier(0.2, 0, 0, 1), transform 180ms cubic-bezier(0.2, 0, 0, 1);
}
.lightbox-dock-enter-from,
.lightbox-dock-leave-to {
  opacity: 0;
  transform: translateY(0.5rem) scale(0.97);
}

@media (prefers-reduced-motion: reduce) {
  .image-lightbox__stage,
  .image-lightbox__control,
  .image-lightbox__chevron,
  .image-lightbox__thumb,
  .lightbox-dock-enter-active,
  .lightbox-dock-leave-active {
    transition: none;
  }
}
</style>
