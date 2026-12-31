<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from '#imports'
import IconButton from '../../ui/IconButton.vue'
import ActionLink from '../../ui/ActionLink.vue'
import { useReducedMotion } from '../../../composables/ui/useReducedMotion'
import CarouselPagination from '../common/CarouselPagination.vue'
import type { MusicTrackData } from '../../../types/music'
import { safeImageUrl } from '../../../utils/safeUrl'
import { vImageFailure } from '../../../utils/imageFailure'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'
import ContentPublisherAvatar from '../common/ContentPublisherAvatar.vue'
import ContentCoverScrim from '../common/ContentCoverScrim.vue'
import { useCarouselSwipe } from '../../../composables/ui/useCarouselSwipe'
import { useCarouselAutoplay } from '../../../composables/ui/useCarouselAutoplay'
import ContentCardTags from '../common/ContentCardTags.vue'
import { parseCssDurationMs } from '../../../utils/uiMotion'

type CoverPosition = 'active' | 'previous' | 'next' | 'previous-outer' | 'next-outer' | 'hidden'

const props = withDefaults(defineProps<{ items: MusicTrackData[], loading?: boolean }>(), { loading: false })
const { t } = useI18n()
const activeIndex = ref(0)
const hovered = ref(false)
const focused = ref(false)
const tagsOpen = ref(false)
const reducedMotion = useReducedMotion()
const stage = ref<HTMLElement | null>(null)
const failedCovers = ref(new Set<string>())

function markCoverFailed(source: string) {
  failedCovers.value.add(source)
}

const turning = ref(false)
let turningTimer: ReturnType<typeof setTimeout> | undefined

function clearTurning() {
  clearTimeout(turningTimer)
  turningTimer = undefined
  turning.value = false
}

/** Keep recommendation text hidden until the cover's size transition completes. */
function markTurning() {
  clearTurning()
  if (reducedMotion.value) return
  turning.value = true
  const duration = parseCssDurationMs(stage.value ? getComputedStyle(stage.value).getPropertyValue('--music-carousel-transition') : '', 500)
  turningTimer = setTimeout(clearTurning, duration)
}

watch([reducedMotion, () => props.loading], clearTurning)
onBeforeUnmount(clearTurning)

const repositioning = ref<Record<string, CoverPosition>>({})
const wrapGeneration = ref<Record<string, number>>({})
const items = computed(() => props.items.slice(0, 5))
const active = computed(() => items.value[activeIndex.value] ?? null)
const detailHref = computed(() => `/music/${encodeURIComponent(active.value?.id ?? '')}`)

const { interacting, handlers: swipeHandlers } = useCarouselSwipe({
  enabled: () => !props.loading && items.value.length > 1,
  onSwipe: move
})
const { progress: autoplayProgress, reset: resetAutoplay, userPaused: autoplayPaused, togglePause: toggleAutoplayPause } = useCarouselAutoplay({
  intervalMs: 8000,
  enabled: () => !props.loading && items.value.length > 1 && !reducedMotion.value,
  paused: () => interacting.value || hovered.value || focused.value || tagsOpen.value,
  onAdvance: () => move(1)
})

function position(index: number): CoverPosition {
  const distance = (index - activeIndex.value + items.value.length) % items.value.length
  if (distance === 0) return 'active'
  if (distance === 1) return 'next'
  if (distance === items.value.length - 1) return 'previous'
  if (distance === 2) return 'next-outer'
  if (distance === items.value.length - 2) return 'previous-outer'
  return 'hidden'
}

/**
 * Switches the active track while recording wrap-around origin slots so outer
 * covers fade out on their current side before expanding on the opposite side.
 */
function select(index: number) {
  if (props.loading || index < 0 || index >= items.value.length) return
  tagsOpen.value = false
  const offsets = { 'active': 0, 'previous': -1, 'next': 1, 'previous-outer': -2, 'next-outer': 2, 'hidden': 0 }
  const focusedListen = document.activeElement?.matches('[data-testid="music-carousel-listen"]')
  const focusedCover = document.activeElement?.closest('[data-testid="music-carousel-slide"]')
  const previous = items.value.map((_, itemIndex) => position(itemIndex))
  if (index !== activeIndex.value) markTurning()
  activeIndex.value = index
  repositioning.value = Object.fromEntries(items.value.flatMap((item, itemIndex) => (
    Math.abs(offsets[position(itemIndex)] - offsets[previous[itemIndex]!]) > items.value.length / 2
      ? [[item.id, previous[itemIndex]!]]
      : []
  )))
  for (const id of Object.keys(repositioning.value)) wrapGeneration.value[id] = (wrapGeneration.value[id] ?? 0) + 1
  if (focusedCover && stage.value?.contains(focusedCover)) {
    const selector = focusedListen ? '[data-testid="music-carousel-listen"]' : '[data-testid="music-carousel-cover-link"]'
    void nextTick(() => stage.value?.querySelector<HTMLAnchorElement>(selector)?.focus({ preventScroll: true }))
  }
  resetAutoplay()
}

