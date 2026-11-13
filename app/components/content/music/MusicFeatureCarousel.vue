<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import type { MusicTrackData } from '../../../types/music'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'

type CoverPosition = 'active' | 'previous' | 'next' | 'previous-outer' | 'next-outer' | 'hidden'

const props = withDefaults(defineProps<{ items: MusicTrackData[]; loading?: boolean }>(), { loading: false })
const { t } = useI18n()
const activeIndex = ref(0)
const hovered = ref(false)
const focused = ref(false)
const reducedMotion = ref(false)
const pageHidden = ref(false)
const stage = ref<HTMLElement | null>(null)
const failedCovers = ref(new Set<string>())
const repositioning = ref<Record<string, CoverPosition>>({})
const wrapGeneration = ref<Record<string, number>>({})
const items = computed(() => props.items.slice(0, 5))
const active = computed(() => items.value[activeIndex.value] ?? null)
let timer: ReturnType<typeof setInterval> | undefined
let motionQuery: MediaQueryList | undefined
let touch: { id: number; x: number; y: number } | undefined
let suppressClickUntil = 0
let mounted = false

function position(index: number): CoverPosition {
  const distance = (index - activeIndex.value + items.value.length) % items.value.length
  if (distance === 0) return 'active'
  if (distance === 1) return 'next'
  if (distance === items.value.length - 1) return 'previous'
  if (distance === 2) return 'next-outer'
  if (distance === items.value.length - 2) return 'previous-outer'
  return 'hidden'
}

function stopRotation() {
  if (timer) clearInterval(timer)
  timer = undefined
}

function startRotation() {
  stopRotation()
  if (!mounted || props.loading || items.value.length < 2 || hovered.value || focused.value || reducedMotion.value || pageHidden.value) return
  timer = setInterval(() => move(1), 8000)
}

function select(index: number) {
  if (index < 0 || index >= items.value.length) return
  const offsets = { active: 0, previous: -1, next: 1, 'previous-outer': -2, 'next-outer': 2, hidden: 0 }
  const focusedCover = stage.value?.querySelector<HTMLElement>('[data-testid="music-carousel-slide"]:focus-within')
  const previous = items.value.map((_, itemIndex) => position(itemIndex))
  activeIndex.value = index
  // 换位前保留原位置：先在原侧淡出，再在另一侧展开，反向切换也一样。
  repositioning.value = Object.fromEntries(items.value.flatMap((item, itemIndex) => (
    Math.abs(offsets[position(itemIndex)] - offsets[previous[itemIndex]!]) > items.value.length / 2
      ? [[item.id, previous[itemIndex]!]] : []
  )))
  for (const id of Object.keys(repositioning.value)) wrapGeneration.value[id] = (wrapGeneration.value[id] ?? 0) + 1
  if (focusedCover?.dataset.coverId && repositioning.value[focusedCover.dataset.coverId]) {
    void nextTick(() => stage.value?.querySelector<HTMLAnchorElement>('[data-testid="music-carousel-cover-link"]')?.focus({ preventScroll: true }))
  }
  startRotation()
}

function move(direction: -1 | 1) {
  if (items.value.length > 1) select((activeIndex.value + direction + items.value.length) % items.value.length)
}

async function selectPreview(index: number) {
  select(index)
  await nextTick()
  stage.value?.querySelector<HTMLAnchorElement>('a')?.focus({ preventScroll: true })
}

function onFocusOut(event: FocusEvent) {
  if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) focused.value = false
}

function onPointerDown(event: PointerEvent) {
  if (event.pointerType === 'mouse' || (event.target as Element).closest('button')) return
  touch = { id: event.pointerId, x: event.clientX, y: event.clientY }
  stopRotation()
}

function onPointerMove(event: PointerEvent) {
  if (!touch || touch.id !== event.pointerId) return
  const dx = Math.abs(event.clientX - touch.x)
  const dy = Math.abs(event.clientY - touch.y)
  if (dx > 40 && dx > dy) (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId)
}

