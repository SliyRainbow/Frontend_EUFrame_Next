<script setup lang="ts">
/**
 * 播放进度条：安卓媒体控件那种波浪线（AOSP SystemUI 的 SquigglyProgress）。
 *
 * 已播放的部分是一条缓缓流动的正弦波，没播放的部分是一条淡色直线，交界处一根竖条滑块；
 * 暂停或拖动时波浪压平成直线，接着放又长回来。数值照 AOSP 放大一倍（线宽 2→4、振幅 1.5→3、
 * 波长 20→40、流速 8→16px/s、滑块 4×16→8×32），线宽、振幅、波长正好与 Material 3 Expressive 的波浪进度条一致；
 * 压平 550ms、长回 800ms（先停 60ms），曲线也照 AOSP（standard / emphasized decelerate）。
 * 未播放部分用同一颜色、透明度 77/255，也是 AOSP 的取值。
 *
 * 交互交给一个透明的原生 range：键盘、读屏、拖动、触屏都是浏览器现成的。input 是拖动中、change 是松手，
 * 和原来的 md-slider 一样。画面是 aria-hidden 的 SVG；宽度量出来之前（服务端渲染、首帧）用百分比画直线。
 * 系统要求减少动态效果时，波浪不流动，压平与长回也不做过渡。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useElementWidth } from '../../../composables/ui/useElementWidth'
import { numberOf } from '../../../utils/control-value'
import { emphasizedDecelerate, standardDecelerate } from '../../../utils/cubic-bezier'
import { wavePath } from '../../../utils/wave-path'

const props = defineProps<{
  /** 显示的位置与总时长（秒） */
  position: number
  duration: number
  /** 波浪在不在动：在放、并且没在拖 */
  waving: boolean
  disabled: boolean
  label: string
  /** 读屏念的进度，如「1:10 / 3:20」 */
  valueText: string
}>()

const emit = defineEmits<{
  /** 拖动中：只改显示，不跳 */
  scrub: [seconds: number]
  /** 松手（或键盘按一下）：跳过去 */
  seek: [seconds: number]
}>()

const AMPLITUDE = 3
const WAVE_LENGTH = 40
const PHASE_SPEED = 16
const CENTER_Y = 20

const trackRef = ref<HTMLElement | null>(null)
const trackWidth = useElementWidth(trackRef)

const max = computed(() => Math.max(1, Math.floor(props.duration)))
const ratio = computed(() => (props.duration > 0 ? Math.min(1, Math.max(0, props.position / props.duration)) : 0))
const percent = computed(() => `${ratio.value * 100}%`)

/** 波浪的高度系数（0 是直线、1 是满振幅）与相位，逐帧推进 */
const heightFraction = ref(0)
const phase = ref(0)

const playedPath = computed(() => wavePath(0, ratio.value * trackWidth.value, {
  centerY: CENTER_Y,
  waveLength: WAVE_LENGTH,
  amplitude: AMPLITUDE * heightFraction.value,
  phase: phase.value
}))

/** 振幅过渡；start 在第一帧取，和逐帧的时间戳同一个时钟 */
interface HeightTween { from: number, to: number, start: number | null, delay: number, duration: number, ease: (x: number) => number }
let tween: HeightTween | null = null
let frame = 0
let lastFrameAt = 0

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
}

function tick(now: number) {
  frame = 0
  const seconds = lastFrameAt ? (now - lastFrameAt) / 1000 : 0
  lastFrameAt = now
  if (props.waving) phase.value = (phase.value + seconds * PHASE_SPEED) % WAVE_LENGTH
  if (tween) {
    tween.start ??= now
    const progress = Math.min(1, Math.max(0, (now - tween.start - tween.delay) / tween.duration))
    heightFraction.value = tween.from + (tween.to - tween.from) * tween.ease(progress)
    if (progress >= 1) tween = null
  }
  // 在放就一直画（波浪在流）；停了只把压平的过渡画完，之后不再逐帧重画
  if (props.waving || tween) frame = requestAnimationFrame(tick)
  else lastFrameAt = 0
}

