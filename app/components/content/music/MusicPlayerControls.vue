<script setup lang="ts">
/**
 * 播放进度与按钮，页面里的播放器和全屏播放共用。
 * 进度条是安卓那种波浪线（MusicSeekBar）：放着的时候波浪流动，暂停、拖动时压平。
 * 拖动进度条时只移动滑块，松手才跳过去，免得边拖边卡；按钮组不够宽（手机、排在封面右侧）时不显示音量条，
 * 只留静音键（手机用系统音量）。
 * start / end 插槽放各自多出来的按钮（播放列表、全屏等），排在循环与静音旁边。
 */
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import type { AudioPlayerController } from '../../../composables/content/useAudioPlayer'
import { numberOf, selectedOf } from '../../../utils/control-value'
import { formatPlaybackTime } from '../../../utils/playback-time'
import MusicSeekBar from './MusicSeekBar.vue'

const props = withDefaults(defineProps<{
  player: AudioPlayerController
  /** 显示的播放位置与总时长（秒）；全站播放器放着别的作品时，由使用处给 0 和这首自己的时长 */
  currentTime: number
  duration: number
  playing: boolean
  trackCount: number
  /** 能不能拖进度：全站播放器放着别的作品时不能，免得拖的是另一首 */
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
        <md-filled-icon-button
          data-testid="music-play-toggle"
          class="music-controls__play"
          :aria-label="playing ? t('music.player.pause') : t('music.player.play')"
          @click="player.toggle()"
        >
          <UIcon
            :name="player.loading.value ? 'i-mdi-loading' : playing ? 'i-mdi-pause' : 'i-mdi-play'"
            :class="{ 'animate-spin motion-reduce:animate-none': player.loading.value }"
          />
        </md-filled-icon-button>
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
.music-controls__repeat.is-on {
  --md-icon-button-icon-color: var(--md-sys-color-primary);
  --md-icon-button-hover-icon-color: var(--md-sys-color-primary);
  --md-icon-button-focus-icon-color: var(--md-sys-color-primary);
  --md-icon-button-pressed-icon-color: var(--md-sys-color-primary);
}
.music-controls__skip {
  --md-icon-button-icon-size: 32px;
  --md-icon-button-state-layer-width: 48px;
  --md-icon-button-state-layer-height: 48px;
  --md-icon-button-icon-color: var(--md-sys-color-on-surface);
}
.music-controls__play {
  --md-filled-icon-button-container-width: 56px;
  --md-filled-icon-button-container-height: 56px;
  --md-filled-icon-button-icon-size: 32px;
}
.music-controls__volume { display: none; width: 7rem; min-inline-size: 0; }
@container (min-width: 36rem) {
  .music-controls__volume { display: inline-flex; }
}
.music-controls--large .music-controls__transport { gap: 1.5rem; }
.music-controls--large .music-controls__skip {
  --md-icon-button-icon-size: 40px;
  --md-icon-button-state-layer-width: 56px;
  --md-icon-button-state-layer-height: 56px;
}
.music-controls--large .music-controls__play {
  --md-filled-icon-button-container-width: 72px;
  --md-filled-icon-button-container-height: 72px;
  --md-filled-icon-button-icon-size: 40px;
}
</style>
