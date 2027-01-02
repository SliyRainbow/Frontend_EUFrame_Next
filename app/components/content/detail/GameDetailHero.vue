<script setup lang="ts">
/**
 * 游戏详情一体化首屏卡片（Steam / Epic 风格多模态舞台 + 缩略图胶片轨 + 游戏信息铭牌）：
 * 1. 仅有一张封面且无额外宣传素材时，退化为纯净的单图 Hero，保持与骨架屏完全一致的几何轮廓；
 * 2. 含试玩视频或多张实机截图时，展示 16:9 主舞台与下方横向缩略图轨；截图保持静止浏览不自动乱跳，
 *    切换条目时自动暂停视频，点击任意截图可在全屏灯箱中连续检视全部图片。
 */
import { computed, defineAsyncComponent, nextTick, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { useReducedMotion } from '../../../composables/ui/useReducedMotion'
import { useTablist } from '../../../composables/ui/useTablist'
import { safeImageUrl } from '../../../utils/safeUrl'
import type { GameShowcaseItemView } from '../../../features/content/model/gameDetail'
import { hasGameInfo, type GameInfoSummary } from '../../../features/content/presentation/gameInfo'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import GameInfoFacts from './GameInfoFacts.vue'

const ImageLightbox = defineAsyncComponent(() => import('../common/ImageLightbox.vue'))
const ShowcaseVideoPlayer = defineAsyncComponent(() => import('../../media/ShowcaseVideoPlayer.vue'))

const props = withDefaults(defineProps<{
  url?: string
  media?: GameShowcaseItemView[]
  title: string
  loading?: boolean
  info?: GameInfoSummary
}>(), {
  url: '',
  media: () => [],
  loading: false,
  info: () => ({ platforms: [], versions: [], developer: '', engine: '', releaseDate: '' })
})

const { t } = useI18n()
const reducedMotion = useReducedMotion()
const fallbackCoverUrl = computed(() => safeImageUrl(props.url))

const items = computed<GameShowcaseItemView[]>(() => {
  if (props.media.length) return props.media
  if (!fallbackCoverUrl.value) return []
  return [{
    id: 'cover',
    assetId: 'cover',
    kind: 'image',
    url: fallbackCoverUrl.value,
    mimeType: 'image/jpeg',
    label: '',
    width: null,
    height: null,
    durationMs: null,
    isCover: true
  }]
})

const hasStage = computed(() => items.value.length > 0)
const hasCarousel = computed(() => items.value.length >= 2)
const showInfo = computed(() => hasGameInfo(props.info))

const activeIndex = ref(0)
const failedIds = ref(new Set<string>())
const thumbFailedIds = ref(new Set<string>())
const previewOpen = ref(false)
const lightboxIndex = ref(0)
const filmstripRef = ref<HTMLElement | null>(null)

let swipeStart: { x: number, y: number } | null = null

const activeItem = computed(() => items.value[activeIndex.value] ?? items.value[0] ?? null)
const activeFailed = computed(() => Boolean(activeItem.value && failedIds.value.has(activeItem.value.id)))

const imageItems = computed(() => items.value.filter(item => item.kind === 'image'))
const videoCount = computed(() => items.value.filter(item => item.kind === 'video').length)
const previewImages = computed(() => imageItems.value.map(item => ({
  id: item.id,
  src: item.url,
  alt: item.label || props.title
})))

function videoOrderOf(index: number): number {
  let order = 0
  for (let i = 0; i <= index && i < items.value.length; i++) {
    if (items.value[i]?.kind === 'video') order++
  }
  return Math.max(1, order)
}

function videoShortTitle(item: GameShowcaseItemView, index: number): string {
  if (item.label) return item.label
  return videoCount.value > 1
    ? t('game.detail.showcase.videoThumb', { index: videoOrderOf(index) })
    : t('creator.game.showcase.videoBadge')
}

function scrollThumbIntoStrip(index: number) {
  const strip = filmstripRef.value
  if (!strip) return
  const button = strip.querySelector<HTMLElement>(`[data-showcase-thumb="${index}"]`)
  if (!button) return
  const targetLeft = button.offsetLeft - (strip.clientWidth - button.offsetWidth) / 2
  strip.scrollTo({
    left: Math.max(0, targetLeft),
    behavior: reducedMotion.value ? 'auto' : 'smooth'
  })
}

function selectSlide(index: number) {
  const total = items.value.length
  if (!total) return
  const normalized = ((index % total) + total) % total
  if (normalized === activeIndex.value) return
  activeIndex.value = normalized
  void nextTick(() => scrollThumbIntoStrip(normalized))
}

function stepSlide(delta: -1 | 1) {
  selectSlide(activeIndex.value + delta)
}

const {
  tablistAttrs: filmstripTablistAttrs,
  tabAttrs: filmstripTabAttrs,
  panelAttrs: filmstripPanelAttrs,
  onKeydown: onFilmstripKeydown
} = useTablist<number>({
  keys: () => items.value.map((_, index) => index),
  activeKey: activeIndex,
  onSelect: selectSlide,
  tablistRef: filmstripRef,
  isPanelMounted: index => hasCarousel.value && index === activeIndex.value
})

function openPreview() {
  const current = activeItem.value
  if (!current || current.kind !== 'image' || activeFailed.value || !previewImages.value.length) return
  const imgIdx = imageItems.value.findIndex(item => item.id === current.id)
  lightboxIndex.value = imgIdx >= 0 ? imgIdx : 0
  previewOpen.value = true
}

function onLightboxSelect(nextImgIdx: number) {
  lightboxIndex.value = nextImgIdx
  const picked = imageItems.value[nextImgIdx]
  if (!picked) return
  const mainIdx = items.value.findIndex(item => item.id === picked.id)
  if (mainIdx >= 0) activeIndex.value = mainIdx
}

function keydown(event: KeyboardEvent) {
  if ((event.target as Element).closest('button, a, input, video')) return
  if (hasCarousel.value && event.key === 'ArrowLeft') {
    event.preventDefault()
    stepSlide(-1)
    return
  }
  if (hasCarousel.value && event.key === 'ArrowRight') {
    event.preventDefault()
    stepSlide(1)
    return
  }
  if (activeItem.value?.kind === 'image' && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault()
    openPreview()
  }
}

function onTouchStart(event: TouchEvent) {
  if (!hasCarousel.value || event.touches.length !== 1) {
    swipeStart = null
    return
  }
  const touch = event.touches[0]!
  swipeStart = { x: touch.clientX, y: touch.clientY }
}

function onTouchEnd(event: TouchEvent) {
  if (!swipeStart || !hasCarousel.value || event.changedTouches.length !== 1) return
  const touch = event.changedTouches[0]!
  const dx = touch.clientX - swipeStart.x
  const dy = touch.clientY - swipeStart.y
  swipeStart = null
  if (Math.abs(dx) >= 44 && Math.abs(dx) > Math.abs(dy) * 1.35) {
    stepSlide(dx < 0 ? 1 : -1)
  }
}

function imageError(item: GameShowcaseItemView, event: Event) {
  if ((event.target as HTMLImageElement).getAttribute('src') !== item.url) return
  const next = new Set(failedIds.value)
  next.add(item.id)
  failedIds.value = next
  previewOpen.value = false
}

function retryActiveImage() {
  const current = activeItem.value
  if (!current) return
  const next = new Set(failedIds.value)
  next.delete(current.id)
  failedIds.value = next
  const nextThumb = new Set(thumbFailedIds.value)
  nextThumb.delete(current.id)
  thumbFailedIds.value = nextThumb
}

function markThumbFailed(id: string) {
  const next = new Set(thumbFailedIds.value)
  next.add(id)
  thumbFailedIds.value = next
}

function thumbLabel(item: GameShowcaseItemView, index: number): string {
  if (item.label) return item.label
  return item.kind === 'video'
    ? t('game.detail.showcase.videoThumb', { index: videoOrderOf(index) })
    : t('game.detail.showcase.imageThumb', { index: index + 1 - videoCount.value })
}

watch(
  () => items.value.map(item => `${item.id}:${item.url}`).join('|'),
  () => {
    activeIndex.value = 0
    failedIds.value = new Set()
    thumbFailedIds.value = new Set()
    previewOpen.value = false
  }
)
</script>

<template>
  <section
    v-if="loading || hasStage || showInfo"
    data-testid="game-detail-hero"
    class="game-detail-hero md3-card md3-card--integrated"
    :aria-label="hasCarousel ? t('game.detail.showcase.title') : t('game.detail.cover.title')"
  >
    <div v-if="loading" data-testid="game-detail-cover-skeleton" class="game-detail-hero__frame ef-shimmer" aria-hidden="true" />

    <template v-else-if="activeItem">
      <LoadErrorState
        v-if="activeItem.kind === 'image' && activeFailed && !hasCarousel"
        compact
        :pending="loading"
        :message="t('game.detail.cover.loadFailed')"
        retry-test-id="game-detail-cover-retry"
        @retry="retryActiveImage"
      />

      <div
        v-else
        v-bind="hasCarousel ? filmstripPanelAttrs() : undefined"
        data-testid="game-detail-cover-frame"
        class="game-detail-hero__frame game-detail-hero__viewer relative isolate overflow-hidden bg-black"
        :tabindex="activeItem.kind === 'image' || hasCarousel ? 0 : -1"
        :aria-label="hasCarousel ? undefined : t('game.detail.cover.viewer', { title })"
        @keydown="keydown"
        @touchstart.passive="onTouchStart"
        @touchend.passive="onTouchEnd"
      >
        <ShowcaseVideoPlayer
          v-if="activeItem.kind === 'video'"
          :key="activeItem.id"
          :src="activeItem.url"
          :poster="activeItem.posterUrl"
          :title="activeItem.label || title"
          test-id-prefix="game-showcase-video"
          active
        />

        <div
          v-else-if="activeFailed"
          class="flex size-full items-center justify-center bg-[var(--md-sys-color-surface-container-highest)] p-4"
        >
          <LoadErrorState
            compact
            :pending="loading"
            :message="t('game.detail.cover.loadFailed')"
            retry-test-id="game-detail-cover-retry"
            @retry="retryActiveImage"
          />
        </div>

        <template v-else>
          <img
            :key="activeItem.url"
            data-testid="game-detail-cover"
            :src="activeItem.url"
            :alt="activeItem.label || title"
            class="size-full cursor-zoom-in object-cover"
            :class="activeItem.isCover ? '[object-position:50%_24%]' : 'object-center'"
            :fetchpriority="activeIndex === 0 ? 'high' : 'auto'"
            @error="imageError(activeItem, $event)"
            @click="openPreview"
          >

          <button
            type="button"
            data-testid="game-detail-cover-expand"
            class="game-detail-hero__preview absolute right-3 top-3 z-10"
            :aria-label="hasCarousel ? t('game.detail.showcase.expand') : t('game.detail.cover.expand')"
            @click="openPreview"
          >
            <UIcon name="i-lucide-maximize-2" class="size-4" aria-hidden="true" /><md-ripple />
          </button>

          <p
            v-if="hasCarousel && activeItem.label"
            data-testid="game-showcase-caption"
            class="pointer-events-none absolute bottom-3 left-3 z-10 max-w-[min(80%,32rem)] truncate rounded-full bg-black/60 px-3 py-1 text-xs font-medium text-white backdrop-blur-md"
          >
            {{ activeItem.label }}
          </p>
        </template>

        <template v-if="hasCarousel">
          <div class="pointer-events-none absolute left-3 top-3 z-10 flex max-w-[calc(100%-5rem)] items-center gap-1.5">
            <span
              data-testid="game-showcase-counter"
              class="shrink-0 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold tabular-nums text-white backdrop-blur-md"
            >
              {{ activeIndex + 1 }} / {{ items.length }}
            </span>
            <span
              v-if="activeItem.kind === 'video' && (activeItem.label || videoCount > 1)"
              data-testid="game-showcase-video-title"
              class="inline-flex min-w-0 items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-md"
            >
              <UIcon name="i-lucide-clapperboard" class="size-3.5 shrink-0 text-white/85" aria-hidden="true" />
              <span class="truncate">{{ videoShortTitle(activeItem, activeIndex) }}</span>
            </span>
          </div>

          <button
            type="button"
            data-testid="game-showcase-prev"
            class="game-detail-hero__nav left-3"
            :aria-label="t('game.detail.showcase.previous')"
            @click.stop="stepSlide(-1)"
          >
            <UIcon name="i-lucide-chevron-left" class="size-5" aria-hidden="true" /><md-ripple />
          </button>

          <button
            type="button"
            data-testid="game-showcase-next"
            class="game-detail-hero__nav right-3"
            :aria-label="t('game.detail.showcase.next')"
            @click.stop="stepSlide(1)"
          >
            <UIcon name="i-lucide-chevron-right" class="size-5" aria-hidden="true" /><md-ripple />
          </button>
        </template>
      </div>

      <div
        v-if="hasCarousel"
        ref="filmstripRef"
        v-bind="filmstripTablistAttrs"
        data-testid="game-showcase-filmstrip"
        :aria-label="t('game.detail.showcase.filmstrip')"
        class="game-detail-hero__filmstrip"
        @keydown="onFilmstripKeydown"
      >
        <button
          v-for="(item, index) in items"
          :key="item.id"
          type="button"
          v-bind="filmstripTabAttrs(index)"
          :data-showcase-thumb="index"
          :data-testid="`game-showcase-thumb-${index}`"
          :aria-label="thumbLabel(item, index)"
          class="game-detail-hero__thumb"
          :class="{ 'game-detail-hero__thumb--active': index === activeIndex }"
          @click="selectSlide(index)"
        >
          <template v-if="item.kind === 'video'">
            <span class="absolute inset-0 bg-[#14121d]" aria-hidden="true">
              <img
                v-if="item.posterUrl && !thumbFailedIds.has(item.id)"
                :src="item.posterUrl"
                alt=""
                loading="lazy"
                decoding="async"
                draggable="false"
                class="size-full scale-110 object-cover opacity-30 blur-[2px]"
                @error="markThumbFailed(item.id)"
              >
            </span>
            <span
              class="pointer-events-none absolute top-1 left-1 z-10 inline-flex items-center gap-1 rounded bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white/95 backdrop-blur-xs"
              aria-hidden="true"
            >
              <UIcon name="i-lucide-film" class="size-2.5" />
              <span v-if="videoCount > 1" class="tabular-nums">P{{ videoOrderOf(index) }}</span>
              <span v-else>{{ t('creator.game.showcase.videoBadge') }}</span>
            </span>
            <span class="game-detail-hero__thumb-play" aria-hidden="true">
              <UIcon name="i-lucide-play" class="ml-0.5 size-3 fill-current" />
            </span>
            <span
              class="pointer-events-none absolute inset-x-0 bottom-0 z-10 truncate bg-gradient-to-t from-black/90 via-black/60 to-transparent px-1.5 pt-2 pb-1 text-left text-[10px] font-medium leading-3.5 text-white/95"
              aria-hidden="true"
            >
              {{ videoShortTitle(item, index) }}
            </span>
          </template>
          <img
            v-else-if="!thumbFailedIds.has(item.id)"
            :src="item.url"
            alt=""
            loading="lazy"
            decoding="async"
            draggable="false"
            class="size-full object-cover"
            @error="markThumbFailed(item.id)"
          >
          <span v-else class="grid size-full place-items-center text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true">
            <UIcon name="i-lucide-image-off" class="size-4 opacity-65" />
          </span>
        </button>
      </div>
    </template>

    <div v-if="loading || showInfo" data-testid="game-detail-hero-info" class="game-detail-hero__info">
      <GameInfoFacts :info="info" variant="card" :loading="loading" />
    </div>

    <ImageLightbox
      v-if="previewOpen && previewImages.length"
      data-testid="game-detail-cover-preview"
      :title="title"
      :images="previewImages"
      :index="lightboxIndex"
      @select="onLightboxSelect"
      @close="previewOpen = false"
    />
  </section>
</template>

<style scoped>
.game-detail-hero {
  overflow: hidden;
  padding: 0.5rem;
  border-radius: var(--ef-card-radius-xl);
  background: var(--md-sys-color-surface-container-low);
  color: var(--md-sys-color-on-surface);
  container-type: inline-size;
}
.game-detail-hero__frame {
  width: 100%;
  aspect-ratio: 16 / 9;
  max-height: min(36rem, 70dvh);
  border-radius: calc(var(--ef-card-radius-xl) - 0.5rem) calc(var(--ef-card-radius-xl) - 0.5rem) var(--md-sys-shape-medium) var(--md-sys-shape-medium);
}
.game-detail-hero__viewer > img {
  transition: transform var(--ui-duration-enter) var(--md-motion-emphasized-decelerate);
}
.game-detail-hero__viewer:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: -2px; }
.game-detail-hero__info { padding-top: 0.5rem; }
.game-detail-hero__info:only-child { padding-top: 0; }
.game-detail-hero__info:only-child :deep(.game-info--card) {
  border-radius: calc(var(--ef-card-radius-xl) - 0.5rem);
}

