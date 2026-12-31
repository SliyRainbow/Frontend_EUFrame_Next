<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, shallowReactive, watch } from 'vue'
import { useI18n } from '#imports'
import IconButton from '../../ui/IconButton.vue'
import { useReducedMotion } from '../../../composables/ui/useReducedMotion'
import type { GalleryCardData } from '../../../types/content'
import GalleryFeatureCard from './GalleryFeatureCard.vue'
import CarouselPagination from '../common/CarouselPagination.vue'
import ContentCoverScrim from '../common/ContentCoverScrim.vue'
import ContentCoverToolbar from '../common/ContentCoverToolbar.vue'
import { useCarouselAutoplay } from '../../../composables/ui/useCarouselAutoplay'
import { useCarouselSwipe } from '../../../composables/ui/useCarouselSwipe'
import { useCarouselTap } from '../../../composables/ui/useCarouselTap'
import { parseCssDurationMs } from '../../../utils/uiMotion'

const props = withDefaults(defineProps<{ items: GalleryCardData[], loading?: boolean }>(), { loading: false })
const { t } = useI18n()
const reducedMotion = useReducedMotion()
const items = computed(() => props.items.slice(0, 6))
const row = ref<HTMLElement | null>(null)
const track = ref<HTMLElement | null>(null)
const activeIndex = ref(0)
const compact = ref(false)
const originalCards = () => [...(track.value?.querySelectorAll<HTMLElement>('[data-gallery-original]') ?? [])]
function indexOfCard(target: Element): number {
  const card = target.closest<HTMLElement>('[data-gallery-index]')
  return card ? Number(card.dataset.galleryIndex) : -1
}
const hovered = ref(false)
const focused = ref(false)
const interacting = ref(false)
const tagsOpen = ref(false)
const mosaicAnimations = new Map<HTMLElement, Animation>()
let selectionRevision = 0
const captionTimers = shallowReactive(new Map<string, ReturnType<typeof setTimeout>>())

function clearTurning() {
  for (const timer of captionTimers.values()) clearTimeout(timer)
  captionTimers.clear()
}

function cardTransitionDuration(style: CSSStyleDeclaration) {
  return parseCssDurationMs(style.getPropertyValue('--gallery-feature-transition'), 400)
}

/** Each caption returns when its own card finishes resizing, including overlapping selections. */
function markTurning(indexes: number[]) {
  if (reducedMotion.value || !track.value) return
  const duration = cardTransitionDuration(getComputedStyle(track.value))
  for (const index of indexes) {
    const item = items.value[index]
    if (!item) continue
    const { id } = item
    clearTimeout(captionTimers.get(id))
    captionTimers.set(id, setTimeout(() => captionTimers.delete(id), duration))
  }
}

function stopMosaicMotion() {
  for (const animation of mosaicAnimations.values()) animation.cancel()
  mosaicAnimations.clear()
}

function animateMosaic(previous: { element: HTMLElement, bounds: DOMRect }[]) {
  if (!compact.value || reducedMotion.value || !track.value) return
  const style = getComputedStyle(track.value)
  const duration = cardTransitionDuration(style)
  const easing = style.getPropertyValue('--md-motion-emphasized').trim() || 'ease-out'
  for (const { element, bounds } of previous) {
    const next = element.getBoundingClientRect()
    if (!element.isConnected || !bounds.width || !bounds.height || !next.width || !next.height || !element.animate) continue
    const animation = element.animate([
      { transform: `translate(${bounds.left - next.left}px, ${bounds.top - next.top}px) scale(${bounds.width / next.width}, ${bounds.height / next.height})` },
      { transform: 'none' }
    ], { duration, easing })
    animation.id = 'gallery-mosaic-move'
    mosaicAnimations.set(element, animation)
    animation.onfinish = () => { if (mosaicAnimations.get(element) === animation) mosaicAnimations.delete(element) }
  }
}

