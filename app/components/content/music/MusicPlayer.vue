<script setup lang="ts">
/**
 * 音乐详情页与审核预览内嵌播放器组件。
 *
 * 承载专辑封面、曲目元信息、同步歌词、波形进度控制栏及可折叠选集列表。
 * 视觉层次采用受控封面氛围柔光（`ambient`）叠加半透明磨砂控制托盘（`controls` / `queue`），
 * 同时去除封面悬浮投影与按钮发光阴影，兼顾通透呼吸感与全站扁平设计语言。
 * 当全局播放器正在播放其他作品时，当前组件保持首曲待播态，仅在用户触发播放后接管全局队列。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import type { AudioPlayerController } from '../../../composables/music/useAudioPlayer'
import type { MusicPlayableItem } from '../../../features/content/model/musicDetail'
import type { MusicLyricsSource } from '../../../types/music'
import { selectedOf } from '../../../utils/controlValue'
import { parsePlaybackTime } from '../../../utils/playbackTime'
import { safeImageUrl } from '../../../utils/safeUrl'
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
  /** 专辑或单曲发行日期（YYYY-MM-DD），内嵌展示于播放器署名元信息行。 */
  releaseDate?: string
  coverUrl: string
  tracks: MusicPlayableItem[]
  lyricsSource?: MusicLyricsSource | null
  player: AudioPlayerController
  loading?: boolean
  /** 是否显示打开全屏沉浸播放层的入口按钮。 */
  expandable?: boolean
}>(), { releaseDate: '', lyricsSource: null, loading: false, expandable: false })

const emit = defineEmits<{ (e: 'expand'): void }>()
const { t } = useI18n()
const queueOpen = ref(false)

const playingHere = computed(() => props.tracks.some(track => track.id === props.player.activeId.value))
const currentTrack = computed(() => (playingHere.value ? props.player.activeTrack.value : null) ?? props.tracks[0] ?? null)
const activeCoverUrl = computed(() => currentTrack.value?.coverUrl?.trim() || props.coverUrl)
const activeArtist = computed(() => currentTrack.value?.artist?.trim() || props.artist)
const safeCover = computed(() => safeImageUrl(activeCoverUrl.value))
const ambientStyle = computed(() => (safeCover.value
  ? { '--music-ambient-image': `url(${JSON.stringify(safeCover.value)})` }
  : undefined))
const currentIndex = computed(() => (playingHere.value ? props.player.activeIndex.value : 0))
const currentTime = computed(() => (playingHere.value ? props.player.currentTime.value : 0))
const duration = computed(() => (playingHere.value && props.player.duration.value > 0
  ? props.player.duration.value
  : parsePlaybackTime(currentTrack.value?.duration ?? '')))
const playing = computed(() => playingHere.value && props.player.playing.value)
const trackTitle = computed(() => currentTrack.value?.title || props.title)
const subtitle = computed(() => {
  const credits = [activeArtist.value, props.album]
    .map(part => part.trim())
    .filter((part, index, parts) => part && part !== props.title.trim() && part !== trackTitle.value && parts.indexOf(part) === index)
  const rawReleaseDate = props.releaseDate.trim()
  if (rawReleaseDate) {
    credits.push(credits.length ? rawReleaseDate : t('music.player.releasedOn', { date: rawReleaseDate }))
  }
  return credits.join(' · ')
})
const position = computed(() => (props.tracks.length > 1
  ? t('music.player.trackPosition', { current: currentIndex.value + 1, total: props.tracks.length })
  : ''))
const failed = computed(() => playingHere.value && Boolean(props.player.error.value))
const hasPlayableTracks = computed(() => props.tracks.length > 0)
const hasLyricsSource = computed(() => Boolean(props.lyricsSource))

watch(() => props.tracks.length, length => {
  if (length < 2) queueOpen.value = false
})
</script>