.game-detail-hero__filmstrip {
  display: flex;
  gap: 0.5rem;
  overflow-x: auto;
  padding: 0.5rem 0.25rem 0.25rem;
}

.game-detail-hero__thumb {
  position: relative;
  flex: 0 0 6.75rem;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-radius: var(--md-sys-shape-small, 0.5rem);
  background: var(--md-sys-color-surface-container-highest);
  opacity: 0.62;
  cursor: pointer;
  outline: 2px solid transparent;
  outline-offset: 1px;
  transition: opacity var(--ui-duration-fast) var(--md-motion-emphasized), outline-color var(--ui-duration-fast) var(--md-motion-emphasized), transform var(--ui-duration-fast) var(--md-motion-emphasized);
}
.game-detail-hero__thumb:hover {
  opacity: 0.92;
}
.game-detail-hero__thumb--active {
  opacity: 1;
  outline-color: var(--md-sys-color-primary);
}
.game-detail-hero__thumb:focus-visible {
  opacity: 1;
  outline-color: var(--md-sys-color-primary);
}
.game-detail-hero__thumb-play {
  position: absolute;
  inset: 0 0 0.5rem;
  margin: auto;
  display: grid;
  width: 1.5rem;
  height: 1.5rem;
  place-items: center;
  border: 1px solid rgb(255 255 255 / 0.28);
  border-radius: 9999px;
  background: rgb(0 0 0 / 0.62);
  color: #fff;
  backdrop-filter: blur(6px);
  pointer-events: none;
}

