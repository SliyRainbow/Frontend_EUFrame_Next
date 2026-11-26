<script setup lang="ts">
/**
 * 音乐详情页（以及审核台预览）内嵌播放器：承载专辑封面、曲目署名、同步歌词、波形进度条与选集列表。
 *
 * 采用无描边 `surface-container-low` 柔和底座叠加低饱和封面氛围柔光，控制舱与播放列表使用内嵌浅层托盘分层。
 * 当全局播放器正在播放其他作品时，当前卡片保持在首曲待播态（进度归零且禁用拖拽与切歌），仅在点击播放后接管队列。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import type { AudioPlayerController } from '../../../composables/content/useAudioPlayer'
import type { MusicPlayableItem } from '../../../features/content/model/music-detail'
import type { MusicLyricsSource } from '../../../types/music'
import { selectedOf } from '../../../utils/control-value'
import { parsePlaybackTime } from '../../../utils/playback-time'
import { safeImageUrl } from '../../../utils/safe-url'
import EmptyState from '../../ui/EmptyState.vue'
import MusicCoverArt from './MusicCoverArt.vue'
import MusicLyricsPanel from './MusicLyricsPanel.vue'
import MusicPlayerControls from './MusicPlayerControls.vue'
import MusicTrackQueue from './MusicTrackQueue.vue'

const props = withDefaults(defineProps<{
  /** 作品标题：曲目未单独命名时作为回退标题，同时用作封面替代文本。 */
  title: string
  artist: string
  album: string
  coverUrl: string
  tracks: MusicPlayableItem[]
  lyricsSource?: MusicLyricsSource | null
  player: AudioPlayerController
  loading?: boolean
  /** 详情页接入全局播放器时提供全屏沉浸模式入口。 */
  expandable?: boolean
}>(), { lyricsSource: null, loading: false, expandable: false })

const emit = defineEmits<{ (e: 'expand'): void }>()
const { t } = useI18n()
const queueOpen = ref(false)

const safeCover = computed(() => safeImageUrl(props.coverUrl))
const ambientStyle = computed(() => (safeCover.value
  ? { '--music-ambient-image': `url(${JSON.stringify(safeCover.value)})` }
  : undefined))
const playingHere = computed(() => props.tracks.some(track => track.id === props.player.activeId.value))
const currentTrack = computed(() => (playingHere.value ? props.player.activeTrack.value : null) ?? props.tracks[0] ?? null)
const currentIndex = computed(() => (playingHere.value ? props.player.activeIndex.value : 0))
const currentTime = computed(() => (playingHere.value ? props.player.currentTime.value : 0))
const duration = computed(() => (playingHere.value && props.player.duration.value > 0 ? props.player.duration.value : parsePlaybackTime(currentTrack.value?.duration ?? '')))
const playing = computed(() => playingHere.value && props.player.playing.value)
const trackTitle = computed(() => currentTrack.value?.title || props.title)
const subtitle = computed(() => [props.artist, props.album]
  .map(part => part.trim())
  .filter((part, index, parts) => part && part !== props.title.trim() && part !== trackTitle.value && parts.indexOf(part) === index)
  .join(' · '))
const position = computed(() => (props.tracks.length > 1 ? t('music.player.trackPosition', { current: currentIndex.value + 1, total: props.tracks.length }) : ''))
const failed = computed(() => playingHere.value && Boolean(props.player.error.value))
const hasLyrics = computed(() => Boolean(props.lyricsSource) && props.tracks.length > 0)

watch(() => props.tracks.length, length => { if (length < 2) queueOpen.value = false })
</script>

