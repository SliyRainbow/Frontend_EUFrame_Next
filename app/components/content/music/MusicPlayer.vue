<script setup lang="ts">
/**
 * 音乐详情页（以及审核台预览）里的播放器：专辑封面、正在放的曲目、同步歌词、进度与按钮、专辑的播放列表。
 * 用站点的 Material 配色，跟着用户主题走。
 *
 * player 可以是全站播放器（详情页：换页继续放），也可以是审核台自己的；全站播放器放着别的作品时，
 * 这里显示本作品的第一首、进度归零，点播放才换过来（由详情页包一层 player 处理）；在那之前不能拖进度、切上下首，
 * 免得动到另一首。
 * 歌手、专辑没填就不显示；专辑名与作品标题相同（老站迁来的都是）也不重复写。
 * 排法看播放器自己的宽度：窄时封面缩成小图、按钮在下面；宽了以后没有歌词就把进度和按钮放到封面右侧，
 * 有歌词则歌词在封面右侧、按钮在下面通栏。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from '#imports'
import type { AudioPlayerController } from '../../../composables/content/useAudioPlayer'
import type { MusicPlayableItem } from '../../../features/content/model/music-detail'
import type { MusicLyricsSource } from '../../../types/music'
import { selectedOf } from '../../../utils/control-value'
import { parsePlaybackTime } from '../../../utils/music-time'
import MusicCoverArt from './MusicCoverArt.vue'
import MusicLyricsPanel from './MusicLyricsPanel.vue'
import MusicPlayerControls from './MusicPlayerControls.vue'
import MusicTrackQueue from './MusicTrackQueue.vue'

const props = withDefaults(defineProps<{
  /** 作品标题：曲目没有名字时用它，也是封面的替代文字 */
  title: string
  artist: string
  album: string
  coverUrl: string
  tracks: MusicPlayableItem[]
  lyricsSource?: MusicLyricsSource | null
  player: AudioPlayerController
  loading?: boolean
  /** 显示「全屏播放」按钮（详情页接全站播放器时） */
  expandable?: boolean
}>(), { lyricsSource: null, loading: false, expandable: false })

const emit = defineEmits<{ (e: 'expand'): void }>()
const { t } = useI18n()
const queueOpen = ref(false)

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
  <section data-testid="music-player" class="music-player" :aria-label="t('music.player.region')">
    <div v-if="loading" data-testid="music-player-skeleton" class="music-player__body" aria-hidden="true">
      <div class="music-player__cover animate-pulse bg-[var(--md-sys-color-surface-container-highest)]" />
      <div class="music-player__info space-y-3 pt-2">
        <div class="h-6 w-2/3 animate-pulse rounded bg-[var(--md-sys-color-surface-container-highest)]" />
        <div class="h-4 w-1/3 animate-pulse rounded bg-[var(--md-sys-color-surface-container-highest)]" />
      </div>
    </div>

    <template v-else>
      <div class="music-player__body" :class="{ 'has-lyrics': hasLyrics }">
        <MusicCoverArt :url="coverUrl" :alt="title" class="music-player__cover" />
        <div class="music-player__info">
          <div class="min-w-0 flex-1">
            <p v-if="position" data-testid="music-track-position" class="text-xs font-medium tabular-nums text-[var(--md-sys-color-on-surface-variant)]">{{ position }}</p>
            <h2 data-testid="music-current-title" class="line-clamp-2 text-lg font-bold leading-snug sm:text-xl">{{ trackTitle }}</h2>
            <p v-if="subtitle" data-testid="music-track-subtitle" class="mt-0.5 truncate text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ subtitle }}</p>
            <p v-if="!tracks.length" data-testid="music-player-empty" class="mt-3 text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('music.source.none') }}</p>
            <p v-if="failed" data-testid="music-player-error" role="alert" class="mt-2 text-sm text-[var(--md-sys-color-error)]">{{ t('music.player.error') }}</p>
          </div>
          <md-icon-button
            v-if="expandable && tracks.length"
            data-testid="music-player-expand"
            :aria-label="t('music.player.openFull')"
            :title="t('music.player.openFull')"
            @click="emit('expand')"
          >
            <UIcon name="i-mdi-arrow-expand" />
          </md-icon-button>
        </div>
        <MusicLyricsPanel
          v-if="hasLyrics"
          class="music-player__lyrics"
          :track-id="currentTrack?.id ?? ''"
          :source="lyricsSource"
          :current-time="currentTime"
          @seek="seconds => { if (playingHere) player.seek(seconds) }"
        />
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
          <div class="music-player__queue-inner">
            <MusicTrackQueue :tracks="tracks" :active-id="currentTrack?.id ?? ''" :playing="playing" :label="t('music.player.queue')" @select="player.selectTrack" />
          </div>
        </div>
      </Transition>
    </template>
  </section>
</template>

<style scoped>
.music-player {
  container-type: inline-size;
  border-radius: var(--md-sys-shape-extra-large, 28px);
  background: var(--md-sys-color-surface-container);
  color: var(--md-sys-color-on-surface);
  padding: 1rem;
}
.music-player__body {
  display: grid;
  grid-template-columns: 5.5rem minmax(0, 1fr);
  grid-template-areas: "cover info" "controls controls";
  align-items: start;
  gap: 0.75rem 1rem;
}
.music-player__body.has-lyrics { grid-template-areas: "cover info" "lyrics lyrics" "controls controls"; }
.music-player__cover { grid-area: cover; border-radius: var(--md-sys-shape-medium, 12px); }
.music-player__info { grid-area: info; display: flex; align-items: flex-start; gap: 0.25rem; min-width: 0; padding-top: 0.25rem; }
.music-player__lyrics { grid-area: lyrics; height: 8.5rem; }
.music-player__controls { grid-area: controls; }
/*
 * 播放列表展开/收起：用 grid-template-rows 的 0fr ↔ 1fr 过渡，高度跟着内容自己长。
 * 换 max-height 的话，上限 20rem 远大于两首歌的实际高度，动画会在前 40% 就走完、
 * 剩下的时间什么都不动，看起来像"卡住"。
 */
.music-player__queue {
  display: grid;
  grid-template-rows: 1fr;
  margin-top: 0.5rem;
  transition:
    grid-template-rows 280ms var(--md-motion-emphasized),
    opacity 200ms ease;
}
/* 滚动条留在内层：外层负责收展，内层负责上限，两个职责不混 */
.music-player__queue-inner {
  min-height: 0;
  max-height: 20rem;
  overflow-y: auto;
  overscroll-behavior: contain;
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
  .music-player { padding: 1.25rem; }
  .music-player__body { grid-template-columns: 11rem minmax(0, 1fr); grid-template-areas: "cover info" "cover controls"; column-gap: 1.5rem; }
  .music-player__body:not(.has-lyrics) .music-player__controls { align-self: end; }
  .music-player__body.has-lyrics { grid-template-areas: "cover info" "cover lyrics" "controls controls"; }
  .music-player__cover { border-radius: var(--md-sys-shape-large, 16px); }
  .music-player__info { padding-top: 0.5rem; }
  .music-player__lyrics { height: 7.5rem; }
}
</style>