function cancelTouch() {
  touch = undefined
  startRotation()
}

function onPointerUp(event: PointerEvent) {
  if (!touch || touch.id !== event.pointerId) return
  const dx = event.clientX - touch.x
  const dy = event.clientY - touch.y
  touch = undefined
  if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
    suppressClickUntil = Date.now() + 500
    move(dx < 0 ? 1 : -1)
  }
  startRotation()
}

function onClick(event: MouseEvent) {
  if (Date.now() < suppressClickUntil && !(event.target as Element).closest('button')) {
    event.preventDefault()
    event.stopPropagation()
  }
}

function syncEnvironment() {
  reducedMotion.value = Boolean(motionQuery?.matches)
  pageHidden.value = document.hidden
  startRotation()
}

watch([hovered, focused, () => props.loading], startRotation)
watch(() => items.value.map(item => item.id), (ids, previous) => {
  const id = previous?.[activeIndex.value]
  activeIndex.value = Math.max(0, ids.indexOf(id ?? ''))
  repositioning.value = {}
  wrapGeneration.value = Object.fromEntries(ids.map(id => [id, wrapGeneration.value[id] ?? 0]))
  startRotation()
})

onMounted(() => {
  mounted = true
  motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  motionQuery.addEventListener('change', syncEnvironment)
  document.addEventListener('visibilitychange', syncEnvironment)
  syncEnvironment()
})
onBeforeUnmount(() => {
  mounted = false
  stopRotation()
  motionQuery?.removeEventListener('change', syncEnvironment)
  document.removeEventListener('visibilitychange', syncEnvironment)
})
</script>