<template>
  <!-- eslint-disable vue/no-deprecated-slot-attribute -->
  <section data-testid="music-player" class="music-player" :style="ambientStyle" :aria-label="t('music.player.region')">
    <div v-if="safeCover && !loading" class="music-player__ambient" aria-hidden="true" />

    <div v-if="loading" data-testid="music-player-skeleton" class="music-player__body" aria-hidden="true">
      <div class="music-player__cover ef-shimmer aspect-square" />
      <div class="music-player__info space-y-3 py-1">
        <div class="h-6 w-2/3 rounded-lg ef-shimmer" />
        <div class="h-4 w-1/3 rounded-lg ef-shimmer" />
      </div>
      <div class="music-player__controls h-24 rounded-[var(--md-sys-shape-large)] ef-shimmer" />
    </div>

    <template v-else>
      <div class="music-player__body" :class="{ 'has-lyrics': hasLyrics }">
        <MusicCoverArt :url="coverUrl" :alt="title" class="music-player__cover" />
        <div class="music-player__info">
          <div class="min-w-0 flex-1">
            <span v-if="position" data-testid="music-track-position" class="music-player__badge tabular-nums">{{ position }}</span>
            <h2 data-testid="music-current-title" class="line-clamp-2 text-lg font-bold leading-snug sm:text-xl">{{ trackTitle }}</h2>
            <p v-if="subtitle" data-testid="music-track-subtitle" class="mt-1 truncate text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ subtitle }}</p>
            <EmptyState v-if="!tracks.length" data-testid="music-player-empty" compact icon="i-lucide-music-2" :message="t('music.source.none')" />
            <p v-if="failed" data-testid="music-player-error" role="alert" class="mt-2 text-sm text-[var(--md-sys-color-error)]">{{ t('music.player.error') }}</p>
          </div>
          <md-icon-button
            v-if="expandable && tracks.length"
            data-testid="music-player-expand"
            :aria-label="t('music.player.openFull')"
            :title="t('music.player.openFull')"
            @click="emit('expand')"
          >
            <UIcon name="i-lucide-maximize-2" class="size-[1.125rem]" />
          </md-icon-button>
        </div>
        <div v-if="hasLyrics" class="music-player__lyrics">
          <MusicLyricsPanel
            :track-id="currentTrack?.id ?? ''"
            :source="lyricsSource"
            :current-time="currentTime"
            @seek="seconds => { if (playingHere) player.seek(seconds) }"
          />
        </div>
        <MusicPlayerControls
          v-if="tracks.length"
          class="music-player__controls bg-[color-mix(in_srgb,var(--md-sys-color-surface-container-lowest)_74%,transparent)] dark:bg-[color-mix(in_srgb,var(--md-sys-color-surface-container-high)_64%,transparent)]"
          :player="player"
          :current-time="currentTime"
          :duration="duration"
          :playing="playing"
          :seekable="playingHere"
          :track-count="playingHere ? tracks.length : 1"
        >
          <template v-if="tracks.length > 1" #end>
            <md-icon-button
              data-testid="music-queue-toggle"
              toggle
              :selected="queueOpen"
              :aria-label="t('music.player.expandQueue')"
              :aria-label-selected="t('music.player.collapseQueue')"
              aria-controls="music-player-queue"
              @change="queueOpen = selectedOf($event)"
            >
              <UIcon name="i-mdi-playlist-music-outline" />
            </md-icon-button>
          </template>
        </MusicPlayerControls>
      </div>
      <Transition name="music-queue">
        <div v-if="queueOpen && tracks.length > 1" id="music-player-queue" class="music-player__queue">
          <div class="music-player__queue-inner bg-[color-mix(in_srgb,var(--md-sys-color-surface-container-lowest)_74%,transparent)] dark:bg-[color-mix(in_srgb,var(--md-sys-color-surface-container-high)_64%,transparent)]">
            <MusicTrackQueue :tracks="tracks" :active-id="currentTrack?.id ?? ''" :playing="playing" :label="t('music.player.queue')" @select="player.selectTrack" />
          </div>
        </div>
      </Transition>
    </template>
  </section>
</template>