.game-detail-hero__preview,
.game-detail-hero__nav {
  display: grid;
  place-items: center;
  overflow: hidden;
  border: 1px solid rgb(255 255 255 / 0.2);
  border-radius: var(--md-sys-shape-full);
  background: rgb(0 0 0 / 0.55);
  color: #fff;
  backdrop-filter: blur(12px);
  cursor: pointer;
  transition: opacity var(--ui-duration-fast) var(--md-motion-emphasized), background-color var(--ui-duration-fast) var(--md-motion-emphasized);
  --md-ripple-hover-color: #fff;
  --md-ripple-pressed-color: #fff;
}
.game-detail-hero__preview {
  width: 2.5rem;
  height: 2.5rem;
}
.game-detail-hero__nav {
  position: absolute;
  top: 50%;
  z-index: 10;
  width: 2.5rem;
  height: 2.5rem;
  transform: translateY(-50%);
}
.game-detail-hero__preview:hover,
.game-detail-hero__nav:hover {
  background: rgb(0 0 0 / 0.72);
}
.game-detail-hero__preview:focus-visible,
.game-detail-hero__nav:focus-visible {
  outline: 2px solid #fff;
  outline-offset: 2px;
}

@media (hover: hover) and (pointer: fine) {
  .game-detail-hero__preview,
  .game-detail-hero__nav { opacity: 0; }
  .game-detail-hero__viewer:hover > img { transform: scale(1.012); }
  .game-detail-hero__viewer:hover .game-detail-hero__preview,
  .game-detail-hero__viewer:focus-within .game-detail-hero__preview,
  .game-detail-hero__viewer:hover .game-detail-hero__nav,
  .game-detail-hero__viewer:focus-within .game-detail-hero__nav { opacity: 1; }
}

@container (max-width: 30rem) {
  .game-detail-hero { padding: 0.375rem; }
  .game-detail-hero__frame {
    border-radius: calc(var(--ef-card-radius-xl) - 0.375rem) calc(var(--ef-card-radius-xl) - 0.375rem) var(--md-sys-shape-medium) var(--md-sys-shape-medium);
  }
  .game-detail-hero__filmstrip {
    gap: 0.375rem;
    padding: 0.375rem 0.25rem 0.25rem;
  }
  .game-detail-hero__thumb {
    flex-basis: 5.25rem;
  }
  .game-detail-hero__nav {
    width: 2.125rem;
    height: 2.125rem;
  }
  .game-detail-hero__info { padding-top: 0.375rem; }
  .game-detail-hero__info:only-child { padding-top: 0; }
  .game-detail-hero__info:only-child :deep(.game-info--card) {
    border-radius: calc(var(--ef-card-radius-xl) - 0.375rem);
  }
}

@media (prefers-reduced-motion: reduce) {
  .game-detail-hero__viewer > img,
  .game-detail-hero__preview,
  .game-detail-hero__nav,
  .game-detail-hero__thumb { transition: none; }
}
</style>
