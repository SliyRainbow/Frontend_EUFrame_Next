<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from '#imports'
import IconButton from '../../ui/IconButton.vue'
import { useReducedMotion } from '../../../composables/ui/useReducedMotion'
import CarouselPagination from '../common/CarouselPagination.vue'
import type { VideoCardData } from '../../../types/content'
import { safeImageUrl } from '../../../utils/safeUrl'
import { vImageFailure } from '../../../utils/imageFailure'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'
import ContentPublisherAvatar from '../common/ContentPublisherAvatar.vue'
import ContentCardTags from '../common/ContentCardTags.vue'
import { useCarouselSwipe } from '../../../composables/ui/useCarouselSwipe'
import { useCarouselAutoplay } from '../../../composables/ui/useCarouselAutoplay'
import CarouselProgress from '../common/CarouselProgress.vue'

const props = withDefaults(defineProps<{ items: VideoCardData[], loading?: boolean }>(), { loading: false })
const activeIndex = defineModel<number>('activeIndex', { default: 0 })
const { t } = useI18n()
const slides = computed(() => props.items.slice(0, 5))
const active = computed(() => slides.value[activeIndex.value])
const { interacting, handlers: swipeHandlers } = useCarouselSwipe({ enabled: () => !props.loading && slides.value.length > 1, onSwipe: move })
const detailHref = computed(() => `/video/${encodeURIComponent(active.value?.id ?? '')}`)
const hovered = ref(false)
const focused = ref(false)
const tagsOpen = ref(false)
const thumbnails = ref<HTMLElement | null>(null)
const reducedMotion = useReducedMotion()
const direction = ref(1)
const failedCovers = ref(new Set<string>())
const { progress: autoplayProgress, reset: resetAutoplay, userPaused: autoplayPaused, togglePause: toggleAutoplayPause } = useCarouselAutoplay({
  intervalMs: 5000,
  enabled: () => !props.loading && slides.value.length > 1 && !reducedMotion.value,
  paused: () => interacting.value || hovered.value || focused.value || tagsOpen.value,
  onAdvance: () => move(1)
})

function select(index: number, travel?: -1 | 1) {
  if (props.loading || index < 0 || index >= slides.value.length) return
  const distance = (index - activeIndex.value + slides.value.length) % slides.value.length
  if (distance) direction.value = travel ?? (distance <= slides.value.length / 2 ? 1 : -1)
  activeIndex.value = index
  resetAutoplay()
}

function move(travel: -1 | 1) {
  if (slides.value.length > 1) select((activeIndex.value + travel + slides.value.length) % slides.value.length, travel)
}

async function onThumbnailKey(event: KeyboardEvent, index: number) {
  const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End']
  if (!keys.includes(event.key)) return
  event.preventDefault()
  event.stopPropagation()
  const next = event.key === 'Home'
    ? 0
    : event.key === 'End'
      ? slides.value.length - 1
      : (index + (event.key === 'ArrowRight' ? 1 : -1) + slides.value.length) % slides.value.length
  select(next)
  await nextTick()
  thumbnails.value?.querySelectorAll<HTMLButtonElement>('button')[next]?.focus({ preventScroll: true })
}

function onFocusOut(event: FocusEvent) {
  if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) focused.value = false
}

function hasCover(item: VideoCardData) {
  const url = safeImageUrl(item.coverUrl)
  return Boolean(url && !failedCovers.value.has(url))
}

function onCoverError(source: string) {
  failedCovers.value.add(source)
}

watch(() => active.value?.id, () => { tagsOpen.value = false; resetAutoplay() })
watch(() => slides.value.map(item => item.id), (ids, previous) => {
  const id = previous?.[activeIndex.value]
  activeIndex.value = Math.max(0, ids.indexOf(id ?? ''))
  resetAutoplay()
})
</script>