<template>
  <!-- eslint-disable vue/no-deprecated-slot-attribute -->
  <section
    data-testid="music-player"
    class="music-player dark:[--music-ambient-opacity:0.28] dark:[--music-tray-bg:color-mix(in_srgb,var(--md-sys-color-surface-container-high)_62%,transparent)]"
    :style="ambientStyle"
    :aria-label="t('music.player.region')"
  >
    <div v-if="safeCover && !loading" class="music-player__ambient" aria-hidden="true" />

    <div v-if="loading" data-testid="music-player-skeleton" class="music-player__body" aria-hidden="true">
      <div class="music-player__cover ef-shimmer aspect-square" />
      <div class="music-player__info space-y-3 py-1">
        <div class="h-6 w-2/3 rounded-lg ef-shimmer" />
        <div class="h-4 w-1/3 rounded-lg ef-shimmer" />
      </div>
      <div class="music-player__controls h-20 rounded-[var(--md-sys-shape-large)] ef-shimmer" />
    </div>

    <template v-else>
      <div class="music-player__body" :class="{ 'has-stage': hasPlayableTracks }">
        <MusicCoverArt :url="activeCoverUrl" :alt="trackTitle" class="music-player__cover" />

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

        <div v-if="hasPlayableTracks" class="music-player__lyrics" :class="{ 'is-instrumental': !hasLyricsSource }">
          <MusicLyricsPanel
            :track-id="currentTrack?.id ?? ''"
            :source="lyricsSource"
            :current-time="currentTime"
            @seek="seconds => { if (playingHere) player.seek(seconds) }"
          />
        </div>

        <MusicPlayerControls
          v-if="tracks.length"
          class="music-player__controls"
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
              class="music-player__queue-toggle"
              :class="{ 'is-on': queueOpen }"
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
          <div class="music-player__queue-clip">
            <div class="music-player__queue-pad">
              <div class="music-player__queue-inner">
                <MusicTrackQueue
                  :tracks="tracks"
                  :active-id="currentTrack?.id ?? ''"
                  :label="t('music.player.queue')"
                  @select="player.selectTrack"
                />
              </div>
            </div>
          </div>
        </div>
      </Transition>
    </template>
  </section>
</template>

<style scoped>
.music-player {
  --music-ambient-opacity: 0.22;
  --music-tray-bg: color-mix(in srgb, var(--md-sys-color-surface-container-lowest) 74%, transparent);
  position: relative;
  isolation: isolate;
  overflow: hidden;
  container-type: inline-size;
  border-radius: var(--md-sys-shape-extra-large, 28px);
  border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 34%, transparent);
  background: var(--md-sys-color-surface-container-low);
  color: var(--md-sys-color-on-surface);
  padding: 0.875rem;
}

.music-player__ambient {
  position: absolute;
  inset: -22%;
  z-index: -1;
  background-image: var(--music-ambient-image);
  background-position: 22% 28%;
  background-size: cover;
  filter: blur(52px) saturate(1.3);
  opacity: var(--music-ambient-opacity);
  pointer-events: none;
  mask-image: radial-gradient(ellipse 88% 88% at 24% 28%, #000 12%, rgb(0 0 0 / 0.48) 58%, transparent 100%);
}

.music-player__body {
  display: grid;
  grid-template-columns: 5.5rem minmax(0, 1fr);
  grid-template-areas: "cover info" "controls controls";
  align-items: center;
  gap: 0.75rem 1rem;
}

.music-player__body.has-stage {
  align-items: start;
  grid-template-areas: "cover info" "lyrics lyrics" "controls controls";
  row-gap: 0.9375rem;
}

.music-player__cover {
  grid-area: cover;
  width: 100%;
  border-radius: 0.875rem;
  outline: 1px solid color-mix(in srgb, var(--md-sys-color-on-surface) 10%, transparent);
  outline-offset: -1px;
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
  /* 窄容器单列堆叠态下歌词跨越整卡宽度，默认居中排版以消除右侧大片留白；无硬描边，靠呼吸留白与视口渐隐承接上方元信息 */
  --music-lyrics-align: center;
  --music-lyrics-margin-inline: auto;
  --music-lyrics-scroller-offset: 0px;
  --music-lyrics-scroller-pad-end: 0px;
  --music-lyrics-origin: center center;
  grid-area: lyrics;
  height: 9.25rem;
  max-height: 9.25rem;
  min-height: 0;
  overflow: hidden;
}

.music-player__lyrics.is-instrumental {
  height: 3rem;
  max-height: 3rem;
}

.music-player__controls {
  grid-area: controls;
  border-radius: 1.25rem;
  border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 22%, transparent);
  background: var(--music-tray-bg);
  backdrop-filter: blur(16px);
  padding: 0.375rem 0.75rem 0.5rem;
}

.music-player__queue-toggle {
  border-radius: var(--md-sys-shape-full);
  transition: background-color 160ms var(--md-motion-emphasized);
}