<style scoped>
.music-player {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  container-type: inline-size;
  border-radius: var(--md-sys-shape-extra-large, 28px);
  background: var(--md-sys-color-surface-container-low);
  color: var(--md-sys-color-on-surface);
  padding: 0.875rem;
}
.music-player__ambient {
  position: absolute;
  inset: -24%;
  z-index: -1;
  background-image: var(--music-ambient-image);
  background-position: 20% 30%;
  background-size: cover;
  filter: blur(48px) saturate(1.35);
  opacity: 0.2;
  pointer-events: none;
  mask-image: radial-gradient(ellipse 85% 85% at 24% 28%, #000 10%, rgb(0 0 0 / 0.45) 58%, transparent 100%);
}
.music-player__body {
  display: grid;
  grid-template-columns: 5.5rem minmax(0, 1fr);
  grid-template-areas: "cover info" "controls controls";
  align-items: center;
  gap: 0.75rem 1rem;
}
.music-player__body.has-lyrics {
  align-items: start;
  grid-template-areas: "cover info" "lyrics lyrics" "controls controls";
}
.music-player__cover {
  grid-area: cover;
  width: 100%;
  border-radius: var(--md-sys-shape-large, 16px);
  box-shadow: 0 8px 24px -6px rgb(0 0 0 / 0.22);
}
.music-player md-icon-button:not(:defined) {
  display: inline-grid;
  width: 2.5rem;
  height: 2.5rem;
  place-items: center;
}
.music-player__info {
  grid-area: info;
  display: flex;
  align-items: flex-start;
  gap: 0.375rem;
  min-width: 0;
}
.music-player__badge {
  display: inline-flex;
  align-items: center;
  margin-bottom: 0.375rem;
  border-radius: var(--md-sys-shape-full);
  background: var(--md-sys-color-secondary-container);
  padding: 0.125rem 0.5rem;
  color: var(--md-sys-color-on-secondary-container);
  font-size: 0.6875rem;
  line-height: 1rem;
  font-weight: 600;
}
.music-player__lyrics {
  grid-area: lyrics;
  height: 10.25rem;
  max-height: 10.25rem;
  min-height: 0;
  overflow: hidden;
  border-top: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 34%, transparent);
  padding: 0.125rem 0;
}
.music-player__controls {
  grid-area: controls;
  border-radius: calc(var(--md-sys-shape-extra-large, 28px) - 0.5rem);
  padding: 0.375rem 0.5rem 0.5rem;
}
/* 使用网格轨道过渡，使播放列表的展开高度与内容高度平滑对齐。 */
.music-player__queue {
  display: grid;
  grid-template-rows: 1fr;
  margin-top: 0.625rem;
  transition:
    grid-template-rows 280ms var(--md-motion-emphasized),
    opacity 200ms ease;
}
.music-player__queue-inner {
  min-height: 0;
  max-height: 20rem;
  overflow-y: auto;
  overscroll-behavior: contain;
  border-radius: calc(var(--md-sys-shape-extra-large, 28px) - 0.5rem);
  padding: 0.375rem;
}
.music-queue-enter-from,
.music-queue-leave-to {
  grid-template-rows: 0fr;
  opacity: 0;
}
@media (prefers-reduced-motion: reduce) {
  .music-player__queue { transition: none; }
}
@container (min-width: 32rem) {
  .music-player { padding: 1.125rem; }
  .music-player__body {
    grid-template-columns: 7.25rem minmax(0, 1fr);
    grid-template-areas: "cover info" "controls controls";
    gap: 0.875rem 1.25rem;
  }
  .music-player__body.has-lyrics {
    grid-template-columns: 13.5rem minmax(0, 1fr);
    grid-template-rows: auto 1fr auto;
    grid-template-areas: "cover info" "cover lyrics" "controls controls";
    align-items: start;
    gap: 0.5rem 1.5rem;
  }
  .music-player__body.has-lyrics .music-player__cover {
    align-self: center;
  }
  .music-player__cover {
    border-radius: 1.25rem;
    box-shadow: 0 12px 30px -8px rgb(0 0 0 / 0.24);
  }
  .music-player__body.has-lyrics .music-player__info { padding-top: 0.125rem; }
  .music-player__lyrics { height: 10.5rem; max-height: 10.5rem; padding: 0; }
  .music-player__controls { margin-top: 0.375rem; padding: 0.375rem 0.75rem 0.625rem; }
}
</style>
