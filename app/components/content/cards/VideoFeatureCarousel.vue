<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from '#imports'
import type { VideoCardData } from '../../../types/content'
import { safeImageUrl } from '../../../composables/ui/useSafeUrl'
import ContentCoverPlaceholder from '../common/ContentCoverPlaceholder.vue'
import '../../../assets/css/video-hero-layout.css'

const props = withDefaults(defineProps<{ items: VideoCardData[]; loading?: boolean }>(), { loading: false })
const activeIndex = defineModel<number>('activeIndex', { default: 0 })
const { t } = useI18n()
const slides = computed(() => props.items.slice(0, 5))
const active = computed(() => slides.value[activeIndex.value])
const detailHref = computed(() => `/video/${encodeURIComponent(active.value?.id ?? '')}`)
const hovered = ref(false)
const focused = ref(false)
const reducedMotion = ref(false)
const pageHidden = ref(false)
const direction = ref(1)
const failedCovers = ref(new Set<string>())
let timer: ReturnType<typeof setInterval> | undefined
let motionQuery: MediaQueryList | undefined
let mounted = false

function stopRotation() {
  if (timer) clearInterval(timer)
  timer = undefined
}

function startRotation() {
  stopRotation()
  if (!mounted || props.loading || slides.value.length < 2 || hovered.value || focused.value || reducedMotion.value || pageHidden.value) return
  timer = setInterval(() => move(1), 5000)
}

function select(index: number, travel?: -1 | 1) {
  if (index < 0 || index >= slides.value.length) return
  const distance = (index - activeIndex.value + slides.value.length) % slides.value.length
  if (distance) direction.value = travel ?? (distance <= slides.value.length / 2 ? 1 : -1)
  activeIndex.value = index
  startRotation()
}

function move(travel: -1 | 1) {
  if (slides.value.length > 1) select((activeIndex.value + travel + slides.value.length) % slides.value.length, travel)
}

function onFocusOut(event: FocusEvent) {
  if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node | null)) focused.value = false
}

function hasCover(item: VideoCardData) {
  const url = safeImageUrl(item.coverUrl)
  return Boolean(url && !failedCovers.value.has(url))
}

function onCoverError(event: Event) {
  // 离场图片也可能稍后报错，按实际 URL 记录，避免误伤刚切换的封面。
  failedCovers.value.add((event.target as HTMLImageElement).getAttribute('src') ?? '')
}

function syncEnvironment() {
  reducedMotion.value = Boolean(motionQuery?.matches)
  pageHidden.value = document.hidden
  startRotation()
}