function animateHeight(waving: boolean) {
  const target = waving ? 1 : 0
  if (reducedMotion()) {
    tween = null
    heightFraction.value = target
    return
  }
  tween = waving
    ? { from: heightFraction.value, to: target, start: null, delay: 60, duration: 800, ease: emphasizedDecelerate }
    : { from: heightFraction.value, to: target, start: null, delay: 0, duration: 550, ease: standardDecelerate }
  if (!frame) frame = requestAnimationFrame(tick)
}

watch(() => props.waving, animateHeight)
onMounted(() => { if (props.waving) animateHeight(true) })
onBeforeUnmount(() => { if (frame) cancelAnimationFrame(frame) })
</script>

<template>
  <div class="music-seek" :class="{ 'is-disabled': disabled }">
    <input
      data-testid="music-seek"
      class="music-seek__input"
      type="range"
      min="0"
      :max="max"
      step="1"
      :value="Math.min(max, Math.floor(position))"
      :disabled="disabled"
      :aria-label="label"
      :aria-valuetext="valueText"
      @input="emit('scrub', numberOf($event))"
      @change="emit('seek', numberOf($event))"
    >
    <div ref="trackRef" class="music-seek__track" aria-hidden="true">
      <svg class="music-seek__canvas" focusable="false">
        <line class="music-seek__rest" :x1="percent" x2="100%" :y1="CENTER_Y" :y2="CENTER_Y" />
        <template v-if="ratio > 0">
          <path v-if="trackWidth" data-testid="music-seek-wave" class="music-seek__played" :d="playedPath" />
          <line v-else class="music-seek__played" x1="0" :x2="percent" :y1="CENTER_Y" :y2="CENTER_Y" />
        </template>
        <template v-if="!disabled">
          <rect class="music-seek__focus" :x="percent" y="1" width="14" height="38" rx="7" transform="translate(-7 0)" />
          <rect data-testid="music-seek-handle" class="music-seek__handle" :x="percent" y="4" width="8" height="32" rx="4" transform="translate(-4 0)" />
        </template>
      </svg>
    </div>
  </div>
</template>

<style scoped>
/* 轨道两端各缩进 20px（与原来 md-slider 的滑块留白一致，下面的时间文字才对得齐） */
.music-seek {
  position: relative;
  height: 40px;
  color: var(--md-sys-color-primary);
}
/*
 * 原生 range 叠在最上面、完全透明。它的取值范围要正好落在画出来的轨道上：
 * 滑块宽 8px，所以 input 左右各缩进 20 − 4 = 16px，滑块中心才从轨道起点走到终点。
 */
.music-seek__input {
  position: absolute;
  top: 0;
  left: 16px;
  z-index: 1;
  width: calc(100% - 32px);
  height: 100%;
  margin: 0;
  appearance: none;
  background: transparent;
  opacity: 0;
  cursor: pointer;
}
.music-seek__input::-webkit-slider-thumb { width: 8px; height: 32px; appearance: none; }
.music-seek__input::-moz-range-thumb { width: 8px; height: 32px; border: 0; }
.music-seek__input:disabled { cursor: default; }
.music-seek__track {
  position: absolute;
  inset: 0 20px;
  pointer-events: none;
}
.music-seek__canvas {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}
.music-seek__played,
.music-seek__rest {
  fill: none;
  stroke: currentColor;
  stroke-width: 4px;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.music-seek__rest { stroke-opacity: 0.3; }
.music-seek__handle { fill: currentColor; }
.music-seek__focus {
  fill: none;
  stroke: var(--md-sys-color-secondary);
  stroke-width: 2px;
  opacity: 0;
}
.music-seek__input:focus-visible ~ .music-seek__track .music-seek__focus { opacity: 1; }
@media (forced-colors: active) {
  .music-seek { color: CanvasText; }
  .music-seek__rest { stroke: GrayText; stroke-opacity: 1; }
  .music-seek__focus { stroke: Highlight; }
}
</style>
