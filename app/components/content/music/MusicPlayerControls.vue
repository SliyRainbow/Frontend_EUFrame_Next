<script setup lang="ts">
/**
 * 音乐播放进度与传输控制栏组件（供详情页内嵌播放器与全屏沉浸播放层复用）。
 *
 * 遵循 Material Design 3 媒体交互规范：
 * - 进度条使用 `MusicSeekBar` 波形轨道，拖拽过程仅更新预览时间，释放后提交跳转；
 * - 主播放按钮采用零阴影实色填充，圆角以按钮尺寸的精确半宽作为起点插值至柔和圆角方枕（避免 `999px` 超界裁剪导致的过渡空窗与跳变卡顿）；
 * - 循环、列表与静音等辅助切换控件统一采用 `secondary-container` 胶囊高亮反馈。
 */
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import type { AudioPlayerController } from '../../../composables/music/useAudioPlayer'
import { useMaterialWebGroups } from '../../../composables/ui/useMaterialWebGroups'
import { numberOf, selectedOf } from '../../../utils/controlValue'
import { formatPlaybackTime } from '../../../utils/playbackTime'
import MusicSeekBar from './MusicSeekBar.vue'

const props = withDefaults(defineProps<{
  player: AudioPlayerController
  /** 当前展示的播放进度（秒）；未接管全局队列时由上层传入 0。 */
  currentTime: number
  /** 当前曲目总时长（秒）。 */
  duration: number
  playing: boolean
  trackCount: number
  /** 是否允许拖动进度条；全局播放器正在播放其他作品时禁用拖拽以避免误操作。 */
  seekable?: boolean
  size?: 'regular' | 'large'
}>(), { seekable: true, size: 'regular' })

const { t } = useI18n()
useMaterialWebGroups(['slider'])
const scrubbing = ref<number | null>(null)
const position = computed(() => scrubbing.value ?? Math.min(props.currentTime, props.duration || props.currentTime))
const repeatLabel = computed(() => t('music.player.repeat', { mode: t(`music.player.repeatModes.${props.player.repeat.value}`) }))
const shuffleLabel = computed(() => t(props.player.shuffle.value ? 'music.player.shuffleOn' : 'music.player.shuffleOff'))
const volumePercent = computed(() => (props.player.muted.value ? 0 : Math.round(props.player.volume.value * 100)))
const seekText = computed(() => `${formatPlaybackTime(position.value)} / ${formatPlaybackTime(props.duration)}`)

function scrub(seconds: number) {
  scrubbing.value = seconds
}

function commitScrub(seconds: number) {
  props.player.seek(seconds)
  scrubbing.value = null
}

function changeVolume(event: Event) {
  const percent = numberOf(event)
  props.player.setVolume(percent / 100)
  if (props.player.muted.value && percent > 0) props.player.toggleMute()
}

function changeMute(event: Event) {
  if (selectedOf(event) !== props.player.muted.value) props.player.toggleMute()
}

function changeShuffle(event: Event) {
  if (selectedOf(event) !== props.player.shuffle.value) props.player.toggleShuffle()
}
</script>

<template>
  <div class="music-controls" :class="`music-controls--${size}`">
    <MusicSeekBar
      :position="position"
      :duration="duration"
      :waving="playing && scrubbing === null"
      :disabled="!seekable || !duration"
      :label="t('music.player.seek')"
      :value-text="seekText"
      @scrub="scrub"
      @seek="commitScrub"
    />
    <div class="music-controls__times">
      <span data-testid="music-time-current">{{ formatPlaybackTime(position) }}</span>
      <span data-testid="music-time-total">{{ formatPlaybackTime(duration) }}</span>
    </div>

    <div class="music-controls__buttons">
      <div class="music-controls__side">
        <md-icon-button
          data-testid="music-repeat"
          class="music-controls__toggle"
          :class="{ 'is-on': player.repeat.value !== 'off' }"
          :aria-label="repeatLabel"
          :title="repeatLabel"
          @click="player.cycleRepeat()"
        >
          <UIcon :name="player.repeat.value === 'one' ? 'i-mdi-repeat-once' : 'i-mdi-repeat'" />
        </md-icon-button>
        <md-icon-button
          data-testid="music-shuffle"
          class="music-controls__toggle"
          :class="{ 'is-on': player.shuffle.value }"
          :disabled="trackCount < 2"
          toggle
          :selected="player.shuffle.value"
          :aria-label="t('music.player.shuffleOff')"
          :aria-label-selected="t('music.player.shuffleOn')"
          :title="shuffleLabel"
          @change="changeShuffle"
        >
          <UIcon name="i-mdi-shuffle" />
        </md-icon-button>
        <slot name="start" />
      </div>

      <div class="music-controls__transport">
        <md-icon-button
          data-testid="music-previous"
          class="music-controls__skip"
          :disabled="trackCount < 2"
          :aria-label="t('music.player.previous')"
          @click="player.previous()"
        >
          <UIcon name="i-mdi-skip-previous" />
        </md-icon-button>
        <button
          type="button"
          data-testid="music-play-toggle"
          class="music-controls__play"
          :class="{ 'is-playing': playing }"
          :aria-label="playing ? t('music.player.pause') : t('music.player.play')"
          @click="player.toggle()"
        >
          <UIcon
            class="music-controls__play-icon"
            :name="player.loading.value ? 'i-mdi-loading' : playing ? 'i-mdi-pause' : 'i-mdi-play'"
            :class="{ 'animate-spin motion-reduce:animate-none': player.loading.value }"
          />
          <md-ripple />
        </button>
        <md-icon-button
          data-testid="music-next"
          class="music-controls__skip"
          :disabled="trackCount < 2"
          :aria-label="t('music.player.next')"
          @click="player.next()"
        >
          <UIcon name="i-mdi-skip-next" />
        </md-icon-button>
      </div>

      <div class="music-controls__side music-controls__side--end">
        <slot name="end" />
        <md-icon-button
          data-testid="music-mute"
          class="music-controls__toggle"
          :class="{ 'is-on': player.muted.value }"
          toggle
          :selected="player.muted.value"
          :aria-label="t('music.player.mute')"
          :aria-label-selected="t('music.player.unmute')"
          @change="changeMute"
        >
          <UIcon name="i-mdi-volume-high" />
          <UIcon slot="selected" name="i-mdi-volume-off" />
        </md-icon-button>
        <md-slider
          data-testid="music-volume"
          class="music-controls__volume"
          :min="0"
          :max="100"
          :value="volumePercent"
          :aria-label="t('music.player.volume')"
          @input="changeVolume"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.music-controls {
  container-type: inline-size;
}

