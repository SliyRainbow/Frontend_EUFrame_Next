<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import UIcon from '../../UIcon.vue'

interface LightboxImage {
  id: string
  src: string
  alt: string
  thumbnail?: string
  caption?: string
}

const props = defineProps<{ images: LightboxImage[]; index: number; title: string }>()
const emit = defineEmits<{ close: []; select: [index: number] }>()
const { t } = useI18n()
const dialog = ref<HTMLDialogElement | null>(null)
const stage = ref<HTMLElement | null>(null)
const image = ref<HTMLImageElement | null>(null)
const active = computed(() => props.images[props.index])
const multiple = computed(() => props.images.length > 1)
const showThumbnails = ref(false)
const scale = ref(1)
const offset = ref({ x: 0, y: 0 })
const fingers = new Map<number, { x: number; y: number }>()
let opener: HTMLElement | null = null
let start = { x: 0, y: 0 }
let origin = { x: 0, y: 0 }
let pinchDistance = 0
let pinchScale = 1
let wasPinched = false
let suppressClick = false
const failed = ref(false)
const pixels = ref<{ width: number; height: number } | null>(null)
/** Small images can be inspected at up to 2× on opening. Larger images fit the available viewport. */
const pictureStyle = computed(() => {
  if (!pixels.value) return undefined
  const { width, height } = pixels.value
  const magnification = Math.max(1, Math.min(2, 420 / Math.max(width, height)))
  return { '--preview-width': width * magnification + 'px', '--preview-ratio': width / height }
})

function measureImage() {
  const img = image.value
  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    pixels.value = { width: img.naturalWidth, height: img.naturalHeight }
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

function zoom(value: number) {
  scale.value = Math.min(5, Math.max(1, value))
  pan(offset.value.x, offset.value.y)
}

function reset() {
  scale.value = 1
  offset.value = { x: 0, y: 0 }
  fingers.clear()
  wasPinched = false
  failed.value = false
  pixels.value = null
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
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault()
    select(event.key === 'ArrowLeft' ? -1 : 1)
  }
}

function imageFailed() {
  failed.value = true
}

watch(() => active.value?.id, reset)
onMounted(() => {
  opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
  dialog.value?.showModal()
  measureImage()
})
onBeforeUnmount(() => {
  dialog.value?.close()
  if (opener?.isConnected) opener.focus({ preventScroll: true })
})
</script>

<template>
  <dialog ref="dialog" class="image-lightbox" :aria-label="title" @cancel="onCancel" @keydown="keydown">
    <div
      ref="stage"
      class="image-lightbox__stage"
      :class="{ 'is-zoomed': scale > 1 }"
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
          draggable="false"
          :style="{ transform: 'translate(' + offset.x + 'px,' + offset.y + 'px) scale(' + scale + ')' }"
          @dblclick.stop="zoom(scale === 1 ? 2 : 1)" @load="measureImage" @error="imageFailed"
        >
        <span v-else role="status">{{ t('common.loadFailed') }}</span>
        <div class="image-lightbox__tools" :class="{ 'is-attached': !multiple && scale === 1 && !failed }">
          <button v-if="active?.src && !failed" type="button" :aria-label="t(scale === 1 ? 'imageViewer.zoomIn' : 'imageViewer.resetZoom')" @click="zoom(scale === 1 ? 2 : 1)">
            <UIcon :name="scale === 1 ? 'i-lucide-zoom-in' : 'i-lucide-zoom-out'" />
          </button>
          <button type="button" autofocus :aria-label="t('gallery.detail.close')" @click="emit('close')"><UIcon name="i-lucide-x" /></button>
        </div>
      </div>
    </div>

    <template v-if="multiple">
      <button type="button" class="image-lightbox__step previous" :aria-label="t('gallery.detail.previous')" @click="select(-1)"><UIcon name="i-lucide-chevron-left" /></button>
      <button type="button" class="image-lightbox__step next" :aria-label="t('gallery.detail.next')" @click="select(1)"><UIcon name="i-lucide-chevron-right" /></button>
    </template>

    <div v-if="multiple || active?.caption" class="image-lightbox__footer">
      <p v-if="active?.caption" class="image-lightbox__caption">{{ active.caption }}</p>
      <button v-if="multiple" type="button" :aria-label="t('imageViewer.choose')" :aria-expanded="showThumbnails" @click="showThumbnails = !showThumbnails">
        <UIcon name="i-lucide-layout-grid" /><span aria-live="polite">{{ index + 1 }} / {{ images.length }}</span>
      </button>
      <div v-if="multiple && showThumbnails" class="image-lightbox__strip">
        <button
          v-for="(entry, i) in images" :key="entry.id" type="button" :aria-pressed="index === i"
          :aria-label="t('gallery.detail.openImage', { number: i + 1 })" @click="emit('select', i)">
          <img v-if="entry.thumbnail || entry.src" :src="entry.thumbnail || entry.src" alt="" loading="lazy">
        </button>
      </div>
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
.image-lightbox::backdrop { background: rgb(9 10 14 / 72%); backdrop-filter: blur(3px); }
.image-lightbox__stage {
  --available-height: calc(100dvh - max(3.5rem, env(safe-area-inset-top)) - max(3.5rem, env(safe-area-inset-bottom)));
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  padding: max(3.5rem, env(safe-area-inset-top)) 1rem max(3.5rem, env(safe-area-inset-bottom));
  overflow: hidden;
  touch-action: none;
  user-select: none;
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
  box-shadow: 0 0.5rem 2rem rgb(0 0 0 / 35%);
  cursor: zoom-in;
}
.is-zoomed .image-lightbox__image { cursor: grab; }
.is-zoomed .image-lightbox__image:active { cursor: grabbing; }
.image-lightbox button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  min-width: 2.75rem;
  min-height: 2.75rem;
  border-radius: var(--md-sys-shape-full);
  background: rgb(32 33 38 / 82%);
  color: white;
}
.image-lightbox button:hover { background: rgb(65 66 72 / 94%); }
.image-lightbox button:focus-visible { outline: 2px solid white; outline-offset: 2px; }
.image-lightbox__tools { position: fixed; top: max(0.75rem, env(safe-area-inset-top)); right: max(0.75rem, env(safe-area-inset-right)); display: flex; gap: 0.5rem; }
.image-lightbox__tools.is-attached { position: absolute; inset: auto 0 calc(100% + 0.5rem) auto; }
.image-lightbox__step { position: absolute; top: 50%; transform: translateY(-50%); }
.previous { left: max(0.5rem, env(safe-area-inset-left)); }
.next { right: max(0.5rem, env(safe-area-inset-right)); }
.image-lightbox__footer { position: absolute; inset: auto 0 max(0.5rem, env(safe-area-inset-bottom)); display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0.5rem; padding: 0 1rem; pointer-events: none; }
.image-lightbox__footer > * { pointer-events: auto; }
.image-lightbox__footer > button, .image-lightbox__caption { padding-inline: 0.875rem; font-size: 0.875rem; }
.image-lightbox__caption { max-width: 80%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-shadow: 0 1px 4px black; }
.image-lightbox__strip { flex-basis: 100%; display: flex; justify-content: safe center; gap: 0.375rem; padding: 0.4rem; overflow-x: auto; background: rgb(9 10 14 / 75%); }
.image-lightbox__strip button { flex: 0 0 3rem; height: 3rem; overflow: hidden; border-radius: var(--md-sys-shape-medium); }
.image-lightbox__strip img { width: 100%; height: 100%; object-fit: cover; }
.image-lightbox__strip [aria-pressed="true"] { outline: 2px solid white; }
</style>