watch([hovered, focused, () => props.loading], startRotation)
watch(() => slides.value.map(item => item.id), (ids, previous) => {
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
    :data-testid="loading ? 'video-hero-skeleton-carousel' : 'video-hero-carousel'"
    class="video-hero-layout__carousel video-feature-carousel"
    :style="{ '--video-hero-direction': direction }"
    :aria-label="t('videoCarousel.label')"
    :aria-roledescription="t('videoCarousel.carousel')"
    :aria-busy="loading"
    @mouseenter="hovered = true"
    @mouseleave="hovered = false"
    @focusin="focused = true"
    @focusout="onFocusOut"
    @keydown.left.prevent="move(-1)"
    @keydown.right.prevent="move(1)"
  >
    <div :data-testid="loading ? 'video-hero-skeleton-frame' : 'video-hero-frame'" class="video-hero-layout__frame video-feature-carousel__frame">
      <div v-if="loading" class="video-feature-carousel__visual ef-shimmer" />
      <template v-else-if="active">
        <!-- 保留图片节点以提前加载后续封面，切换时不等待图片重新请求。 -->
        <Transition v-for="(item, index) in slides" :key="item.id" name="video-cover" :css="!reducedMotion">
          <div v-show="index === activeIndex" class="video-feature-carousel__visual" aria-hidden="true">
            <img
              v-if="hasCover(item)"
              :data-testid="index === activeIndex ? 'video-hero-cover' : undefined"
              class="video-feature-carousel__image absolute inset-0 h-full w-full object-cover"
              :src="safeImageUrl(item.coverUrl)"
              alt=""
              draggable="false"
              decoding="async"
              @error="onCoverError"
            >
            <div v-else :data-testid="index === activeIndex ? 'video-hero-empty-cover' : undefined">
              <ContentCoverPlaceholder kind="video" :title="item.title" />
            </div>
          </div>
        </Transition>
        <NuxtLink :to="detailHref" :aria-label="active.title" data-testid="video-hero-link" class="video-feature-carousel__hit">
          <span class="video-feature-carousel__play text-sm font-medium" aria-hidden="true">
            <UIcon name="i-lucide-play" class="size-4 shrink-0" />
            {{ t('videoCarousel.watch') }}
          </span>
          <span v-if="active.duration" data-testid="video-hero-duration" class="video-feature-carousel__duration text-xs font-medium tabular-nums" aria-hidden="true">{{ active.duration }}</span>
          <md-ripple />
        </NuxtLink>
      </template>
    </div>

    <div class="video-hero-layout__caption">
      <template v-if="loading">
        <div class="flex items-center justify-between" aria-hidden="true">
          <div class="ef-shimmer h-4 w-24 rounded" />
          <div class="ef-shimmer h-4 w-12 rounded" />
        </div>
        <div class="ef-shimmer h-12 rounded-[var(--md-sys-shape-large)]" aria-hidden="true" />
        <div class="ef-shimmer h-4 w-1/2 rounded" aria-hidden="true" />
        <div class="video-feature-carousel__controls" aria-hidden="true">
          <div class="ef-shimmer h-10 w-32 rounded-full" />
          <div class="ef-shimmer h-10 w-20 rounded-full" />
        </div>
      </template>
      <template v-else-if="active">
        <div class="flex items-center justify-between gap-3 text-xs">
          <p class="flex min-w-0 items-center gap-1.5 font-semibold text-[var(--md-sys-color-primary)]">
            <UIcon name="i-lucide-clapperboard" class="size-4 shrink-0" />
            <span class="truncate">{{ t('videoCarousel.featured') }}</span>
          </p>
          <span data-testid="video-hero-position" class="shrink-0 tabular-nums text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true">{{ String(activeIndex + 1).padStart(2, '0') }} / {{ String(slides.length).padStart(2, '0') }}</span>
        </div>
        <div aria-live="polite" aria-atomic="true">
          <NuxtLink :to="detailHref" class="video-feature-carousel__title-link">
            <h2 data-testid="video-hero-title" class="line-clamp-2 h-12 break-words text-base font-semibold leading-6"><span :key="active.id" class="video-feature-carousel__text">{{ active.title }}</span></h2>
          </NuxtLink>
        </div>
        <div :key="`meta-${active.id}`" class="video-feature-carousel__meta video-feature-carousel__text text-xs text-[var(--md-sys-color-on-surface-variant)]">
          <span class="inline-flex min-w-0 items-center gap-1.5"><UIcon name="i-lucide-user-round" class="size-3.5 shrink-0" /><span class="truncate">{{ active.uploader }}</span></span>
          <span class="inline-flex shrink-0 items-center gap-1.5"><UIcon name="i-lucide-eye" class="size-3.5 shrink-0" /><span class="tabular-nums">{{ active.plays }}</span></span>
        </div>
        <div class="video-feature-carousel__controls">
          <template v-if="slides.length > 1">
            <div class="video-feature-carousel__indicators" role="group" :aria-label="t('videoCarousel.selectLabel')">
              <button
                v-for="(item, index) in slides"
                :key="item.id"
                type="button"
                :data-testid="`video-hero-indicator-${index}`"
                :data-active="index === activeIndex"
                :aria-pressed="index === activeIndex"
                :aria-label="t('videoCarousel.select', { title: item.title })"
                class="video-feature-carousel__indicator"
                @click="select(index)"
              ><span /><md-ripple /></button>
            </div>
            <div class="flex shrink-0 gap-1">
              <button type="button" data-testid="video-hero-previous" class="video-feature-carousel__arrow" :aria-label="t('videoCarousel.previous')" @click="move(-1)"><UIcon name="i-lucide-chevron-left" class="size-5" /><md-ripple /></button>
              <button type="button" data-testid="video-hero-next" class="video-feature-carousel__arrow" :aria-label="t('videoCarousel.next')" @click="move(1)"><UIcon name="i-lucide-chevron-right" class="size-5" /><md-ripple /></button>
            </div>
          </template>
          <NuxtLink v-else :to="detailHref" class="video-feature-carousel__watch text-sm font-medium">{{ t('videoCarousel.watch') }}<UIcon name="i-lucide-arrow-right" class="size-4" /><md-ripple /></NuxtLink>
        </div>
      </template>
    </div>
  </section>
</template>

<style scoped>
.video-feature-carousel {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
  border-radius: var(--md-sys-shape-extra-large);
  background: var(--md-sys-color-surface-container-low);
  color: var(--md-sys-color-on-surface);
}

.video-feature-carousel__frame {
  position: relative;
  flex-shrink: 0;
  overflow: hidden;
  isolation: isolate;
  background: var(--ef-content-card-media);
}

.video-feature-carousel__visual,
.video-feature-carousel__hit { position: absolute; inset: 0; border-radius: inherit; }
.video-feature-carousel__visual { pointer-events: none; }
.video-feature-carousel__hit { z-index: 2; }
.video-feature-carousel__image { transition: transform 450ms var(--md-motion-emphasized); }

.video-feature-carousel__play,
.video-feature-carousel__duration {
  position: absolute;
  bottom: 0.75rem;
  display: inline-flex;
  align-items: center;
  border-radius: var(--md-sys-shape-full);
}

.video-feature-carousel__play {
  left: 0.75rem;
  min-height: 2.5rem;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  background: var(--md-sys-color-primary-container);
  color: var(--md-sys-color-on-primary-container);
  transition: background-color 200ms ease, color 200ms ease;
}

.video-feature-carousel__duration {
  right: 0.75rem;
  min-height: 2rem;
  padding: 0.25rem 0.75rem;
  background: var(--md-sys-color-surface-container);
  color: var(--md-sys-color-on-surface);
}

.video-feature-carousel__title-link { display: block; transition: color 200ms ease; }
.video-feature-carousel__title-link:hover { color: var(--md-sys-color-primary); }
.video-feature-carousel__text { display: block; animation: video-text-enter 350ms var(--md-motion-emphasized-decelerate); }
.video-feature-carousel__meta { display: flex; min-width: 0; align-items: center; justify-content: space-between; gap: 0.75rem; }
.video-feature-carousel__controls { display: flex; min-width: 0; min-height: 2.5rem; align-items: center; justify-content: space-between; gap: 0.5rem; }
.video-feature-carousel__indicators { display: flex; min-width: 0; }
.video-feature-carousel__indicator { position: relative; display: grid; width: 2rem; height: 2.5rem; place-items: center; border-radius: var(--md-sys-shape-full); cursor: pointer; }
.video-feature-carousel__indicator > span { width: 0.375rem; height: 0.375rem; border-radius: var(--md-sys-shape-full); background: var(--md-sys-color-outline); transition: width 400ms var(--md-motion-emphasized), background-color 200ms ease; }
.video-feature-carousel__indicator[aria-pressed="true"] > span { width: 1.5rem; background: var(--md-sys-color-primary); }
.video-feature-carousel__arrow,
.video-feature-carousel__watch { position: relative; display: inline-flex; min-height: 2.5rem; flex-shrink: 0; align-items: center; justify-content: center; border-radius: var(--md-sys-shape-full); cursor: pointer; }
.video-feature-carousel__arrow { width: 2.5rem; background: var(--md-sys-color-secondary-container); color: var(--md-sys-color-on-secondary-container); transition: background-color 200ms ease; }
.video-feature-carousel__arrow:hover { background: var(--md-sys-color-primary-container); }
.video-feature-carousel__watch { gap: 0.5rem; padding: 0.5rem 1rem; background: var(--md-sys-color-primary); color: var(--md-sys-color-on-primary); }
.video-feature-carousel__indicator:focus-visible,
.video-feature-carousel__arrow:focus-visible,
.video-feature-carousel__watch:focus-visible,
.video-feature-carousel__title-link:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: 2px; }
.video-feature-carousel__hit:focus-visible { outline: 3px solid var(--md-sys-color-primary); outline-offset: -3px; }

@media (hover: hover) and (pointer: fine) {
  .video-feature-carousel__frame:hover .video-feature-carousel__image,
  .video-feature-carousel__frame:focus-within .video-feature-carousel__image { transform: scale(1.02); }
  .video-feature-carousel__hit:hover .video-feature-carousel__play { background: var(--md-sys-color-primary); color: var(--md-sys-color-on-primary); }
}

.video-cover-enter-active,
.video-cover-leave-active { transition: opacity 450ms var(--md-motion-emphasized-decelerate), transform 600ms var(--md-motion-emphasized); }
.video-cover-enter-active { z-index: 1; }
.video-cover-enter-from { opacity: 0; transform: translateX(calc(var(--video-hero-direction) * 1.5rem)) scale(1.025); }
.video-cover-leave-to { opacity: 0; transform: translateX(calc(var(--video-hero-direction) * -1rem)) scale(1.01); }

@keyframes video-text-enter {
  from { opacity: 0.35; transform: translateY(0.375rem); }
  to { opacity: 1; transform: translateY(0); }
}

@media (prefers-reduced-motion: reduce) {
  .video-feature-carousel__image,
  .video-feature-carousel__play,
  .video-feature-carousel__title-link,
  .video-feature-carousel__indicator > span,
  .video-feature-carousel__arrow,
  .video-cover-enter-active,
  .video-cover-leave-active { transition: none; }
  .video-feature-carousel__text { animation: none; }
  .video-cover-enter-from,
  .video-cover-leave-to,
  .video-feature-carousel__frame:hover .video-feature-carousel__image,
  .video-feature-carousel__frame:focus-within .video-feature-carousel__image { transform: none; }
}
</style>