function move(direction: -1 | 1) {
  if (items.value.length > 1) select((activeIndex.value + direction + items.value.length) % items.value.length)
}

async function selectPreview(index: number) {
  select(index)
  await nextTick()
  stage.value?.querySelector<HTMLAnchorElement>('[data-testid="music-carousel-cover-link"]')?.focus({ preventScroll: true })
}

function onFocusOut(event: FocusEvent) {
  if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) focused.value = false
}

watch(() => items.value.map(item => item.id), (ids, previous) => {
  clearTurning()
  const id = previous?.[activeIndex.value]
  activeIndex.value = Math.max(0, ids.indexOf(id ?? ''))
  repositioning.value = {}
  wrapGeneration.value = Object.fromEntries(ids.map(itemId => [itemId, wrapGeneration.value[itemId] ?? 0]))
  resetAutoplay()
})
</script>

<template>
  <section
    v-if="loading || active"
    class="music-feature-carousel"
    :data-testid="loading ? 'music-feature-carousel-skeleton' : 'music-feature-carousel'"
    :aria-label="t('musicCarousel.label')"
    :aria-roledescription="t('musicCarousel.carousel')"
    :aria-busy="loading"
    :data-turning="turning ? 'true' : undefined"
    @pointerenter="hovered = $event.pointerType === 'mouse'"
    @pointerleave="hovered = false"
    @pointerdown.capture="focused = false; hovered = $event.pointerType === 'mouse' && hovered"
    @focusin="focused = ($event.target as HTMLElement).matches(':focus-visible')"
    @keydown.capture="focused = true"
    @focusout="onFocusOut"
    @keydown.left.prevent="move(-1)"
    @keydown.right.prevent="move(1)"
  >
    <div ref="stage" v-bind="swipeHandlers" data-testid="music-carousel-stage" class="music-feature-carousel__stage ui-carousel-swipe">
      <template v-if="loading">
        <div
          v-for="state in ['previous-outer', 'previous', 'next', 'next-outer', 'active']"
          :key="state"
          class="music-feature-carousel__slide"
          :class="`is-${state}`"
          aria-hidden="true"
        >
          <div class="music-feature-carousel__jacket ef-shimmer">
            <div v-if="state === 'active'" class="music-feature-carousel__cover-dock">
              <span class="music-feature-carousel__cover-action ui-carousel-action ef-shimmer h-10 w-28 rounded-full" />
            </div>
          </div>
        </div>
      </template>
      <template v-else>
        <div
          v-for="(item, index) in items"
          :key="`${item.id}:${wrapGeneration[item.id] ?? 0}`"
          class="music-feature-carousel__slide"
          :class="[`is-${position(index)}`, { 'is-repositioning': Boolean(repositioning[item.id]) }]"
          :data-cover-id="item.id"
          :data-wrap-from="repositioning[item.id]"
          :aria-hidden="position(index) === 'hidden'"
          :inert="position(index) === 'hidden'"
          data-testid="music-carousel-slide"
          :data-position="position(index)"
        >
          <div class="music-feature-carousel__jacket">
            <img
              v-if="safeImageUrl(item.coverUrl) && !failedCovers.has(safeImageUrl(item.coverUrl))"
              v-image-failure="markCoverFailed"
              :src="safeImageUrl(item.coverUrl)"
              alt=""
              draggable="false"
              class="music-feature-carousel__image pointer-events-none h-full w-full object-cover"
              :loading="index === 0 ? 'eager' : 'lazy'"
              decoding="async"
            >
            <ContentCoverPlaceholder v-else kind="music" :title="item.title" class="pointer-events-none" />
            <NuxtLink
              v-if="index === activeIndex"
              :to="`/music/${encodeURIComponent(item.id)}`"
              :aria-label="item.title"
              :aria-description="item.editorRecommendation?.trim() || undefined"
              data-testid="music-carousel-cover-link"
              class="music-feature-carousel__hit"
            >
              <md-ripple />
            </NuxtLink>
            <button
              v-else
              type="button"
              class="music-feature-carousel__hit"
              :aria-label="t('musicCarousel.select', { title: item.title })"
              :aria-description="item.editorRecommendation?.trim() || undefined"
              @click="selectPreview(index)"
            >
              <md-ripple />
            </button>
            <div
              v-if="index === activeIndex || item.editorRecommendation?.trim()"
              class="music-feature-carousel__cover-dock"
            >
              <div
                v-if="item.editorRecommendation?.trim()"
                data-testid="music-carousel-cover-summary"
                class="music-feature-carousel__cover-summary"
                aria-hidden="true"
              >
                <ContentCoverScrim class="music-feature-carousel__cover-scrim" />
                <div class="music-feature-carousel__summary-content">
                  <p class="line-clamp-2 text-xs leading-5">
                    {{ item.editorRecommendation.trim() }}
                  </p>
                </div>
              </div>
              <ActionLink
                v-if="index === activeIndex"
                :to="`/music/${encodeURIComponent(item.id)}`"
                data-testid="music-carousel-listen"
                data-carousel-swipe-ignore
                class="music-feature-carousel__cover-action ui-carousel-action"
                icon="i-lucide-headphones"
              >
                {{ t('musicCarousel.listen') }}
              </ActionLink>
            </div>
          </div>
        </div>
      </template>
    </div>

    <div class="music-feature-carousel__caption" aria-live="polite" aria-atomic="true">
      <template v-if="loading">
        <div class="music-feature-carousel__caption-skeleton" aria-hidden="true">
          <div class="ef-shimmer mx-auto h-6 w-3/5 rounded" />
          <div class="music-feature-carousel__tags">
            <div class="flex justify-center gap-1.5">
              <span v-for="tag in 3" :key="tag" class="ef-shimmer h-6 w-16 rounded-full" />
            </div>
          </div>
          <div class="music-feature-carousel__summary ef-shimmer w-full rounded" />
          <div class="music-feature-carousel__meta">
            <span class="inline-flex items-center gap-1.5">
              <span class="ef-shimmer size-6 rounded-full" />
              <span class="ef-shimmer h-4 w-20 rounded" />
            </span>
            <span class="ef-shimmer h-4 w-20 rounded" />
          </div>
        </div>
      </template>
      <div v-else-if="active" :key="active.id" class="music-feature-carousel__caption-content">
        <NuxtLink
          :to="detailHref"
          data-testid="music-carousel-title-link"
          class="music-feature-carousel__title-link hover:text-[var(--md-sys-color-primary)] focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)]"
        >
          <h2 data-testid="music-carousel-title" class="music-feature-carousel__title font-semibold">{{ active.title }}</h2>
        </NuxtLink>
        <div
          v-if="active.tags.length"
          data-carousel-swipe-ignore
          class="music-feature-carousel__tags"
          @keydown.stop
          @keydown.left.prevent
          @keydown.right.prevent
        >
          <ContentCardTags :key="active.id" :tags="active.tags" class="justify-center" @open-change="tagsOpen = $event" />
        </div>
        <p
          v-if="active.editorRecommendation?.trim()"
          data-testid="music-carousel-summary"
          class="music-feature-carousel__summary text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]"
        >
          {{ active.editorRecommendation.trim() }}
        </p>
        <div data-testid="music-carousel-meta" class="music-feature-carousel__meta text-xs text-[var(--md-sys-color-on-surface-variant)]">
          <span data-testid="music-carousel-publisher" class="music-feature-carousel__publisher">
            <ContentPublisherAvatar :src="active.avatarUrl" loading="eager" />
            <span class="min-w-0 truncate">{{ active.author }}</span>
          </span>
          <span data-testid="music-carousel-stats" class="music-feature-carousel__stats">
            <span v-if="active.duration" data-testid="music-carousel-duration" class="tabular-nums">{{ active.duration }}</span>
            <span data-testid="music-carousel-views" class="inline-flex items-center gap-1 tabular-nums">
              <UIcon name="i-lucide-eye" class="size-3.5" aria-hidden="true" />{{ active.views }}
            </span>
            <span data-testid="music-carousel-likes" class="inline-flex items-center gap-1 tabular-nums">
              <UIcon name="i-lucide-heart" class="size-3.5" aria-hidden="true" />{{ active.likes }}
            </span>
          </span>
        </div>
      </div>
    </div>

    <div v-if="loading || items.length > 1" class="music-feature-carousel__controls ui-carousel-controls">
      <div v-if="loading" class="ef-shimmer h-10 w-72 max-w-full rounded-full" aria-hidden="true" />
      <CarouselPagination
        v-else
        :items="items.map(item => ({ id: item.id, label: t('musicCarousel.select', { title: item.title }) }))"
        :active-index="activeIndex"
        :progress="autoplayProgress"
        :label="t('musicCarousel.label')"
        item-test-id="music-carousel-dot"
        :autoplay-paused="autoplayPaused"
        :show-pause-toggle="!loading && items.length > 1 && !reducedMotion"
        @select="select"
        @toggle-pause="toggleAutoplayPause"
      >
        <template #previous>
          <IconButton data-testid="music-carousel-previous" :label="t('musicCarousel.previous')" icon="i-lucide-chevron-left" @click="move(-1)" />
        </template>
        <template #next>
          <IconButton data-testid="music-carousel-next" :label="t('musicCarousel.next')" icon="i-lucide-chevron-right" @click="move(1)" />
        </template>
      </CarouselPagination>
    </div>
  </section>