watch([compact, reducedMotion, () => props.loading], () => {
  selectionRevision++
  stopMosaicMotion()
  clearTurning()
})
onBeforeUnmount(() => {
  selectionRevision++
  stopMosaicMotion()
  clearTurning()
})
const { interacting: swiping, handlers: { onPointerdown: onSwipePointerDown, onClickCapture: onSwipeClick, ...swipeHandlers } } = useCarouselSwipe({
  enabled: () => !props.loading && items.value.length > 1,
  onSwipe: direction => scroll(direction)
})
const tap = useCarouselTap({ accept: control => indexOfCard(control) === activeIndex.value || Boolean(control.closest('[data-carousel-swipe-ignore]')) })
const canPrevious = computed(() => items.value.length > 1 && (compact.value || activeIndex.value > 0))
const canNext = computed(() => items.value.length > 1 && (compact.value || activeIndex.value < items.value.length - 1))
const { progress: autoplayProgress, reset: resetAutoplay, userPaused: autoplayPaused, togglePause: toggleAutoplayPause } = useCarouselAutoplay({
  intervalMs: 8000,
  enabled: () => !props.loading && items.value.length > 1 && !reducedMotion.value,
  paused: () => (!compact.value && hovered.value) || focused.value || interacting.value || swiping.value || tap.interacting.value || tagsOpen.value,
  onAdvance: () => { void select((activeIndex.value + 1) % items.value.length) }
})

function scrollTo(left: number) {
  const element = row.value
  if (!element || props.loading) return
  const target = Math.max(0, Math.min(left, element.scrollWidth - element.clientWidth))
  if (Math.abs(element.scrollLeft - target) <= 1) return
  element.scrollTo({
    left: target,
    behavior: reducedMotion.value || element.clientWidth < 640 ? 'instant' : 'smooth'
  })
}

function scroll(travel: -1 | 1) {
  void select(compact.value ? (activeIndex.value + travel + items.value.length) % items.value.length : Math.max(0, Math.min(items.value.length - 1, activeIndex.value + travel)))
}

function reveal(index: number) {
  const element = row.value
  const card = originalCards()[index]
  if (!element?.clientWidth || !card || props.loading) return
  const viewport = element.getBoundingClientRect()
  const bounds = card.getBoundingClientRect()
  if (element.clientWidth < 640) return
  if (bounds.left < viewport.left) scrollTo(element.scrollLeft + bounds.left - viewport.left)
  else if (bounds.right > viewport.right) scrollTo(element.scrollLeft + bounds.right - viewport.right)
}

async function select(index: number) {
  if (props.loading || index < 0 || index >= items.value.length) return
  const changed = index !== activeIndex.value
  const previous = changed && compact.value && !reducedMotion.value
    ? originalCards().map(element => ({ element, bounds: element.getBoundingClientRect() }))
    : []
  const revision = changed ? ++selectionRevision : selectionRevision
  if (changed) {
    stopMosaicMotion()
    tagsOpen.value = false
    markTurning([activeIndex.value, index])
  }
  activeIndex.value = index
  resetAutoplay()
  await nextTick()
  if (revision === selectionRevision && previous.length) animateMosaic(previous)
  reveal(index)
}

function onCardEnter(event: PointerEvent, index: number) {
  if (event.pointerType === 'mouse' && !compact.value) void select(index)
}

function onPointerDown(event: PointerEvent) {
  focused.value = false
  if (event.pointerType !== 'mouse') hovered.value = false
  interacting.value = true
}

function onFocusState(event: FocusEvent) {
  focused.value = (event.target as HTMLElement).matches(':focus-visible')
}

