<script setup lang="ts">
/**
 * 波形播放进度条组件（视觉参考 Android SystemUI `SquigglyProgress`）。
 *
 * 采用双层实现：透明原生 `<input type="range">` 承载键盘、屏幕阅读器及指针拖拽交互，
 * 底层 SVG 绘制扁平正弦波形轨道与游标；在系统开启 `prefers-reduced-motion` 时自动停用相位推进动画。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useElementWidth } from '../../../composables/ui/useElementWidth'
import { numberOf } from '../../../utils/controlValue'
import { emphasizedDecelerate, standardDecelerate } from '../../../utils/cubicBezier'
import { wavePath } from '../../../utils/wavePath'

const props = defineProps<{
  /** 当前展示的播放位置（秒）。 */
  position: number
  /** 曲目总时长（秒）。 */
  duration: number
  /** 是否启用波形流动动画（仅在播放中且未处于拖拽状态时为 `true`）。 */
  waving: boolean
  disabled: boolean
  label: string
  /** 供屏幕阅读器播报的格式化进度文本（如 `1:10 / 3:20`）。 */
  valueText: string
}>()

const emit = defineEmits<{
  /** 拖拽过程中持续触发，仅更新预览时间而不触发音频跳转。 */
  scrub: [seconds: number]
  /** 拖拽释放或键盘步进确认后触发，提交目标跳转秒数。 */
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

/** 波形振幅系数（`0` 为直线，`1` 为满振幅）与当前相位偏移，由 `requestAnimationFrame` 按帧更新。 */
const heightFraction = ref(0)
const phase = ref(0)

const playedPath = computed(() => wavePath(0, ratio.value * trackWidth.value, {
  centerY: CENTER_Y,
  waveLength: WAVE_LENGTH,
  amplitude: AMPLITUDE * heightFraction.value,
  phase: phase.value
}))

/** 振幅缓动状态：`start` 在首帧记录，确保与 `requestAnimationFrame` 时间戳共享同一时钟基准。 */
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
  // 播放态持续推进波形相位；暂停态仅在振幅收平过渡完成后停止帧循环，避免空闲重绘。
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
/* 轨道左右保留 6px 内缩以完整容纳 8px 宽度的游标与焦点外框，使进度条视觉边缘与卡片内容轴对齐。 */
.music-seek {
  position: relative;
  height: 40px;
  color: var(--md-sys-color-primary);
}
/*
 * 透明原生 range 覆盖于轨道上方提供无障碍与指针交互：
 * 游标宽 8px（半宽 4px），input 左右内缩 6 - 4 = 2px 使拖拽中心与 SVG 轨道起止点精确重合。
 */
.music-seek__input {
  position: absolute;
  top: 0;
  left: 2px;
  z-index: 1;
  width: calc(100% - 4px);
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
  inset: 0 6px;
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