<template>
  <section
    v-if="loading || active"
    class="carousel-hover-region music-feature-carousel"
    :data-testid="loading ? 'music-feature-carousel-skeleton' : 'music-feature-carousel'"
    :aria-label="t('musicCarousel.label')"
    :aria-roledescription="t('musicCarousel.carousel')"
    :aria-busy="loading"
    @mouseenter="hovered = true"
    @mouseleave="hovered = false"
    @focusin="focused = true"
    @focusout="onFocusOut"
    @keydown.left.prevent="move(-1)"
    @keydown.right.prevent="move(1)"
  >
    <div ref="stage" data-testid="music-carousel-stage" class="music-feature-carousel__stage" @pointerdown="onPointerDown" @pointermove="onPointerMove" @pointerup="onPointerUp" @pointercancel="cancelTouch" @click.capture="onClick">
      <template v-if="loading">
        <div v-for="state in ['previous-outer', 'previous', 'next', 'next-outer', 'active']" :key="state" class="music-feature-carousel__slide" :class="`is-${state}`" aria-hidden="true">
          <span class="music-feature-carousel__jacket ef-shimmer" />
        </div>
      </template>
      <template v-else>
        <div v-for="(item, index) in items" :key="`${item.id}:${wrapGeneration[item.id] ?? 0}`" class="music-feature-carousel__slide" :class="[`is-${position(index)}`, { 'is-repositioning': Boolean(repositioning[item.id]) }]" :data-cover-id="item.id" :data-wrap-from="repositioning[item.id]" :aria-hidden="position(index) === 'hidden'" :inert="position(index) === 'hidden'" data-testid="music-carousel-slide" :data-position="position(index)">
          <div class="music-feature-carousel__jacket">
            <img v-if="safeImageUrl(item.coverUrl) && !failedCovers.has(item.id)" :src="safeImageUrl(item.coverUrl)" alt="" draggable="false" class="music-feature-carousel__image pointer-events-none h-full w-full object-cover" :loading="index === 0 ? 'eager' : 'lazy'" @error="failedCovers.add(item.id)">
            <ContentCoverPlaceholder v-else kind="music" :title="item.title" class="pointer-events-none" />
            <NuxtLink v-if="index === activeIndex" :to="`/music/${encodeURIComponent(item.id)}`" :aria-label="item.title" data-testid="music-carousel-cover-link" class="music-feature-carousel__hit">
              <md-ripple />
            </NuxtLink>
            <button v-else type="button" class="music-feature-carousel__hit" :aria-label="t('musicCarousel.select', { title: item.title })" @click="selectPreview(index)">
              <md-ripple />
            </button>
          </div>
        </div>
        <button v-if="items.length > 1" type="button" data-testid="music-carousel-previous" class="carousel-hover-control music-feature-carousel__arrow is-previous" :aria-label="t('musicCarousel.previous')" @click="move(-1)">
          <UIcon name="i-lucide-chevron-left" class="size-5" />
          <md-ripple />
        </button>
        <button v-if="items.length > 1" type="button" data-testid="music-carousel-next" class="carousel-hover-control music-feature-carousel__arrow is-next" :aria-label="t('musicCarousel.next')" @click="move(1)">
          <UIcon name="i-lucide-chevron-right" class="size-5" />
          <md-ripple />
        </button>
      </template>
    </div>

    <div class="music-feature-carousel__caption" aria-live="polite" aria-atomic="true">
      <template v-if="loading">
        <div class="ef-shimmer mx-auto h-5 w-3/4 rounded" />
        <div class="ef-shimmer mx-auto mt-2 h-4 w-1/3 rounded" />
      </template>
      <div v-else-if="active" :key="active.id" class="music-feature-carousel__caption-content">
        <NuxtLink :to="`/music/${encodeURIComponent(active.id)}`" data-testid="music-carousel-title-link" class="hover:text-[var(--md-sys-color-primary)] focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)]">
          <h2 data-testid="music-carousel-title" class="line-clamp-2 break-words text-base font-semibold leading-6">{{ active.title }}</h2>
        </NuxtLink>
        <p class="mt-1 truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ active.author }}</p>
      </div>
    </div>

    <div v-if="loading || items.length > 1" class="music-feature-carousel__controls">
      <span v-if="loading" class="ef-shimmer h-2 w-24 rounded-full" aria-hidden="true" />
      <template v-else>
        <button v-for="(item, index) in items" :key="item.id" type="button" data-testid="music-carousel-dot" class="music-feature-carousel__dot" :aria-label="t('musicCarousel.select', { title: item.title })" :aria-pressed="index === activeIndex" @click="select(index)">
          <span class="music-feature-carousel__indicator" />
          <md-ripple />
        </button>
      </template>
    </div>
  </section>
</template>

<style scoped>
.music-feature-carousel {
  container: music-feature / inline-size;
  color: var(--md-sys-color-on-surface);
}

.music-feature-carousel__stage {
  --cover-size: min(56cqw, 14.5rem);
  --cover-gap: 0.75rem;
  position: relative;
  max-width: 100rem;
  height: calc(var(--cover-size) + 1.5rem);
  margin-inline: auto;
  overflow: hidden;
  border-radius: var(--md-sys-shape-extra-large);
  background: var(--md-sys-color-surface-container-low);
  touch-action: pan-y pinch-zoom;
}

.music-feature-carousel__slide {
  --cover-tone: 0;
  --slide-x: -50%;
  --slide-width: var(--cover-size);
  --slide-height: var(--cover-size);
  position: absolute;
  top: 50%;
  left: 50%;
  width: var(--slide-width);
  height: var(--slide-height);
  transform: translate(var(--slide-x), -50%);
  border-radius: var(--md-sys-shape-extra-large);
  transition:
    transform 500ms var(--md-motion-emphasized),
    width 500ms var(--md-motion-emphasized),
    height 500ms var(--md-motion-emphasized),
    opacity 300ms var(--md-motion-emphasized);
}