</template>

<style scoped>
.music-feature-carousel {
  container: music-feature / inline-size;
  color: var(--md-sys-color-on-surface);
}

.music-feature-carousel__stage {
  --music-carousel-transition: 500ms;
  --cover-size: min(56cqw, 14.5rem);
  --cover-gap: 0.75rem;
  position: relative;
  max-width: 100rem;
  height: calc(var(--cover-size) + 1.5rem);
  margin-inline: auto;
  overflow: clip;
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
    transform var(--music-carousel-transition) var(--md-motion-emphasized),
    width var(--music-carousel-transition) var(--md-motion-emphasized),
    height var(--music-carousel-transition) var(--md-motion-emphasized),
    opacity 300ms var(--md-motion-emphasized);
}

.music-feature-carousel__jacket {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
  isolation: isolate;
  clip-path: inset(0 round var(--md-sys-shape-extra-large));
  border-radius: inherit;
  background: var(--ef-content-card-media);
  transition: transform 300ms var(--md-motion-emphasized);
}

.music-feature-carousel__jacket::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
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
  z-index: 3;
  border-radius: inherit;
  cursor: pointer;
}

/*
 * Two-column bottom dock inside the active cover: editorial recommendation
 * occupies the flexible leading column and the stationary action pill anchors
 * the trailing column. Keeping `.cover-dock` and `.cover-summary` free of
 * `opacity < 1`, `position: relative` (on `.cover-summary`), and
 * `isolation: isolate` lets `.music-feature-carousel__cover-scrim` span the
 * entire dock while sampling directly from `.music-feature-carousel__jacket`
 * across every transition frame without a W3C Backdrop Root snap.
 */