.music-player__queue-toggle.is-on {
  background: var(--md-sys-color-secondary-container);
  --md-icon-button-icon-color: var(--md-sys-color-on-secondary-container);
  --md-icon-button-hover-icon-color: var(--md-sys-color-on-secondary-container);
  --md-icon-button-focus-icon-color: var(--md-sys-color-on-secondary-container);
  --md-icon-button-pressed-icon-color: var(--md-sys-color-on-secondary-container);
  --md-icon-button-selected-icon-color: var(--md-sys-color-on-secondary-container);
  --md-icon-button-selected-hover-icon-color: var(--md-sys-color-on-secondary-container);
  --md-icon-button-selected-focus-icon-color: var(--md-sys-color-on-secondary-container);
  --md-icon-button-selected-pressed-icon-color: var(--md-sys-color-on-secondary-container);
}

/*
 * 三层手风琴折叠结构：
 * - 外层 `.music-player__queue` 执行 `0fr <-> 1fr` 网格轨道插值；
 * - 中层 `.music-player__queue-clip` 纯做零边距裁剪（无内边距与描边），保证收起终点精确归零而不产生卸载跳变；
 * - 内层 `.music-player__queue-inner` 独立保持真实高度与 `max-height: 18rem`，避免展开途中因轨道高度小于内容而闪现临时滚动条。
 */
.music-player__queue {
  display: grid;
  grid-template-rows: 1fr;
  transition:
    grid-template-rows 240ms cubic-bezier(0.22, 1, 0.36, 1),
    opacity 180ms ease;
}

.music-player__queue-clip {
  min-height: 0;
  overflow: hidden;
}

.music-player__queue-pad {
  padding-top: 0.75rem;
}

.music-player__queue-inner {
  max-height: 18rem;
  overflow-y: auto;
  overscroll-behavior: contain;
  border-radius: 1.25rem;
  border: 1px solid color-mix(in srgb, var(--md-sys-color-outline-variant) 22%, transparent);
  background: var(--music-tray-bg);
  backdrop-filter: blur(16px);
  padding: 0.5rem;
}

.music-player__queue-inner::-webkit-scrollbar {
  width: 6px;
}

.music-player__queue-inner::-webkit-scrollbar-button {
  display: none;
  width: 0;
  height: 0;
}

.music-player__queue-inner::-webkit-scrollbar-track {
  background: transparent;
}

.music-player__queue-inner::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: color-mix(in srgb, var(--md-sys-color-on-surface-variant) 28%, transparent);
}

@supports not selector(::-webkit-scrollbar) {
  .music-player__queue-inner {
    scrollbar-width: thin;
    scrollbar-color: color-mix(in srgb, var(--md-sys-color-on-surface-variant) 28%, transparent) transparent;
  }
}

.music-queue-enter-from,
.music-queue-leave-to {
  grid-template-rows: 0fr;
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .music-player__queue,
  .music-player__queue-toggle {
    transition: none;
  }
}

@container (min-width: 34rem) {
  .music-player {
    padding: 1.125rem;
  }

  .music-player__body {
    grid-template-columns: 6.75rem minmax(0, 1fr);
    grid-template-areas: "cover info" "controls controls";
    gap: 0.875rem 1.25rem;
  }

  .music-player__body.has-stage {
    grid-template-columns: 12.5rem minmax(0, 1fr);
    grid-template-rows: auto 1fr auto;
    grid-template-areas: "cover info" "cover lyrics" "controls controls";
    align-items: start;
    gap: 0.9375rem 1.5rem;
  }

  .music-player__cover {
    border-radius: 1.125rem;
  }

  .music-player__body.has-stage .music-player__cover {
    align-self: center;
  }

  .music-player__lyrics,
  .music-player__lyrics.is-instrumental {
    /* 宽容器进入左封面右信息双栏布局后，歌词切回左对齐以与上方曲目标题共用起始轴线 */
    --music-lyrics-align: start;
    --music-lyrics-margin-inline: 0;
    --music-lyrics-scroller-offset: -0.5rem;
    --music-lyrics-scroller-pad-end: 0.5rem;
    --music-lyrics-origin: left center;
    height: 8.75rem;
    max-height: 8.75rem;
    padding: 0;
  }

  .music-player__controls {
    padding: 0.375rem 0.875rem 0.625rem;
  }
}
</style>