.music-feature-carousel__jacket {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  overflow: hidden;
  border-radius: inherit;
  background: var(--ef-content-card-media);
  box-shadow: 0 1px 3px color-mix(in srgb, var(--md-sys-color-shadow) 16%, transparent);
  transition: transform 300ms var(--md-motion-emphasized);
}

.music-feature-carousel__jacket::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  border-radius: inherit;
  background: var(--md-sys-color-surface);
  opacity: var(--cover-tone);
  transition: opacity 500ms var(--md-motion-emphasized);
}

.music-feature-carousel__image {
  transition: transform 500ms var(--md-motion-emphasized);
}

.music-feature-carousel__jacket:focus-within {
  transform: translateY(-0.25rem);
}

@media (hover: hover) and (pointer: fine) {
  .music-feature-carousel__jacket:hover { transform: translateY(-0.25rem); }
  .music-feature-carousel__jacket:hover .music-feature-carousel__image { transform: scale(1.03); }
}

.music-feature-carousel__hit {
  position: absolute;
  inset: 0;
  z-index: 2;
  border-radius: inherit;
  cursor: pointer;
}

.music-feature-carousel .music-feature-carousel__hit:focus-visible {
  outline: 3px solid var(--md-sys-color-primary);
  outline-offset: -3px;
}

/* 预览收窄而不叠压封面，切换时沿同一轴展开为方形主图。 */
.music-feature-carousel__slide.is-active { z-index: 3; }
.music-feature-carousel__slide.is-previous,
.music-feature-carousel__slide.is-next {
  --cover-tone: 0.12;
  z-index: 2;
  --slide-width: calc(var(--cover-size) * 0.66);
  --slide-height: calc(var(--cover-size) * 0.88);
}
.music-feature-carousel__slide.is-previous { --slide-x: calc(-50% - var(--cover-size) * 0.83 - var(--cover-gap)); }
.music-feature-carousel__slide.is-next { --slide-x: calc(-50% + var(--cover-size) * 0.83 + var(--cover-gap)); }
.music-feature-carousel__slide.is-previous-outer,
.music-feature-carousel__slide.is-next-outer {
  --cover-tone: 0.24;
  z-index: 1;
  visibility: hidden;
  --slide-width: calc(var(--cover-size) * 0.44);
  --slide-height: calc(var(--cover-size) * 0.76);
}
.music-feature-carousel__slide.is-previous-outer { --slide-x: calc(-50% - var(--cover-size) * 1.38 - var(--cover-gap) * 2); }
.music-feature-carousel__slide.is-next-outer { --slide-x: calc(-50% + var(--cover-size) * 1.38 + var(--cover-gap) * 2); }
.music-feature-carousel__slide.is-hidden { visibility: hidden; transform: translate(-50%, -50%) scale(0.7); opacity: 0; }
.music-feature-carousel__slide.is-repositioning {
  transition: none;
  animation: music-preview-wrap 500ms linear;
}

.music-feature-carousel__slide[data-wrap-from="previous"],
.music-feature-carousel__slide[data-wrap-from="next"] {
  --wrap-width: calc(var(--cover-size) * 0.66);
  --wrap-height: calc(var(--cover-size) * 0.88);
}
.music-feature-carousel__slide[data-wrap-from="previous-outer"],
.music-feature-carousel__slide[data-wrap-from="next-outer"] {
  --wrap-width: calc(var(--cover-size) * 0.44);
  --wrap-height: calc(var(--cover-size) * 0.76);
}
.music-feature-carousel__slide[data-wrap-from="previous"] { --wrap-x: calc(-50% - var(--cover-size) * 0.83 - var(--cover-gap)); }
.music-feature-carousel__slide[data-wrap-from="next"] { --wrap-x: calc(-50% + var(--cover-size) * 0.83 + var(--cover-gap)); }
.music-feature-carousel__slide[data-wrap-from="previous-outer"] { --wrap-x: calc(-50% - var(--cover-size) * 1.38 - var(--cover-gap) * 2); }
.music-feature-carousel__slide[data-wrap-from="next-outer"] { --wrap-x: calc(-50% + var(--cover-size) * 1.38 + var(--cover-gap) * 2); }

