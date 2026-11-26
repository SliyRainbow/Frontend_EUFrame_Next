<script setup lang="ts">
/** 游戏详情首屏使用投稿封面，游戏资料与封面共用卡片容器。 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import { safeImageUrl } from '../../../utils/safe-url'
import { hasGameInfo, type GameInfoSummary } from '../../../features/content/presentation/content-game-info'
import ImageLightbox from '../common/ImageLightbox.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import GameInfoFacts from './GameInfoFacts.vue'

const props = withDefaults(defineProps<{
  url?: string
  title: string
  loading?: boolean
  info?: GameInfoSummary
}>(), {
  url: '', loading: false,
  info: () => ({ platforms: [], versions: [], developer: '', engine: '', releaseDate: '' })
})
const { t } = useI18n()
const source = computed(() => safeImageUrl(props.url))
const failed = ref(false)
const previewOpen = ref(false)
const showInfo = computed(() => hasGameInfo(props.info))
const previewImages = computed(() => [{ id: 'cover', src: source.value, alt: props.title }])

function openPreview() {
  if (source.value && !failed.value) previewOpen.value = true
}

function keydown(event: KeyboardEvent) {
  if ((event.target as Element).closest('button, a, input')) return
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    openPreview()
  }
}

function imageError(event: Event) {
  if ((event.target as HTMLImageElement).getAttribute('src') !== source.value) return
  failed.value = true
  previewOpen.value = false
}

watch(source, () => {
  failed.value = false
  previewOpen.value = false
})
</script>

<template>
  <section
    v-if="loading || source || showInfo"
    data-testid="game-detail-hero"
    class="game-detail-hero md3-card md3-card--integrated"
    :aria-label="t('game.detail.cover.title')"
  >
    <div v-if="loading" data-testid="game-detail-cover-skeleton" class="game-detail-hero__frame ef-shimmer" aria-hidden="true" />
    <div
      v-else-if="source && !failed"
      data-testid="game-detail-cover-frame"
      class="game-detail-hero__frame game-detail-hero__viewer relative isolate overflow-hidden bg-black"
      tabindex="0"
      :aria-label="t('game.detail.cover.viewer', { title })"
      @keydown="keydown"
    >
      <img
        :key="source"
        data-testid="game-detail-cover"
        :src="source"
        :alt="title"
        class="size-full cursor-zoom-in object-cover [object-position:50%_24%]"
        fetchpriority="high"
        @error="imageError"
        @click="openPreview"
      >
      <button
        type="button"
        data-testid="game-detail-cover-expand"
        class="game-detail-hero__preview absolute right-3 top-3"
        :aria-label="t('game.detail.cover.expand')"
        @click="openPreview"
      >
        <UIcon name="i-lucide-maximize-2" class="size-4" aria-hidden="true" /><md-ripple />
      </button>
    </div>
    <LoadErrorState v-else-if="source && failed" compact :message="t('game.detail.cover.loadFailed')" retry-test-id="game-detail-cover-retry" @retry="failed = false" />

    <div v-if="loading || showInfo" data-testid="game-detail-hero-info" class="game-detail-hero__info">
      <GameInfoFacts :info="info" variant="card" :loading="loading" />
    </div>

    <ImageLightbox
      v-if="previewOpen"
      data-testid="game-detail-cover-preview"
      :title="title"
      :images="previewImages"
      :index="0"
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
.game-detail-hero__viewer img {
  transition: transform var(--ui-duration-enter) var(--md-motion-emphasized-decelerate);
}
.game-detail-hero__viewer:focus-visible { outline: 2px solid var(--md-sys-color-primary); outline-offset: -2px; }
.game-detail-hero__info { padding-top: 0.5rem; }
.game-detail-hero__info:only-child { padding-top: 0; }
.game-detail-hero__info:only-child :deep(.game-info--card) {
  border-radius: calc(var(--ef-card-radius-xl) - 0.5rem);
}
.game-detail-hero__preview {
  display: grid;
  width: 2.5rem;
  height: 2.5rem;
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
.game-detail-hero__preview:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
@media (hover: hover) and (pointer: fine) {
  .game-detail-hero__preview { opacity: 0; }
  .game-detail-hero__viewer:hover img { transform: scale(1.012); }
  .game-detail-hero__viewer:hover .game-detail-hero__preview,
  .game-detail-hero__viewer:focus-within .game-detail-hero__preview { opacity: 1; }
}
@container (max-width: 30rem) {
  .game-detail-hero { padding: 0.375rem; }
  .game-detail-hero__frame {
    border-radius: calc(var(--ef-card-radius-xl) - 0.375rem) calc(var(--ef-card-radius-xl) - 0.375rem) var(--md-sys-shape-medium) var(--md-sys-shape-medium);
  }
  .game-detail-hero__info { padding-top: 0.375rem; }
  .game-detail-hero__info:only-child { padding-top: 0; }
  .game-detail-hero__info:only-child :deep(.game-info--card) {
    border-radius: calc(var(--ef-card-radius-xl) - 0.375rem);
  }
}
@media (prefers-reduced-motion: reduce) {
  .game-detail-hero__viewer img,
  .game-detail-hero__preview { transition: none; }
}
</style>
