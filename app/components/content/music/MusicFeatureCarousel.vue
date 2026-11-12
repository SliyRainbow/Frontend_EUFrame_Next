<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import type { MusicTrackData } from '../../../types/music'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'

const props = withDefaults(defineProps<{ items: MusicTrackData[]; loading?: boolean }>(), { loading: false })
const { t } = useI18n()
const activeIndex = ref(0)
const hovered = ref(false)
const focused = ref(false)
const reducedMotion = ref(false)
const pageHidden = ref(false)
const stage = ref<HTMLElement | null>(null)
const failedCovers = ref(new Set<string>())
const items = computed(() => props.items.slice(0, 5))
const active = computed(() => items.value[activeIndex.value] ?? null)
let timer: ReturnType<typeof setInterval> | undefined
let motionQuery: MediaQueryList | undefined
let touch: { id: number; x: number; y: number } | undefined
let suppressClickUntil = 0
let mounted = false

function position(index: number): 'active' | 'previous' | 'next' | 'previous-outer' | 'next-outer' | 'hidden' {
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
  activeIndex.value = index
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
          <span class="music-feature-carousel__pedestal" />
          <span class="music-feature-carousel__sleeve" />
          <span class="music-feature-carousel__vinyl" />
          <span class="music-feature-carousel__jacket ef-shimmer" />
        </div>
      </template>
      <template v-else>
        <div v-for="(item, index) in items" :key="item.id" class="music-feature-carousel__slide" :class="`is-${position(index)}`" :aria-hidden="position(index) === 'hidden'" :inert="position(index) === 'hidden'" data-testid="music-carousel-slide" :data-position="position(index)">
          <span class="music-feature-carousel__pedestal" aria-hidden="true" />
          <span class="music-feature-carousel__sleeve" aria-hidden="true" />
          <span class="music-feature-carousel__vinyl" data-testid="music-carousel-vinyl" aria-hidden="true" />
          <div class="music-feature-carousel__jacket">
            <img v-if="safeImageUrl(item.coverUrl) && !failedCovers.has(item.id)" :src="safeImageUrl(item.coverUrl)" alt="" draggable="false" class="pointer-events-none h-full w-full object-cover" :loading="index === 0 ? 'eager' : 'lazy'" @error="failedCovers.add(item.id)">
            <ContentCoverPlaceholder v-else kind="music" :title="item.title" class="pointer-events-none" />
            <span class="music-feature-carousel__sheen" aria-hidden="true" />
          </div>
          <NuxtLink v-if="index === activeIndex" :to="`/music/${encodeURIComponent(item.id)}`" :aria-label="item.title" data-testid="music-carousel-cover-link" class="music-feature-carousel__hit" />
          <button v-else type="button" class="music-feature-carousel__hit" :aria-label="t('musicCarousel.select', { title: item.title })" @click="selectPreview(index)" />
        </div>
        <button v-if="items.length > 1" type="button" data-testid="music-carousel-previous" class="carousel-hover-control music-feature-carousel__arrow is-previous" :aria-label="t('musicCarousel.previous')" @click="move(-1)">
          <UIcon name="i-lucide-chevron-left" class="size-5" />
        </button>
        <button v-if="items.length > 1" type="button" data-testid="music-carousel-next" class="carousel-hover-control music-feature-carousel__arrow is-next" :aria-label="t('musicCarousel.next')" @click="move(1)">
          <UIcon name="i-lucide-chevron-right" class="size-5" />
        </button>
      </template>
    </div>

    <div class="music-feature-carousel__caption">
      <template v-if="loading">
        <div class="ef-shimmer mx-auto h-5 w-3/4 rounded" />
        <div class="ef-shimmer mx-auto mt-2 h-4 w-1/3 rounded" />
      </template>
      <template v-else-if="active">
        <NuxtLink :to="`/music/${encodeURIComponent(active.id)}`" data-testid="music-carousel-title-link" class="hover:text-[var(--md-sys-color-primary)] focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)]">
          <h2 data-testid="music-carousel-title" class="line-clamp-2 break-words text-base font-semibold leading-6" aria-live="polite">{{ active.title }}</h2>
        </NuxtLink>
        <p class="mt-1 truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ active.author }}</p>
      </template>
    </div>

    <div v-if="loading || items.length > 1" class="music-feature-carousel__controls">
      <span v-if="loading" class="ef-shimmer h-2 w-24 rounded-full" aria-hidden="true" />
      <template v-else>
        <button v-for="(item, index) in items" :key="item.id" type="button" data-testid="music-carousel-dot" class="grid size-6 place-items-center rounded-full" :aria-label="t('musicCarousel.select', { title: item.title })" :aria-pressed="index === activeIndex" @click="select(index)">
          <span class="h-1.5 rounded-full" :class="index === activeIndex ? 'w-5 bg-[var(--md-sys-color-primary)]' : 'w-1.5 bg-[var(--md-sys-color-outline)]'" />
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
  position: relative;
  max-width: 100rem;
  height: calc(var(--cover-size) + 1.5rem);
  margin-inline: auto;
  overflow: hidden;
  touch-action: pan-y pinch-zoom;
}

.music-feature-carousel__slide {
  position: absolute;
  top: 0.375rem;
  left: 50%;
  width: var(--cover-size);
  height: var(--cover-size);
  filter: brightness(1);
  transition: transform 320ms ease, opacity 320ms ease, filter 320ms ease;
}