@keyframes music-preview-wrap {
  0% {
    width: var(--wrap-width);
    height: var(--wrap-height);
    transform: translate(var(--wrap-x), -50%);
    opacity: 1;
    animation-timing-function: var(--md-motion-emphasized-accelerate);
  }
  36% {
    width: var(--wrap-width);
    height: var(--wrap-height);
    transform: translate(var(--wrap-x), -50%) scale(0.96);
    opacity: 0;
  }
  36.01% {
    width: var(--slide-width);
    height: var(--slide-height);
    transform: translate(var(--slide-x), -50%) scale(0.96);
    opacity: 0;
    animation-timing-function: var(--md-motion-emphasized-decelerate);
  }
  100% {
    width: var(--slide-width);
    height: var(--slide-height);
    transform: translate(var(--slide-x), -50%);
    opacity: 1;
  }
}

.music-feature-carousel__caption {
  max-width: 36rem;
  min-height: 4.25rem;
  margin: 0.5rem auto 0;
  padding: 0 1rem;
  text-align: center;
}

.music-feature-carousel__controls {
  display: flex;
  height: 3rem;
  align-items: center;
  justify-content: center;
  margin-top: 0.5rem;
}

.music-feature-carousel__caption-content {
  animation: music-caption-enter 300ms var(--md-motion-emphasized-decelerate);
}

@keyframes music-caption-enter {
  from { opacity: 0; transform: translateY(0.375rem); }
  to { opacity: 1; transform: translateY(0); }
}

.music-feature-carousel__dot {
  position: relative;
  display: grid;
  width: 3rem;
  height: 3rem;
  place-items: center;
  border-radius: var(--md-sys-shape-full);
  color: var(--md-sys-color-primary);
  cursor: pointer;
}

.music-feature-carousel__indicator {
  width: 0.375rem;
  height: 0.375rem;
  border-radius: var(--md-sys-shape-full);
  background: var(--md-sys-color-outline);
  transition: width 300ms var(--md-motion-emphasized), background-color 200ms ease;
}

.music-feature-carousel__dot[aria-pressed="true"] .music-feature-carousel__indicator {
  width: 1.5rem;
  background: var(--md-sys-color-primary);
}

.music-feature-carousel__arrow {
  position: absolute;
  z-index: 4;
  top: 50%;
  display: grid;
  width: 2.5rem;
  height: 2.5rem;
  transform: translateY(-50%);
  place-items: center;
  border-radius: var(--md-sys-shape-full);
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
  transition: opacity 200ms ease, background-color 200ms ease;
  cursor: pointer;
}

.music-feature-carousel__arrow.is-previous { left: 0.5rem; }
.music-feature-carousel__arrow.is-next { right: 0.5rem; }
.music-feature-carousel__arrow:hover { background: var(--md-sys-color-primary-container); }
.music-feature-carousel button:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }

@container music-feature (min-width: 40rem) {
  .music-feature-carousel__stage {
    --cover-size: clamp(16rem, 29cqw, 26rem);
  }

  .music-feature-carousel__slide.is-previous-outer,
  .music-feature-carousel__slide.is-next-outer { visibility: visible; }
}

@media (prefers-reduced-motion: reduce) {
  .music-feature-carousel__slide,
  .music-feature-carousel__jacket,
  .music-feature-carousel__jacket::after,
  .music-feature-carousel__image,
  .music-feature-carousel__indicator,
  .music-feature-carousel__arrow { transition: none; }
  .music-feature-carousel__jacket:focus-within,
  .music-feature-carousel__jacket:hover,
  .music-feature-carousel__jacket:hover .music-feature-carousel__image { transform: none; }
  .music-feature-carousel__slide.is-repositioning,
  .music-feature-carousel__caption-content { animation: none; }
}
</style>
