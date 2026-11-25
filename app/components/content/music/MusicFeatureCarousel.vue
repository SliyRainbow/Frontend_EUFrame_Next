<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch, type ComponentPublicInstance } from 'vue'
import { useI18n } from '#imports'
import IconButton from '../../ui/IconButton.vue'
import ActionLink from '../../ui/ActionLink.vue'
import { useReducedMotion } from '../../../composables/ui/useReducedMotion'
import CarouselPagination from '../common/CarouselPagination.vue'
import type { MusicTrackData } from '../../../types/music'
import { safeImageUrl } from '../../../utils/safe-url'
import { vImageFailure } from '../../../utils/image-failure'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'
import ContentPublisherAvatar from '../common/ContentPublisherAvatar.vue'
import ContentCoverScrim from '../common/ContentCoverScrim.vue'
import { useCarouselSwipe } from '../../../composables/ui/useCarouselSwipe'
import { useCarouselAutoplay } from '../../../composables/ui/useCarouselAutoplay'
import ContentCardTags from '../common/ContentCardTags.vue'
import ContentCoverToolbar from '../common/ContentCoverToolbar.vue'
import { useElementWidth } from '../../../composables/ui/useElementWidth'

type CoverPosition = 'active' | 'previous' | 'next' | 'previous-outer' | 'next-outer' | 'hidden'