.music-feature-carousel__cover-dock {
  position: absolute;
  z-index: 4;
  inset: auto 0 0;
  display: none;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  column-gap: 0.75rem;
  padding: 2rem 1rem 1rem;
  color: var(--md-sys-color-on-surface);
  pointer-events: none;
}

.music-feature-carousel__cover-summary {
  grid-column: 1;
  min-width: 0;
}

.music-feature-carousel__cover-scrim {
  --cover-scrim-density: 72%;
  --cover-scrim-mask: linear-gradient(
    180deg,
    transparent 0,
    rgb(0 0 0 / 8%) 0.4rem,
    rgb(0 0 0 / 28%) 0.9rem,
    rgb(0 0 0 / 62%) 1.45rem,
    rgb(0 0 0 / 88%) 1.85rem,
    #000 2.125rem
  );
  z-index: 0;
  transform: translateY(calc(100% + 2px));
  transition: transform var(--ui-duration-standard) var(--md-motion-emphasized);
}

:global(.dark) .music-feature-carousel__cover-scrim {
  --cover-scrim-density: 76%;
}

.music-feature-carousel__summary-content {
  position: relative;
  z-index: 1;
  display: flex;
  height: 2.5rem;
  align-items: center;
  opacity: 0;
  transform: translateY(0.5rem);
  transition:
    opacity var(--ui-duration-standard) var(--md-motion-emphasized),
    transform var(--ui-duration-standard) var(--md-motion-emphasized);
}

.music-feature-carousel__summary-content p {
  overflow-wrap: anywhere;
}

.music-feature-carousel__cover-action {
  position: relative;
  z-index: 1;
  grid-column: 2;
  justify-self: end;
  align-self: center;
  height: 2.5rem;
  padding-inline: 0.875rem;
  pointer-events: auto;
  box-shadow: 0 4px 12px rgb(0 0 0 / 18%);
}