<template>
  <section
    v-if="loading || active"
    :data-testid="loading ? 'video-hero-skeleton-carousel' : 'video-hero-carousel'"
    class="video-feature-carousel"
    :style="{ '--video-hero-direction': direction }"
    :aria-label="t('videoCarousel.label')" :aria-roledescription="t('videoCarousel.carousel')" :aria-busy="loading"
    @pointerenter="hovered = $event.pointerType === 'mouse'" @pointerleave="hovered = false"
    @pointerdown.capture="focused = false; hovered = $event.pointerType === 'mouse' && hovered"
    @focusin="focused = ($event.target as HTMLElement).matches(':focus-visible')" @focusout="onFocusOut" @keydown.capture="focused = true"
    @keydown.left.prevent="move(-1)" @keydown.right.prevent="move(1)"
  >
    <div class="video-feature-carousel__layout">
      <div v-bind="swipeHandlers" :data-testid="loading ? 'video-hero-skeleton-frame' : 'video-hero-frame'" class="video-feature-carousel__viewport ui-carousel-swipe">
        <div v-if="loading" class="video-feature-carousel__artwork ef-shimmer" aria-hidden="true" />
        <template v-else-if="active">
          <Transition v-for="(item, index) in slides" :key="item.id" name="video-cover" :css="!reducedMotion">
            <div v-show="index === activeIndex" class="video-feature-carousel__artwork" aria-hidden="true">
              <img
                v-if="hasCover(item)" v-image-failure="onCoverError" :data-testid="index === activeIndex ? 'video-hero-cover' : undefined"
                class="video-feature-carousel__image" :src="safeImageUrl(item.coverUrl)" alt="" draggable="false"
                decoding="async"
              >
              <div v-else :data-testid="index === activeIndex ? 'video-hero-empty-cover' : undefined">
                <ContentCoverPlaceholder kind="video" :title="item.title" />
              </div>
            </div>
          </Transition>
          <NuxtLink :to="detailHref" :aria-label="active.title" data-testid="video-hero-cover-link" class="video-feature-carousel__cover-link" />
        </template>
        <div class="video-feature-carousel__scrim" aria-hidden="true" />

        <div class="video-feature-carousel__story" :aria-live="hovered || focused || reducedMotion || autoplayPaused ? 'polite' : 'off'" aria-atomic="true">
          <template v-if="loading">
            <div class="video-feature-carousel__title-skeleton ef-shimmer rounded" aria-hidden="true" />
            <div class="video-feature-carousel__tags" aria-hidden="true">
              <div class="flex gap-1.5">
                <span v-for="index in 3" :key="index" class="ef-shimmer h-6 w-16 shrink-0 rounded-full" />
              </div>
            </div>
            <div class="ef-shimmer h-6 w-2/3 rounded" aria-hidden="true" />
            <div class="video-feature-carousel__summary ef-shimmer rounded" aria-hidden="true" />
            <span class="video-feature-carousel__watch ui-carousel-action ef-shimmer w-32" aria-hidden="true" />
          </template>
          <template v-else-if="active">
            <NuxtLink :to="detailHref" class="video-feature-carousel__title-link">
              <h2 data-testid="video-hero-title" class="video-feature-carousel__title break-words text-xl font-bold leading-6 sm:text-2xl sm:leading-8 xl:text-3xl xl:leading-9"><span :key="active.id" class="video-feature-carousel__text">{{ active.title }}</span></h2>
            </NuxtLink>
            <div v-if="active.tags.length" data-carousel-swipe-ignore class="video-feature-carousel__tags" @keydown.stop>
              <ContentCardTags :key="active.id" :tags="active.tags" @open-change="tagsOpen = $event" />
            </div>
            <div class="video-feature-carousel__meta text-xs">
              <span class="inline-flex min-w-0 items-center gap-1.5"><ContentPublisherAvatar :src="active.avatarUrl" loading="eager" /><span class="truncate">{{ active.uploader }}</span></span>
              <span v-if="active.duration" data-testid="video-hero-duration" class="shrink-0 tabular-nums">{{ active.duration }}</span>
              <span class="inline-flex shrink-0 items-center gap-1"><UIcon name="i-lucide-eye" class="size-3.5" />{{ active.plays }}</span>
              <span data-testid="video-hero-likes" :aria-label="t('videoCarousel.likes', { count: active.likes?.trim() || '0' })" class="inline-flex shrink-0 items-center gap-1"><UIcon name="i-lucide-heart" class="size-3.5" aria-hidden="true" />{{ active.likes?.trim() || '0' }}</span>
            </div>
            <p v-if="active.editorRecommendation?.trim()" :key="`summary-${active.id}`" data-testid="video-hero-summary" class="video-feature-carousel__summary video-feature-carousel__text text-xs leading-5">
              {{ active.editorRecommendation.trim() }}
            </p>
            <NuxtLink :to="detailHref" data-testid="video-hero-link" class="video-feature-carousel__watch ui-carousel-action text-sm font-semibold">
              <UIcon name="i-lucide-play" class="size-4 shrink-0" />{{ t('videoCarousel.watch') }}
              <md-ripple />
            </NuxtLink>
          </template>
        </div>
      </div>

      <div v-if="loading || slides.length > 1" class="video-feature-carousel__footer">
        <div ref="thumbnails" class="video-feature-carousel__thumbnails" :aria-label="t('videoCarousel.selectLabel')" role="group">
          <template v-if="loading">
            <div v-for="index in 5" :key="index" class="video-feature-carousel__thumbnail ef-shimmer" aria-hidden="true" />
          </template>
          <button
            v-for="(item, index) in loading ? [] : slides" :key="item.id" type="button"
            :data-testid="`video-hero-thumbnail-${index}`" class="video-feature-carousel__thumbnail"
            :aria-label="t('videoCarousel.select', { title: item.title })" :title="item.title" :aria-pressed="index === activeIndex"
            @click="select(index)" @keydown="onThumbnailKey($event, index)"
          >
            <img v-if="hasCover(item)" v-image-failure="onCoverError" :src="safeImageUrl(item.coverUrl)" alt="" draggable="false" loading="lazy">
            <ContentCoverPlaceholder v-else kind="video" :title="item.title" />
            <CarouselProgress v-if="index === activeIndex" :progress="autoplayProgress" variant="outline" />
            <md-ripple />
          </button>
        </div>
        <div class="video-feature-carousel__controls ui-carousel-controls">
          <div v-if="loading" class="ef-shimmer h-10 w-20 rounded-full" aria-hidden="true" />
          <CarouselPagination v-else :show-indicators="false" :label="t('videoCarousel.selectLabel')" :autoplay-paused="autoplayPaused" :show-pause-toggle="!loading && slides.length > 1 && !reducedMotion" @toggle-pause="toggleAutoplayPause">
            <template #previous>
              <IconButton data-testid="video-hero-previous" :label="t('videoCarousel.previous')" icon="i-lucide-chevron-left" @click="move(-1)" />
            </template>
            <template #next>
              <IconButton data-testid="video-hero-next" :label="t('videoCarousel.next')" icon="i-lucide-chevron-right" @click="move(1)" />
            </template>
          </CarouselPagination>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.video-feature-carousel {
  --video-hero-scrim: #fff;
  --video-hero-foreground: var(--md-sys-color-on-surface);
  --video-hero-muted: var(--md-sys-color-on-surface-variant);
  --video-hero-accent: var(--md-sys-color-primary);
  container: video-feature / inline-size;
  min-width: 0;
  overflow: hidden;
  isolation: isolate;
  border-radius: var(--md-sys-shape-extra-large);
  background: var(--video-hero-scrim);
  color: var(--video-hero-foreground);
}
:global(.dark .video-feature-carousel) {
  --video-hero-scrim: var(--md-sys-color-scrim, #000);
  --video-hero-foreground: #fff;
  --video-hero-muted: rgb(255 255 255 / 75%);
  --video-hero-accent: var(--md-sys-color-primary-container);
}
.video-feature-carousel__layout { position: relative; min-width: 0; }
.video-feature-carousel__viewport { position: relative; min-width: 0; overflow: hidden; }
.video-feature-carousel__artwork,
.video-feature-carousel__cover-link {
  position: absolute;
  inset: 0 0 auto;
  height: min(56.25cqw, 16rem);
}
.video-feature-carousel__artwork { pointer-events: none; }
.video-feature-carousel__image { display: block; width: 100%; height: 100%; object-fit: cover; object-position: center 40%; }
.video-feature-carousel__cover-link { z-index: 1; }
.video-feature-carousel__scrim {
  position: absolute;
  z-index: 1;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(180deg, transparent 0, var(--video-hero-scrim) min(56.25cqw, 16rem));
}
.video-feature-carousel__story {
  --video-hero-title-height: 1.5rem;
  position: relative;
  z-index: 2;
  display: flex;
  min-width: 0;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
  padding: calc(min(56.25cqw, 16rem) + 0.5rem) 1rem 1rem;
  pointer-events: none;
}
.video-feature-carousel__story > * { flex-shrink: 0; pointer-events: auto; }
.video-feature-carousel__tags { min-width: 0; width: 100%; }
.video-feature-carousel__title,
.video-feature-carousel__summary { overflow: hidden; display: -webkit-box; -webkit-box-orient: vertical; }
.video-feature-carousel__title { min-height: var(--video-hero-title-height); -webkit-line-clamp: 1; }
.video-feature-carousel__title-skeleton { width: 100%; height: var(--video-hero-title-height); }
.video-feature-carousel__title-link { display: block; min-width: 0; max-width: 100%; color: var(--video-hero-foreground); transition: color 200ms ease; }
.video-feature-carousel__title-link:hover { color: var(--video-hero-accent); }
.video-feature-carousel__meta { display: flex; min-width: 0; max-width: 100%; align-items: center; gap: 0.75rem; color: var(--video-hero-muted); }
.video-feature-carousel__summary { width: 100%; height: 2.5rem; overflow-wrap: anywhere; -webkit-line-clamp: 2; color: var(--video-hero-muted); }
.video-feature-carousel__watch {
  position: absolute;
  top: calc(min(56.25cqw, 16rem) - 3.25rem);
  left: 1rem;
  display: inline-flex;
  min-height: 2.5rem;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.5rem 1.25rem;
  border-radius: var(--md-sys-shape-full);
  background: var(--md-sys-color-primary-container);
  color: var(--md-sys-color-on-primary-container);
  overflow: hidden;
}
.video-feature-carousel__footer { display: flex; min-width: 0; align-items: center; gap: 0.75rem; padding: 0 1rem 1rem; }
.video-feature-carousel__thumbnails { display: grid; min-width: 0; flex: 1; max-width: 40rem; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 0.375rem; }
.video-feature-carousel__thumbnail {
  position: relative;
  display: block;
  width: 100%;
  min-width: 0;
  min-height: 2rem;
  max-height: 3.75rem;
  padding: 0;
  border: 0;
  overflow: hidden;
  aspect-ratio: 16 / 9;
  border-radius: var(--md-sys-shape-small);
  --carousel-progress-radius: var(--md-sys-shape-small);
  background: var(--md-sys-color-surface-container-high);
  cursor: pointer;
  outline: 3px solid transparent;
  outline-offset: -3px;
  transition: opacity 200ms ease;
}
.video-feature-carousel__thumbnail img { width: 100%; height: 100%; object-fit: cover; }
.video-feature-carousel__thumbnail :deep([data-testid="content-cover-placeholder"] > *) { width: 1.125rem; height: 1.125rem; }
.video-feature-carousel__thumbnail[aria-pressed="true"] { --carousel-progress-color: var(--md-sys-color-primary); }
.video-feature-carousel__controls { display: flex; min-width: 0; flex-shrink: 0; align-items: center; justify-content: flex-end; }
.video-feature-carousel__cover-link:focus-visible,
.video-feature-carousel__title-link:focus-visible,
.video-feature-carousel__watch:focus-visible,
.video-feature-carousel__thumbnail:focus-visible { outline: 3px solid var(--video-hero-accent); outline-offset: -3px; }
.video-feature-carousel__text { overflow-wrap: anywhere; animation: video-text-enter 300ms var(--md-motion-emphasized-decelerate); }
.video-feature-carousel__title .video-feature-carousel__text { display: block; }
@keyframes video-text-enter { from { opacity: 0.35; transform: translateY(0.375rem); } to { opacity: 1; transform: translateY(0); } }
.video-cover-enter-active,
.video-cover-leave-active { transition: opacity 450ms var(--md-motion-emphasized-decelerate), transform 600ms var(--md-motion-emphasized); }
.video-cover-enter-active { z-index: 1; }
.video-cover-enter-from { opacity: 0; transform: translateX(calc(var(--video-hero-direction) * 1.5rem)) scale(1.025); }
.video-cover-leave-to { opacity: 0; transform: translateX(calc(var(--video-hero-direction) * -1rem)) scale(1.01); }
@container video-feature (max-width: 39.999rem) {
  .video-feature-carousel__viewport:has(+ .video-feature-carousel__footer) .video-feature-carousel__story { padding-bottom: 0.75rem; }
  .video-feature-carousel__thumbnail[aria-pressed="true"] {
    padding: 3px;
    background: var(--video-hero-scrim);
  }
  .video-feature-carousel__thumbnail[aria-pressed="true"] img { border-radius: 5px; }
  .video-feature-carousel__thumbnail[aria-pressed="true"] :deep([data-testid="content-cover-placeholder"]) {
    inset: 3px;
    border-radius: 5px;
    background: var(--md-sys-color-surface-container-high);
  }
  .video-feature-carousel__thumbnail[aria-pressed="false"] { opacity: 0.56; }
  .video-feature-carousel__thumbnail[aria-pressed="false"]:not(:focus-visible) {
    outline: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 55%, transparent);
    outline-offset: -1px;
  }
  .video-feature-carousel__thumbnail[aria-pressed="false"]:hover,
  .video-feature-carousel__thumbnail[aria-pressed="false"]:focus-visible { opacity: 1; }
}
@container video-feature (min-width: 40rem) {
  .video-feature-carousel__viewport { --video-feature-min-height: clamp(22rem, calc((100svh - 10rem) * 0.62), 36rem); min-height: var(--video-feature-min-height); }
  .video-feature-carousel__artwork,
  .video-feature-carousel__cover-link { inset: 0 0 0 30%; height: 100%; }
  .video-feature-carousel__artwork { mask-image: linear-gradient(90deg, transparent, black 25%); }
  .video-feature-carousel__scrim {
    background:
      linear-gradient(90deg, var(--video-hero-scrim), color-mix(in srgb, var(--video-hero-scrim) 96%, transparent) 24%, color-mix(in srgb, var(--video-hero-scrim) 82%, transparent) 44%, color-mix(in srgb, var(--video-hero-scrim) 30%, transparent) 70%, transparent),
      linear-gradient(0deg, var(--video-hero-scrim), transparent 35%);
  }
  .video-feature-carousel__story { --video-hero-title-height: 4rem; width: 48%; max-width: 36rem; min-height: var(--video-feature-min-height); justify-content: center; gap: 0.75rem; padding: 2rem 2.5rem 7rem; }
  .video-feature-carousel__title { -webkit-line-clamp: 2; }
  .video-feature-carousel__summary { height: auto; max-height: 4.5rem; font-size: 0.875rem; line-height: 1.5rem; -webkit-line-clamp: 3; }
  p.video-feature-carousel__summary:empty { display: none; }
  .video-feature-carousel__summary.ef-shimmer { height: 4.5rem; }
  .video-feature-carousel__watch { position: relative; inset: auto; flex-shrink: 0; }
  .video-feature-carousel__footer { position: absolute; z-index: 3; inset: auto 0 1.5rem; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 1.5rem; padding: 0 2.5rem; }
  .video-feature-carousel__thumbnails { gap: 0.5rem; }
  .video-feature-carousel__thumbnail { min-height: 2.5rem; border-radius: var(--md-sys-shape-medium); --carousel-progress-radius: var(--md-sys-shape-medium); }
  .video-feature-carousel__thumbnail :deep([data-testid="content-cover-placeholder"] > *) { width: 1.5rem; height: 1.5rem; }
}
@media (min-width: 80rem) {
  @container video-feature (min-width: 40rem) {
    .video-feature-carousel__story { --video-hero-title-height: 4.5rem; }
  }
}
@media (max-height: 50rem) {
  @container video-feature (min-width: 40rem) {
    .video-feature-carousel__summary { display: none; }
    .video-feature-carousel__story { padding-block: 1.5rem 6rem; }
  }
}
@media (prefers-reduced-motion: reduce) {
  .video-feature-carousel__title-link,
  .video-feature-carousel__thumbnail,
  .video-cover-enter-active,
  .video-cover-leave-active { transition: none; }
  .video-feature-carousel__text { animation: none; }
  .video-cover-enter-from,
  .video-cover-leave-to { transform: none; }
}
</style>