let touchDown = false
let previewPress: { index: number, pointerId: number, x: number, y: number, started: number } | undefined
let tappedPreview: number | undefined
function onViewportPointerDown(event: PointerEvent) {
  tap.handlers.onPointerdownCapture(event)
  touchDown = event.pointerType !== 'mouse'
  previewPress = undefined
  tappedPreview = undefined
  const target = event.target as Element
  if ((touchDown || compact.value) && event.isPrimary !== false) {
    const index = indexOfCard(target)
    if (index >= 0 && index !== activeIndex.value && !target.closest('[data-carousel-swipe-ignore]')) previewPress = { index, pointerId: event.pointerId, x: event.clientX, y: event.clientY, started: event.timeStamp }
  }
  onSwipePointerDown(event)
}
function onViewportPointerUp(event: PointerEvent) {
  tap.handlers.onPointerupCapture(event)
  const press = previewPress
  previewPress = undefined
  if (press && press.pointerId === event.pointerId && event.timeStamp - press.started < 500 && Math.abs(event.clientX - press.x) < 12 && Math.abs(event.clientY - press.y) < 12) {
    tappedPreview = press.index
  }
}
function onTouchEnd(event: TouchEvent) {
  interacting.value = false
  // Resolve a touch tap once before selection changes the tile geometry;
  // keep native mouse, keyboard, modified clicks and long-press menus intact.
  const index = tappedPreview
  tappedPreview = undefined
  if (!event.cancelable || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  if (index !== undefined) {
    event.preventDefault()
    tap.cancel()
    void select(index)
    return
  }
  tap.handlers.onTouchendCapture(event)
}
function cancelPress() {
  interacting.value = false
  previewPress = undefined
  tappedPreview = undefined
  tap.cancel()
}
function onViewportClick(event: MouseEvent) {
  onSwipeClick(event)
  const target = event.target as Element
  const cardIndex = indexOfCard(target)
  const index = tappedPreview ?? (compact.value && cardIndex >= 0 && cardIndex !== activeIndex.value && !target.closest('[data-carousel-swipe-ignore]') ? cardIndex : undefined)
  tappedPreview = undefined
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  if (!event.defaultPrevented && event.detail > 0 && index !== undefined) {
    event.preventDefault()
    event.stopPropagation()
    void select(index)
  }
}

function onFocusOut(event: FocusEvent) {
  if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) focused.value = false
}

function onWidthTransitionEnd(event: TransitionEvent) {
  if (event.propertyName === 'width' && event.target === originalCards()[activeIndex.value]) reveal(activeIndex.value)
}

function onFocusIn(event: FocusEvent) {
  if ((event.target as Element).closest('[data-carousel-swipe-ignore]')) return
  if (previewPress) return
  if (touchDown && (interacting.value || swiping.value || !(event.target as Element).matches(':focus-visible'))) return
  const element = row.value
  if (!element) return
  const index = indexOfCard(event.target as Element)
  if (index >= 0 && index !== activeIndex.value) void select(index)
}