.music-feature-carousel .music-feature-carousel__hit:focus-visible {
  outline: 3px solid var(--md-sys-color-primary);
  outline-offset: -3px;
}

/* Side previews narrow along one horizontal axis without overlapping the active cover. */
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
  animation: music-preview-wrap var(--music-carousel-transition) linear;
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
  min-height: 6rem;
  margin: 0.5rem auto 0;
  padding: 0 1rem;
  text-align: center;
}

.music-feature-carousel__caption-skeleton,
.music-feature-carousel__caption-content {
  display: flex;
  min-width: 0;
  flex-direction: column;
  align-items: center;
  gap: 0.375rem;
}

.music-feature-carousel__caption-content {
  animation: music-caption-enter 300ms var(--md-motion-emphasized-decelerate);
}

.music-feature-carousel__title-link {
  display: block;
  min-width: 0;
  max-width: 100%;
}

.music-feature-carousel__title {
  display: -webkit-box;
  overflow: hidden;
  font-size: 1rem;
  line-height: 1.5rem;
  overflow-wrap: anywhere;
  -webkit-line-clamp: 1;
  -webkit-box-orient: vertical;
}

.music-feature-carousel__tags {
  width: 100%;
  min-width: 0;
}

.music-feature-carousel__summary {
  display: -webkit-box;
  width: 100%;
  height: 2.5rem;
  overflow: hidden;
  overflow-wrap: anywhere;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

p.music-feature-carousel__summary:empty {
  display: none;
}

.music-feature-carousel__meta {
  display: flex;
  width: 100%;
  min-width: 0;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
}

.music-feature-carousel__publisher {
  display: inline-flex;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  align-items: center;
  gap: 0.375rem;
}

.music-feature-carousel__stats {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 0.625rem;
}

.music-feature-carousel__controls {
  display: flex;
  align-items: center;
  justify-content: center;
  margin-top: 0.5rem;
}

@keyframes music-caption-enter {
  from { opacity: 0; transform: translateY(0.375rem); }
  to { opacity: 1; transform: translateY(0); }
}

.music-feature-carousel button:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: 2px;
}

@container music-feature (min-width: 40rem) {
  .music-feature-carousel__cover-dock {
    display: grid;
  }

  .music-feature-carousel__slide.is-active .music-feature-carousel__jacket:focus-within .music-feature-carousel__cover-scrim {
    transform: translateY(0);
  }

  .music-feature-carousel__slide.is-active .music-feature-carousel__jacket:focus-within .music-feature-carousel__summary-content {
    opacity: 1;
    transform: translateY(0);
  }

  .music-feature-carousel__caption {
    min-height: 5.5rem;
    margin-top: 0.625rem;
  }

  .music-feature-carousel__title {
    font-size: 1.125rem;
    line-height: 1.625rem;
    -webkit-line-clamp: 2;
  }

  .music-feature-carousel__summary {
    display: none;
  }

  .music-feature-carousel__stage {
    --cover-size: clamp(16rem, min(29cqw, calc((100svh - 10rem) * 0.5)), 25rem);
  }

  .music-feature-carousel__slide.is-previous-outer,
  .music-feature-carousel__slide.is-next-outer {
    visibility: visible;
  }
}

@media (hover: hover) and (pointer: fine) {
  @container music-feature (min-width: 40rem) {
    .music-feature-carousel__slide.is-active .music-feature-carousel__jacket:hover .music-feature-carousel__cover-scrim {
      transform: translateY(0);
    }

    .music-feature-carousel__slide.is-active .music-feature-carousel__jacket:hover .music-feature-carousel__summary-content {
      opacity: 1;
      transform: translateY(0);
    }
  }
}

/* Fade only the text so the shared blur backdrop and focused action remain continuous. */
.music-feature-carousel[data-turning='true'] .music-feature-carousel__slide .music-feature-carousel__summary-content {
  opacity: 0;
  visibility: hidden;
  transition: none;
}

@media (prefers-reduced-motion: reduce) {
  .music-feature-carousel__slide,
  .music-feature-carousel__jacket,
  .music-feature-carousel__jacket::after,
  .music-feature-carousel__image,
  .music-feature-carousel__cover-scrim,
  .music-feature-carousel__summary-content {
    transition: none;
  }

  .music-feature-carousel__jacket:focus-within,
  .music-feature-carousel__jacket:hover,
  .music-feature-carousel__jacket:hover .music-feature-carousel__image {
    transform: none;
  }

  .music-feature-carousel__slide.is-repositioning,
  .music-feature-carousel__caption-content {
    animation: none;
  }
}
</style>
