<script setup lang="ts">
/**
 * 音乐播放进度与传输控制条（页内播放器与全屏沉浸播放层共用）。
 *
 * 遵循 Material Design 3 Expressive 媒体控制规范：
 * - 进度条使用 `MusicSeekBar` 正弦波形轨道，拖拽期间仅移动游标，释放时提交跳转；
 * - 主播放键在暂停态（正圆）与播放态（圆角方枕 Squircle）之间平滑形变；
 * - 循环、列表与静音开关共享一致的 `secondary-container` 激活色阶，宽容器下展示平滑音量推子。
 */
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import type { AudioPlayerController } from '../../../composables/content/useAudioPlayer'
import { numberOf, selectedOf } from '../../../utils/control-value'
import { formatPlaybackTime } from '../../../utils/playback-time'
import MusicSeekBar from './MusicSeekBar.vue'

const props = withDefaults(defineProps<{
  player: AudioPlayerController
  /** 当前展示的播放秒数与总时长；未接管全局队列时由上层传入 0 与首曲时长。 */
  currentTime: number
  duration: number
  playing: boolean
  trackCount: number
  /** 是否允许拖动进度：全局播放器正在播放其他作品时禁用拖拽，防止误改当前播放曲目。 */
  seekable?: boolean
  size?: 'regular' | 'large'
}>(), { seekable: true, size: 'regular' })

const { t } = useI18n()
const scrubbing = ref<number | null>(null)
const position = computed(() => scrubbing.value ?? Math.min(props.currentTime, props.duration || props.currentTime))
const repeatLabel = computed(() => t('music.player.repeat', { mode: t(`music.player.repeatModes.${props.player.repeat.value}`) }))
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
</script>

<template>
  <!-- eslint-disable vue/no-deprecated-slot-attribute -->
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
          class="music-controls__repeat"
          :class="{ 'is-on': player.repeat.value !== 'off' }"
          :aria-label="repeatLabel"
          :title="repeatLabel"
          @click="player.cycleRepeat()"
        >
          <UIcon :name="player.repeat.value === 'one' ? 'i-mdi-repeat-once' : 'i-mdi-repeat'" />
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
.music-controls { container-type: inline-size; }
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
  padding-inline: 1.125rem;
  color: var(--md-sys-color-on-surface-variant);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}
.music-controls__buttons {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 0.5rem;
  margin-top: 0.25rem;
}
.music-controls__side { display: flex; align-items: center; gap: 0.25rem; min-width: 0; }
.music-controls__side--end { justify-content: flex-end; }
.music-controls__transport { display: flex; align-items: center; gap: 0.75rem; }
.music-controls__repeat {
  border-radius: var(--md-sys-shape-full);
  transition: background-color 180ms ease;
}
.music-controls__repeat.is-on {
  background: var(--md-sys-color-secondary-container);
  --md-icon-button-icon-color: var(--md-sys-color-on-secondary-container);
  --md-icon-button-hover-icon-color: var(--md-sys-color-on-secondary-container);
  --md-icon-button-focus-icon-color: var(--md-sys-color-on-secondary-container);
  --md-icon-button-pressed-icon-color: var(--md-sys-color-on-secondary-container);
}
.music-controls__skip {
  --md-icon-button-icon-size: 30px;
  --md-icon-button-state-layer-width: 46px;
  --md-icon-button-state-layer-height: 46px;
  --md-icon-button-icon-color: var(--md-sys-color-on-surface);
}
.music-controls__play {
  position: relative;
  display: inline-grid;
  width: 3.5rem;
  height: 3.5rem;
  place-items: center;
  overflow: hidden;
  border: 0;
  border-radius: 1.75rem;
  background: var(--md-sys-color-primary);
  color: var(--md-sys-color-on-primary);
  box-shadow: 0 6px 18px -4px color-mix(in srgb, var(--md-sys-color-primary) 42%, transparent);
  cursor: pointer;
  --md-ripple-hover-color: var(--md-sys-color-on-primary);
  --md-ripple-pressed-color: var(--md-sys-color-on-primary);
  transition:
    border-radius 280ms var(--md-motion-emphasized),
    transform 160ms var(--md-motion-emphasized),
    box-shadow 220ms ease;
}
.music-controls__play.is-playing {
  border-radius: 1.0625rem;
}
.music-controls__play:active {
  transform: scale(0.95);
  border-radius: 0.875rem;
}
.music-controls__play-icon {
  width: 1.875rem;
  height: 1.875rem;
}
.music-controls__volume { display: none; width: 6.25rem; min-inline-size: 0; }
@container (min-width: 31rem) {
  .music-controls__volume { display: inline-flex; }
}
@container (min-width: 40rem) {
  .music-controls__volume { width: 7.25rem; }
}
.music-controls--large .music-controls__transport { gap: 1.5rem; }
.music-controls--large .music-controls__skip {
  --md-icon-button-icon-size: 38px;
  --md-icon-button-state-layer-width: 56px;
  --md-icon-button-state-layer-height: 56px;
}
.music-controls--large .music-controls__play {
  width: 4.5rem;
  height: 4.5rem;
  border-radius: 2.25rem;
}
.music-controls--large .music-controls__play.is-playing {
  border-radius: 1.375rem;
}
.music-controls--large .music-controls__play:active {
  border-radius: 1.125rem;
}
.music-controls--large .music-controls__play-icon {
  width: 2.375rem;
  height: 2.375rem;
}
@media (prefers-reduced-motion: reduce) {
  .music-controls__repeat,
  .music-controls__play {
    transition: none;
  }
}
</style>