const props = withDefaults(defineProps<{ items: MusicTrackData[]; loading?: boolean }>(), { loading: false })
const { t } = useI18n()
const activeIndex = ref(0)
const hovered = ref(false)
const focused = ref(false)
const tagsOpen = ref(false)
const reducedMotion = useReducedMotion()
const stage = ref<HTMLElement | null>(null)
const stageWidth = useElementWidth(stage)
const wide = computed(() => stageWidth.value >= 640)
const coverTagsHost = ref<HTMLElement | null>(null)
const expandedTagsHost = ref<HTMLElement | null>(null)
const expandedTagsOutside = ref(false)
function setCoverTagsHost(element: Element | ComponentPublicInstance | null, index: number) {
  if (index === activeIndex.value) coverTagsHost.value = element instanceof HTMLElement ? element : null
}
// Move the whole toolbar together if expanded tags or the rising summary would
// push it outside the square artwork, retaining the user's focused control.
watch([tagsOpen, stageWidth, coverTagsHost], async ([open], _previous, onCleanup) => {
  let current = true
  onCleanup(() => { current = false })
  if (!open) { expandedTagsOutside.value = false; return }
  await nextTick()
  const host = coverTagsHost.value
  const cover = host?.closest('.music-feature-carousel__jacket')
  if (!current || !wide.value || expandedTagsOutside.value || !host || !cover) return
  function keepToolbarVisible() {
    if (!current || expandedTagsOutside.value || !host || !cover || host.getBoundingClientRect().top >= cover.getBoundingClientRect().top) return
    const focusedTag = document.activeElement instanceof HTMLElement && host.contains(document.activeElement) ? document.activeElement : null
    expandedTagsOutside.value = true
    void nextTick(() => focusedTag?.focus({ preventScroll: true }))
  }
  keepToolbarVisible()
  if (typeof ResizeObserver === 'undefined') return
  const observer = new ResizeObserver(keepToolbarVisible)
  observer.observe(host)
  const details = host.closest('.music-feature-carousel__cover-details')
  if (details) observer.observe(details)
  onCleanup(() => observer.disconnect())
}, { flush: 'post' })
const failedCovers = ref(new Set<string>())
function markCoverFailed(source: string) {
  failedCovers.value.add(source)
}
// 翻页期间封面尺寸在变，里面的标签/简介会跟着重排；这段时间先把内容隐去，落位后再淡入。
const turning = ref(false)
let turningTimer: ReturnType<typeof setTimeout> | null = null
function markTurning() {
  turning.value = true
  if (turningTimer) clearTimeout(turningTimer)
  turningTimer = setTimeout(() => { turning.value = false }, 420)
}
onBeforeUnmount(() => {
  if (turningTimer) clearTimeout(turningTimer)
})
const repositioning = ref<Record<string, CoverPosition>>({})
const wrapGeneration = ref<Record<string, number>>({})
const items = computed(() => props.items.slice(0, 5))
const active = computed(() => items.value[activeIndex.value] ?? null)
const { interacting, handlers: swipeHandlers } = useCarouselSwipe({ enabled: () => !props.loading && items.value.length > 1, onSwipe: move })
const { progress: autoplayProgress, reset: resetAutoplay } = useCarouselAutoplay({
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

function select(index: number) {
  if (props.loading || index < 0 || index >= items.value.length) return
  tagsOpen.value = false
  const offsets = { active: 0, previous: -1, next: 1, 'previous-outer': -2, 'next-outer': 2, hidden: 0 }
  const focusedCover = document.activeElement?.closest('[data-testid="music-carousel-slide"]')
  const previous = items.value.map((_, itemIndex) => position(itemIndex))
  if (index !== activeIndex.value) markTurning()
  activeIndex.value = index
  // 换位前保留原位置：先在原侧淡出，再在另一侧展开，反向切换也一样。
  repositioning.value = Object.fromEntries(items.value.flatMap((item, itemIndex) => (
    Math.abs(offsets[position(itemIndex)] - offsets[previous[itemIndex]!]) > items.value.length / 2
      ? [[item.id, previous[itemIndex]!]] : []
  )))
  for (const id of Object.keys(repositioning.value)) wrapGeneration.value[id] = (wrapGeneration.value[id] ?? 0) + 1
  if (focusedCover && stage.value?.contains(focusedCover)) {
    void nextTick(() => stage.value?.querySelector<HTMLAnchorElement>('[data-testid="music-carousel-cover-link"]')?.focus({ preventScroll: true }))
  }
  resetAutoplay()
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

watch(() => items.value.map(item => item.id), (ids, previous) => {
  const id = previous?.[activeIndex.value]
  activeIndex.value = Math.max(0, ids.indexOf(id ?? ''))
  repositioning.value = {}
  wrapGeneration.value = Object.fromEntries(ids.map(id => [id, wrapGeneration.value[id] ?? 0]))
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
    <div ref="expandedTagsHost" data-testid="music-carousel-expanded-tags-host" class="music-feature-carousel__expanded-tags-host" />
    <div ref="stage" v-bind="swipeHandlers" data-testid="music-carousel-stage" class="music-feature-carousel__stage ui-carousel-swipe">
      <template v-if="loading">
        <div v-for="state in ['previous-outer', 'previous', 'next', 'next-outer', 'active']" :key="state" class="music-feature-carousel__slide" :class="`is-${state}`" aria-hidden="true">
          <div class="music-feature-carousel__jacket ef-shimmer">
            <div v-if="state === 'active'" class="music-feature-carousel__cover-details">
              <div class="music-feature-carousel__cover-tags-host music-feature-carousel__cover-tags-skeleton">
                <ContentCoverToolbar class="music-feature-carousel__toolbar">
                  <div class="flex flex-wrap gap-1.5"><span v-for="tag in 3" :key="tag" class="ef-shimmer h-6 w-16 rounded-full" /></div>
                  <template #action><div class="music-feature-carousel__cover-action ui-carousel-action ef-shimmer h-10 w-32 rounded-full" /></template>
                </ContentCoverToolbar>
              </div>
            </div>
          </div>
        </div>
      </template>
      <template v-else>
        <div v-for="(item, index) in items" :key="`${item.id}:${wrapGeneration[item.id] ?? 0}`" class="music-feature-carousel__slide" :class="[`is-${position(index)}`, { 'is-repositioning': Boolean(repositioning[item.id]) }]" :data-cover-id="item.id" :data-wrap-from="repositioning[item.id]" :aria-hidden="position(index) === 'hidden'" :inert="position(index) === 'hidden'" data-testid="music-carousel-slide" :data-position="position(index)">
          <div class="music-feature-carousel__jacket">
            <img v-if="safeImageUrl(item.coverUrl) && !failedCovers.has(safeImageUrl(item.coverUrl))" v-image-failure="markCoverFailed" :src="safeImageUrl(item.coverUrl)" alt="" draggable="false" class="music-feature-carousel__image pointer-events-none h-full w-full object-cover" :loading="index === 0 ? 'eager' : 'lazy'" decoding="async">
            <ContentCoverPlaceholder v-else kind="music" :title="item.title" class="pointer-events-none" />
            <NuxtLink v-if="index === activeIndex" :to="`/music/${encodeURIComponent(item.id)}`" :aria-label="item.title" :aria-description="item.editorRecommendation?.trim() || undefined" data-testid="music-carousel-cover-link" class="music-feature-carousel__hit">
              <md-ripple />
            </NuxtLink>
            <button v-else type="button" class="music-feature-carousel__hit" :aria-label="t('musicCarousel.select', { title: item.title })" :aria-description="item.editorRecommendation?.trim() || undefined" @click="selectPreview(index)">
              <md-ripple />
            </button>
            <div v-if="index === activeIndex || item.editorRecommendation?.trim()" class="music-feature-carousel__cover-details" :class="{ 'has-summary': Boolean(item.editorRecommendation?.trim()) }">
              <div v-if="index === activeIndex" :ref="element => setCoverTagsHost(element, index)" data-testid="music-carousel-cover-tags-host" class="music-feature-carousel__cover-tags-host" />
              <div v-if="item.editorRecommendation?.trim()" data-testid="music-carousel-cover-summary" class="music-feature-carousel__cover-summary" aria-hidden="true">
                <ContentCoverScrim class="music-feature-carousel__cover-scrim" />
                <div class="music-feature-carousel__summary-content">
                  <div class="px-4 pt-2"><p class="line-clamp-2 text-xs leading-5">{{ item.editorRecommendation.trim() }}</p></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </template>
    </div>

    <div class="music-feature-carousel__caption" aria-live="polite" aria-atomic="true">
      <template v-if="loading">
        <div class="ef-shimmer mx-auto h-6 w-3/4 rounded" />
        <div class="music-feature-carousel__tags music-feature-carousel__caption-tags-skeleton" aria-hidden="true"><div class="flex justify-center gap-1.5"><span v-for="tag in 3" :key="tag" class="ef-shimmer h-6 w-16 rounded-full" /></div></div>
        <div class="music-feature-carousel__summary ef-shimmer mt-1 w-full rounded" />
        <div class="ef-shimmer mx-auto mt-1 h-6 w-1/3 rounded" />
      </template>
      <div v-else-if="active" :key="active.id" class="music-feature-carousel__caption-content">
        <NuxtLink :to="`/music/${encodeURIComponent(active.id)}`" data-testid="music-carousel-title-link" class="hover:text-[var(--md-sys-color-primary)] focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)]">
          <h2 data-testid="music-carousel-title" class="music-feature-carousel__title line-clamp-2 break-words text-base font-semibold leading-6">{{ active.title }}</h2>
        </NuxtLink>
        <Teleport :to="(expandedTagsOutside ? expandedTagsHost : coverTagsHost) ?? 'body'" :disabled="!wide || !coverTagsHost">
          <ContentCoverToolbar class="music-feature-carousel__toolbar">
            <div v-if="active.tags.length" data-carousel-swipe-ignore class="music-feature-carousel__tags" @keydown.stop @keydown.left.prevent @keydown.right.prevent>
              <ContentCardTags :tags="active.tags" :class="wide ? 'justify-start' : 'justify-center'" @open-change="tagsOpen = $event" />
            </div>
            <template #action>
              <ActionLink :to="`/music/${encodeURIComponent(active.id)}`" data-testid="music-carousel-listen" data-carousel-swipe-ignore class="music-feature-carousel__cover-action ui-carousel-action" icon="i-lucide-headphones">{{ t('musicCarousel.listen') }}</ActionLink>
            </template>
          </ContentCoverToolbar>
        </Teleport>
        <p v-if="active.editorRecommendation?.trim()" data-testid="music-carousel-summary" class="music-feature-carousel__summary mt-1 text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]">{{ active.editorRecommendation.trim() }}</p>
        <p data-testid="music-carousel-publisher" class="mt-1 flex min-w-0 items-center justify-center gap-1.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          <ContentPublisherAvatar :src="active.avatarUrl" loading="eager" />
          <span class="min-w-0 truncate">{{ active.author }}</span>
        </p>
      </div>
    </div>

    <div v-if="loading || items.length > 1" class="music-feature-carousel__controls ui-carousel-controls">
      <div v-if="loading" class="ef-shimmer h-10 w-72 max-w-full rounded-full" aria-hidden="true" />
      <CarouselPagination v-else :items="items.map(item => ({ id: item.id, label: t('musicCarousel.select', { title: item.title }) }))" :active-index="activeIndex" :progress="autoplayProgress" :label="t('musicCarousel.label')" item-test-id="music-carousel-dot" @select="select">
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
.music-feature-carousel__expanded-tags-host { width: 100%; max-width: 36rem; margin: 0 auto 0.5rem; padding-inline: 1rem; }
.music-feature-carousel__expanded-tags-host:empty { display: none; }

.music-feature-carousel__stage {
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
.music-feature-carousel__cover-details { position: absolute; z-index: 4; inset: auto 0 0; display: flex; flex-direction: column; padding: 1.5rem 0 1rem; color: var(--md-sys-color-on-surface); pointer-events: none; opacity: 1; transition: opacity 220ms var(--md-motion-emphasized); }
/* 翻页时封面在改尺寸，内部内容会跟着重排：这一瞬间先隐去（不做淡出，否则会看到重排后的样子），落位后再淡入 */
.music-feature-carousel[data-turning='true'] .music-feature-carousel__cover-details { opacity: 0; visibility: hidden; transition: none; }
.music-feature-carousel__cover-tags-host { min-width: 0; margin: 0 1rem 0.5rem; pointer-events: auto; }
.music-feature-carousel__cover-tags-host:empty,
.music-feature-carousel__cover-tags-skeleton { display: none; }
.music-feature-carousel__cover-tags-host .music-feature-carousel__tags { margin-top: 0; }
.music-feature-carousel__toolbar { margin-top: 0.5rem; }
.music-feature-carousel__toolbar .music-feature-carousel__tags,
.music-feature-carousel__cover-tags-host .music-feature-carousel__toolbar,
.music-feature-carousel__expanded-tags-host .music-feature-carousel__toolbar { margin-top: 0; }
.music-feature-carousel__cover-summary { position: relative; display: none; min-height: 0; grid-template-rows: 0fr; isolation: isolate; padding-bottom: 1rem; opacity: 0; transform: translateY(0.5rem); transition: grid-template-rows var(--ui-duration-standard) var(--md-motion-emphasized), transform var(--ui-duration-standard) var(--md-motion-emphasized), opacity var(--ui-duration-standard) var(--md-motion-emphasized); }
.music-feature-carousel__summary-content { min-height: 0; overflow: hidden; }
.music-feature-carousel__cover-scrim { --cover-scrim-mask: linear-gradient(180deg, transparent, black 0.5rem); z-index: -1; }
.music-feature-carousel__cover-summary p { overflow-wrap: anywhere; }
.music-feature-carousel__cover-action { max-width: 100%; pointer-events: auto; }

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
  min-height: 6rem;
  margin: 0.5rem auto 0;
  padding: 0 1rem;
  text-align: center;
}

.music-feature-carousel__controls {
  display: flex;
  align-items: center;
  justify-content: center;
  margin-top: 0.5rem;
}

.music-feature-carousel__caption-content {
  display: flex;
  min-width: 0;
  flex-direction: column;
  animation: music-caption-enter 300ms var(--md-motion-emphasized-decelerate);
}
.music-feature-carousel__tags { min-width: 0; margin-top: 0.5rem; }
.music-feature-carousel__title { -webkit-line-clamp: 1; }
.music-feature-carousel__summary { display: -webkit-box; height: 2.5rem; overflow: hidden; overflow-wrap: anywhere; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
p.music-feature-carousel__summary:empty { display: none; }

@keyframes music-caption-enter {
  from { opacity: 0; transform: translateY(0.375rem); }
  to { opacity: 1; transform: translateY(0); }
}

.music-feature-carousel button:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }

@container music-feature (min-width: 40rem) {
  .music-feature-carousel__caption .music-feature-carousel__toolbar { display: none; }
  .music-feature-carousel__cover-details { padding: 1.5rem 0 0; }
  .music-feature-carousel__cover-details:not(.has-summary) { padding-bottom: 1rem; }
  .music-feature-carousel__cover-summary { display: grid; }
  .music-feature-carousel__jacket:focus-within .music-feature-carousel__cover-summary { grid-template-rows: 1fr; opacity: 1; transform: translateY(0); }
  .music-feature-carousel__caption { min-height: 5rem; }
  .music-feature-carousel__caption-tags-skeleton { display: none; }
  .music-feature-carousel__cover-tags-skeleton { display: block; }
  .music-feature-carousel__tags { display: block; }
  .music-feature-carousel__title { -webkit-line-clamp: 2; }
  .music-feature-carousel__summary { display: none; }
  .music-feature-carousel__stage {
    --cover-size: clamp(16rem, min(29cqw, calc((100svh - 10rem) * 0.5)), 25rem);
  }

  .music-feature-carousel__slide.is-previous-outer,
  .music-feature-carousel__slide.is-next-outer { visibility: visible; }
}

@media (hover: hover) and (pointer: fine) {
  @container music-feature (min-width: 40rem) {
    .music-feature-carousel__jacket:hover .music-feature-carousel__cover-summary { grid-template-rows: 1fr; opacity: 1; transform: translateY(0); }
  }
}

@media (prefers-reduced-motion: reduce) {
  .music-feature-carousel__slide,
  .music-feature-carousel__jacket,
  .music-feature-carousel__jacket::after,
  .music-feature-carousel__cover-details,
  .music-feature-carousel__image { transition: none; }
  .music-feature-carousel__cover-summary { transition: none; }
  .music-feature-carousel__jacket:focus-within,
  .music-feature-carousel__jacket:hover,
  .music-feature-carousel__jacket:hover .music-feature-carousel__image { transform: none; }
  .music-feature-carousel__slide.is-repositioning,
  .music-feature-carousel__caption-content { animation: none; }
}
</style>