.music-feature-carousel__jacket {
  position: relative;
  z-index: 3;
  width: 100%;
  height: 100%;
  overflow: hidden;
  border-radius: 0.2rem;
  background: var(--md-sys-color-surface-container);
  box-shadow:
    inset 0 0 0 1px rgba(255, 255, 255, 0.16),
    inset 3px 0 4px rgba(255, 255, 255, 0.1),
    3px 0 10px rgba(0, 0, 0, 0.32),
    0 6px 14px -4px rgba(0, 0, 0, 0.38);
}

.music-feature-carousel__sheen {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  background:
    linear-gradient(
      135deg,
      rgba(255, 255, 255, 0.26) 0%,
      rgba(255, 255, 255, 0.1) 28%,
      rgba(255, 255, 255, 0.05) 49.6%,
      transparent 50.2%
    );
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.28);
}

.music-feature-carousel__sleeve {
  position: absolute;
  top: 2.5%;
  bottom: 2.5%;
  right: -4.2%;
  z-index: 1;
  width: 8%;
  pointer-events: none;
  border: 1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 30%, transparent);
  background: color-mix(in srgb, var(--md-sys-color-surface) 24%, transparent);
}

.music-feature-carousel__vinyl {
  position: absolute;
  top: 6%;
  right: -15.5%;
  z-index: 2;
  width: 88%;
  height: 88%;
  pointer-events: none;
  border-radius: 50%;
  background:
    radial-gradient(
      circle closest-side at 50% 50%,
      transparent 0 70%,
      rgba(0, 0, 0, 0.78) 70.5% 73.5%,
      rgba(255, 255, 255, 0.16) 73.8% 74.5%,
      transparent 75% 82.5%,
      rgba(255, 255, 255, 0.1) 83% 83.7%,
      transparent 84.3% 91.8%,
      rgba(255, 255, 255, 0.14) 92.2% 93%,
      transparent 93.6% 98%,
      rgba(255, 255, 255, 0.18) 98.5% 100%
    ),
    repeating-radial-gradient(
      circle closest-side at 50% 50%,
      rgba(255, 255, 255, 0.035) 0 1px,
      rgba(0, 0, 0, 0.24) 1px 2.4px,
      transparent 2.4px 3.8px
    ),
    conic-gradient(
      from 22deg at 50% 50%,
      #101013 0deg,
      #2a2a32 42deg,
      #101014 86deg,
      #1e1e24 142deg,
      #0e0e11 202deg,
      #2b2b33 252deg,
      #111115 314deg,
      #1e1e25 360deg
    );
  box-shadow:
    inset 0 0 0 2px rgba(0, 0, 0, 0.78),
    3px 4px 10px rgba(0, 0, 0, 0.42);
}

.music-feature-carousel__pedestal {
  position: absolute;
  top: 100%;
  left: 1.5%;
  right: 1.5%;
  z-index: 1;
  height: 9%;
  pointer-events: none;
  background: linear-gradient(180deg, rgba(0, 0, 0, 0.3) 0%, rgba(0, 0, 0, 0.09) 58%, transparent 100%);
  filter: blur(2px);
}

.music-feature-carousel__hit {
  position: absolute;
  inset: 0;
  z-index: 4;
  border-radius: 0.2rem;
}

.music-feature-carousel__hit:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: -2px;
}

.music-feature-carousel__slide.is-active { z-index: 3; transform: translateX(-50%); }
.music-feature-carousel__slide.is-previous { z-index: 2; transform: translateX(-138%) scale(0.84); filter: brightness(0.9); }
.music-feature-carousel__slide.is-next { z-index: 2; transform: translateX(38%) scale(0.84); filter: brightness(0.9); }
.music-feature-carousel__slide.is-previous-outer { z-index: 1; visibility: hidden; transform: translateX(-176%) scale(0.68); filter: brightness(0.78); }
.music-feature-carousel__slide.is-next-outer { z-index: 1; visibility: hidden; transform: translateX(76%) scale(0.68); filter: brightness(0.78); }
.music-feature-carousel__slide.is-hidden { visibility: hidden; transform: translateX(-50%) scale(0.7); opacity: 0; }

.music-feature-carousel__caption {
  max-width: 36rem;
  min-height: 4.25rem;
  margin: 0.5rem auto 0;
  padding: 0 1rem;
  text-align: center;
}

.music-feature-carousel__controls {
  display: flex;
  height: 2rem;
  align-items: center;
  justify-content: center;
  gap: 0.25rem;
  margin-top: 0.5rem;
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
  background: var(--md-sys-color-surface-container-high);
  color: var(--md-sys-color-on-surface);
}

.music-feature-carousel__arrow.is-previous { left: 0.5rem; }
.music-feature-carousel__arrow.is-next { right: 0.5rem; }
.music-feature-carousel__arrow:hover { background: var(--md-sys-color-secondary-container); }
.music-feature-carousel button:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }

@container music-feature (min-width: 40rem) {
  .music-feature-carousel__stage {
    --cover-size: clamp(16rem, 29cqw, 26rem);
  }

  .music-feature-carousel__slide.is-previous { transform: translateX(-120%) scale(0.84); }
  .music-feature-carousel__slide.is-next { transform: translateX(20%) scale(0.84); }
  .music-feature-carousel__slide.is-previous-outer,
  .music-feature-carousel__slide.is-next-outer { visibility: visible; }
}

@media (prefers-reduced-motion: reduce) {
  .music-feature-carousel__slide { transition: none; }
}
</style>