.music-controls md-icon-button:not(:defined) {
  display: inline-grid;
  width: 2.5rem;
  height: 2.5rem;
  place-items: center;
}

.music-controls md-slider:not(:defined) {
  height: 2.5rem;
  visibility: hidden;
}

.music-controls__times {
  display: flex;
  justify-content: space-between;
  margin-top: -0.375rem;
  padding-inline: 0.375rem;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}

.music-controls__buttons {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 0.5rem;
  margin-top: 0.125rem;
}

.music-controls__side {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  min-width: 0;
}

.music-controls__side--end {
  justify-content: flex-end;
}

.music-controls__transport {
  display: flex;
  align-items: center;
  gap: 0.625rem;
}

.music-controls__toggle {
  flex: 0 0 auto;
  border-radius: var(--md-sys-shape-full);
  transition: background-color 160ms var(--md-motion-emphasized);
}

.music-controls__toggle.is-on {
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

.music-controls__skip {
  --md-icon-button-icon-size: 28px;
  --md-icon-button-state-layer-width: 44px;
  --md-icon-button-state-layer-height: 44px;
  --md-icon-button-icon-color: var(--md-sys-color-on-surface);
}

/*
 * 主播放按钮几何过渡必须以精确半宽 `calc(var(--play-btn-size) / 2)` 作为正圆起点：
 * 若使用 `999px` 等超大圆角令牌，浏览器在 `999px -> 半宽` 区间内视觉保持正圆不变，
 * 会将全部可见形变压缩到末尾数毫秒而产生明显跳变卡顿。按压反馈仅作用于合成层 `scale`，不与圆角插值竞争。
 */
.music-controls__play {
  --play-btn-size: 3.375rem;
  position: relative;
  display: inline-grid;
  width: var(--play-btn-size);
  height: var(--play-btn-size);
  place-items: center;
  overflow: hidden;
  border: 0;
  border-radius: calc(var(--play-btn-size) / 2);
  background: var(--md-sys-color-primary);
  color: var(--md-sys-color-on-primary);
  cursor: pointer;
  --md-ripple-hover-color: var(--md-sys-color-on-primary);
  --md-ripple-pressed-color: var(--md-sys-color-on-primary);
  transition:
    border-radius 280ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 160ms cubic-bezier(0.22, 1, 0.36, 1),
    background-color 180ms ease;
}

.music-controls__play :deep(md-ripple) {
  border-radius: inherit;
}

.music-controls__play.is-playing {
  border-radius: calc(var(--play-btn-size) * 0.34);
}

.music-controls__play:active {
  transform: scale(0.95);
}

.music-controls__play:focus-visible {
  outline: 2px solid var(--md-sys-color-primary);
  outline-offset: 2px;
}

.music-controls__play-icon {
  width: 1.75rem;
  height: 1.75rem;
}

.music-controls__volume {
  display: none;
  width: 6.5rem;
  min-inline-size: 0;
  margin-inline-end: -0.625rem;
}

@container (max-width: 24rem) {
  .music-controls__buttons {
    gap: 0.25rem;
  }

  .music-controls__side {
    gap: 0;
  }

  .music-controls__transport {
    gap: 0.25rem;
  }

  .music-controls__toggle {
    --md-icon-button-state-layer-width: 36px;
    --md-icon-button-state-layer-height: 36px;
  }
}

@container (min-width: 31rem) {
  .music-controls__volume {
    display: inline-flex;
  }
}

@container (min-width: 40rem) {
  .music-controls__volume {
    width: 7.5rem;
  }
}

.music-controls--large .music-controls__transport {
  gap: 1.25rem;
}

.music-controls--large .music-controls__skip {
  --md-icon-button-icon-size: 36px;
  --md-icon-button-state-layer-width: 54px;
  --md-icon-button-state-layer-height: 54px;
}

.music-controls--large .music-controls__play {
  --play-btn-size: 4.5rem;
}

.music-controls--large .music-controls__play-icon {
  width: 2.25rem;
  height: 2.25rem;
}

@media (prefers-reduced-motion: reduce) {
  .music-controls__toggle,
  .music-controls__play {
    transition: none;
  }
}
</style>