function onKeyDown(event: KeyboardEvent) {
  if (props.loading || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
  event.preventDefault()
  event.stopPropagation()
  const links = [...(track.value?.querySelectorAll<HTMLAnchorElement>('[data-testid="gallery-feature-link"]') ?? [])]
  const focusedLink = (event.target as Element).closest<HTMLAnchorElement>('[data-testid="gallery-feature-link"]')
  const current = focusedLink ? links.indexOf(focusedLink) : -1
  if (current >= 0) {
    const next = event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? links.length - 1
        : compact.value ? (current + (event.key === 'ArrowRight' ? 1 : -1) + links.length) % links.length : Math.max(0, Math.min(links.length - 1, current + (event.key === 'ArrowRight' ? 1 : -1)))
    void select(next).then(() => links[next]?.focus({ preventScroll: true }))
  } else if (event.key === 'Home' || event.key === 'End') void select(event.key === 'Home' ? 0 : items.value.length - 1)
  else scroll(event.key === 'ArrowRight' ? 1 : -1)
}

watch([row, track], ([viewport, rail], _previous, onCleanup) => {
  if (!viewport || !rail) return
  compact.value = viewport.clientWidth > 0 && viewport.clientWidth < 640
  reveal(activeIndex.value)
  if (typeof ResizeObserver === 'undefined') return
  const observer = new ResizeObserver(() => {
    compact.value = viewport.clientWidth > 0 && viewport.clientWidth < 640
    reveal(activeIndex.value)
  })
  observer.observe(viewport)
  observer.observe(rail)
  onCleanup(() => { observer.disconnect() })
}, { flush: 'post' })
watch([items, () => props.loading], async ([current], [previous]) => {
  selectionRevision++
  stopMosaicMotion()
  clearTurning()
  const id = previous?.[activeIndex.value]?.id
  activeIndex.value = Math.max(0, current.findIndex(item => item.id === id))
  resetAutoplay()
  await nextTick()
  reveal(activeIndex.value)
})
</script>

<template>
  <section
    v-if="loading || items.length" data-testid="gallery-feature-showcase" :data-gallery-count="loading ? 6 : items.length" class="gallery-feature"
    :class="{ 'is-single': !loading && items.length === 1, 'is-pair': !loading && items.length === 2 }"
    :aria-label="t('pages.gallery.shelves.popular.title')" :aria-busy="loading"
    @pointerenter="hovered = $event.pointerType === 'mouse'" @pointerleave="hovered = false; interacting = false"
    @focusin="onFocusState" @focusout="onFocusOut" @keydown.capture="touchDown = false; focused = true"
    @pointerdown.capture="onPointerDown" @pointerup="interacting = false" @pointercancel="interacting = false" @lostpointercapture="interacting = false"
  >
    <div
      ref="row" v-bind="swipeHandlers" data-testid="gallery-feature-scroll" class="gallery-feature__viewport ui-carousel-swipe" role="group" :tabindex="loading ? -1 : 0"
      :aria-label="t('pages.gallery.shelves.popular.title')" @pointerdown.capture="onViewportPointerDown" @pointerup.capture="onViewportPointerUp" @touchend.capture="onTouchEnd" @pointercancel.capture="cancelPress" @contextmenu.capture="cancelPress" @click.capture="onViewportClick" @focusin="onFocusIn" @keydown="onKeyDown"
    >
      <div ref="track" data-testid="gallery-feature-track" class="gallery-feature__track" @transitionend="onWidthTransitionEnd">
        <template v-if="loading">
          <div v-for="index in 6" :key="index" data-gallery-original :data-gallery-slot="index - 1" data-testid="gallery-feature-skeleton-card" class="gallery-feature__entry" :class="{ 'is-active': index === 1 }" aria-hidden="true">
            <div class="gallery-feature__artwork ef-shimmer" />
            <div class="gallery-feature__caption">
              <ContentCoverToolbar class="gallery-feature-card__toolbar">
                <div v-if="index === 1" class="gallery-feature-card__tags">
                  <div class="flex flex-wrap gap-1.5">
                    <span v-for="tag in 3" :key="tag" class="ef-shimmer h-6 w-16 rounded-full" />
                  </div>
                </div>
                <template #action>
                  <div class="gallery-feature-card__action ui-carousel-action ef-shimmer h-10 w-32 rounded-full" />
                </template>
              </ContentCoverToolbar>
              <div class="gallery-feature-card__details">
                <ContentCoverScrim class="gallery-feature-card__scrim" />
                <div class="gallery-feature-card__title ef-shimmer w-4/5 rounded" />
                <div class="gallery-feature-card__summary ef-shimmer w-full rounded" />
                <div class="gallery-feature__meta">
                  <div class="ef-shimmer size-6 shrink-0 rounded-full" /><div class="ef-shimmer h-3 w-1/2 rounded" />
                </div>
              </div>
            </div>
          </div>
        </template>
        <GalleryFeatureCard
          v-for="(item, index) in loading ? [] : items" :key="item.id" :data="item"
          data-gallery-original :data-gallery-index="index" :data-gallery-slot="(index - activeIndex + items.length) % items.length"
          :data-turning="captionTimers.has(item.id) ? 'true' : undefined"
          :active="index === activeIndex" :loading="index === 0 ? 'eager' : 'lazy'" :style="{ '--gallery-order': index }"
          @pointerenter="onCardEnter($event, index)" @tags-open-change="tagsOpen = $event"
        />
      </div>
    </div>
    <div v-if="loading || items.length > 1" class="gallery-feature__controls ui-carousel-controls">
      <div v-if="loading" class="ef-shimmer mx-auto h-10 w-80 max-w-full rounded-full" aria-hidden="true" />
      <CarouselPagination v-else :items="items.map(item => ({ id: item.id, label: t('galleryCarousel.select', { title: item.title }) }))" :active-index="activeIndex" :progress="autoplayProgress" :label="t('pages.gallery.shelves.popular.title')" item-test-id="gallery-feature-dot" :autoplay-paused="autoplayPaused" :show-pause-toggle="!loading && items.length > 1 && !reducedMotion" @select="select" @toggle-pause="toggleAutoplayPause">
        <template #previous>
          <IconButton data-testid="gallery-feature-previous" :disabled="!canPrevious" :label="t('galleryCarousel.previous')" icon="i-lucide-chevron-left" @click="scroll(-1)" />
        </template>
        <template #next>
          <IconButton data-testid="gallery-feature-next" :disabled="!canNext" :label="t('galleryCarousel.next')" icon="i-lucide-chevron-right" @click="scroll(1)" />
        </template>
      </CarouselPagination>
    </div>
  </section>
</template>

<style src="../../../assets/css/gallery-feature-showcase.css" />
