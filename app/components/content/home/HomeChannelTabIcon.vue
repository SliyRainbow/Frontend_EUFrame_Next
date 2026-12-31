<script setup lang="ts">
import { onBeforeUnmount, ref, useId, watch } from 'vue'
import { useReducedMotion } from '../../../composables/ui/useReducedMotion'

export type HomeChannelIconKind = 'recommended' | 'latest' | 'following'

const props = defineProps<{
  channel: HomeChannelIconKind
  active: boolean
  /** Monotonically incremented when the user clicks this channel; `0` on SSR/initial mount. */
  burstSeq: number
}>()

const SPARK_PARTICLES = [
  { tx: '-13px', ty: '-13px', rot: '-35deg', delayMs: 0 },
  { tx: '3px', ty: '-16px', rot: '25deg', delayMs: 35 },
  { tx: '15px', ty: '-9px', rot: '45deg', delayMs: 70 }
] as const

const clockMaskId = `home-clock-mask-${useId()}`
const reducedMotion = useReducedMotion()

const playId = ref(0)
const animating = ref(false)
let clearTimer: ReturnType<typeof setTimeout> | null = null

function stopAnimation() {
  if (clearTimer) {
    clearTimeout(clearTimer)
    clearTimer = null
  }
  animating.value = false
}

watch(() => props.burstSeq, (seq) => {
  if (seq <= 0 || !props.active || reducedMotion.value) return
  if (clearTimer) clearTimeout(clearTimer)
  playId.value = seq
  animating.value = true
  clearTimer = setTimeout(() => {
    clearTimer = null
    animating.value = false
  }, 540)
})

watch(() => props.active, (isActive) => {
  if (!isActive) stopAnimation()
})

onBeforeUnmount(stopAnimation)
</script>

<template>
  <span
    class="home-tab-icon-slot"
    :data-channel="channel"
    :data-filled="String(active)"
    :data-animating="String(animating)"
  >
    <!-- 推荐：未激活为空心三芒星，激活为三颗独立四芒星（点击时错峰果冻弹跳并迸出 3 颗微火花） -->
    <template v-if="channel === 'recommended'">
      <svg
        v-if="!active"
        data-testid="home-tab-icon-svg"
        class="home-tab-icon-svg"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path
          fill="currentColor"
          d="m9 4l2.5 5.5L17 12l-5.5 2.5L9 20l-2.5-5.5L1 12l5.5-2.5zm0 4.83L8 11l-2.17 1L8 13l1 2.17L10 13l2.17-1L10 11zM19 9l-1.26-2.74L15 5l2.74-1.25L19 1l1.25 2.75L23 5l-2.75 1.26zm0 14l-1.26-2.74L15 19l2.74-1.25L19 15l1.25 2.75L23 19l-2.75 1.26z"
        />
      </svg>
      <template v-else>
        <svg
          :key="`rec-svg-${playId}`"
          data-testid="home-tab-icon-svg"
          class="home-tab-icon-svg"
          :class="{ 'is-fx': animating }"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path class="star-main" fill="currentColor" d="M9 4L6.5 9.5L1 12l5.5 2.5L9 20l2.5-5.5L17 12l-5.5-2.5Z" />
          <path class="star-top" fill="currentColor" d="m19 1l-1.26 2.75L15 5l2.74 1.26L19 9l1.25-2.74L23 5l-2.75-1.25Z" />
          <path class="star-bot" fill="currentColor" d="m19 15l-1.26 2.74L15 19l2.74 1.25L19 23l1.25-2.75L23 19l-2.75-1.26Z" />
        </svg>
        <template v-if="animating">
          <span
            v-for="(spark, index) in SPARK_PARTICLES"
            :key="`spark-${playId}-${index}`"
            data-testid="home-tab-spark-particle"
            class="home-tab-spark-particle"
            :style="{
              '--tx': spark.tx,
              '--ty': spark.ty,
              '--rot': spark.rot,
              'animationDelay': `${spark.delayMs}ms`
            }"
            aria-hidden="true"
          >
            <svg viewBox="0 0 24 24" width="9" height="9">
              <path fill="currentColor" d="M12 1L9.2 9.2L1 12l8.2 2.8L12 23l2.8-8.2L23 12l-8.2-2.8Z" />
            </svg>
          </span>
        </template>
      </template>
    </template>

    <!-- 最新：未激活为空心时钟，激活为实心表盘 + 镂空分针顺时针快拨一圈精准卡位（无外围光波环） -->
    <template v-else-if="channel === 'latest'">
      <svg
        v-if="!active"
        data-testid="home-tab-icon-svg"
        class="home-tab-icon-svg"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path
          fill="currentColor"
          d="M12 20a8 8 0 0 0 8-8a8 8 0 0 0-8-8a8 8 0 0 0-8 8a8 8 0 0 0 8 8m0-18a10 10 0 0 1 10 10a10 10 0 0 1-10 10C6.47 22 2 17.5 2 12A10 10 0 0 1 12 2m.5 5v5.25l4.5 2.67l-.75 1.23L11 13V7z"
        />
      </svg>
      <svg
        v-else
        :key="`lat-svg-${playId}`"
        data-testid="home-tab-icon-svg"
        class="home-tab-icon-svg"
        :class="{ 'is-fx': animating }"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <defs>
          <mask :id="clockMaskId">
            <rect width="24" height="24" fill="white" />
            <line x1="12" y1="12" x2="15.8" y2="14.3" stroke="black" stroke-width="2" stroke-linecap="round" />
            <line
              class="clock-minute-hand"
              x1="12"
              y1="12"
              x2="12"
              y2="6.8"
              stroke="black"
              stroke-width="2"
              stroke-linecap="round"
            />
          </mask>
        </defs>
        <circle class="clock-body" cx="12" cy="12" r="10" fill="currentColor" :mask="`url(#${clockMaskId})`" />
      </svg>
    </template>

    <!-- 关注：未激活为空心群组，激活为前景主角与左右伙伴错位轻跳聚拢 -->
    <template v-else>
      <svg
        v-if="!active"
        data-testid="home-tab-icon-svg"
        class="home-tab-icon-svg"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path
          fill="currentColor"
          d="M12 5a3.5 3.5 0 0 0-3.5 3.5A3.5 3.5 0 0 0 12 12a3.5 3.5 0 0 0 3.5-3.5A3.5 3.5 0 0 0 12 5m0 2a1.5 1.5 0 0 1 1.5 1.5A1.5 1.5 0 0 1 12 10a1.5 1.5 0 0 1-1.5-1.5A1.5 1.5 0 0 1 12 7M5.5 8A2.5 2.5 0 0 0 3 10.5c0 .94.53 1.75 1.29 2.18c.36.2.77.32 1.21.32s.85-.12 1.21-.32c.37-.21.68-.51.91-.87A5.42 5.42 0 0 1 6.5 8.5v-.28c-.3-.14-.64-.22-1-.22m13 0c-.36 0-.7.08-1 .22v.28c0 1.2-.39 2.36-1.12 3.31c.12.19.25.34.4.49a2.48 2.48 0 0 0 1.72.7c.44 0 .85-.12 1.21-.32c.76-.43 1.29-1.24 1.29-2.18A2.5 2.5 0 0 0 18.5 8M12 14c-2.34 0-7 1.17-7 3.5V19h14v-1.5c0-2.33-4.66-3.5-7-3.5m-7.29.55C2.78 14.78 0 15.76 0 17.5V19h3v-1.93c0-1.01.69-1.85 1.71-2.52m14.58 0c1.02.67 1.71 1.51 1.71 2.52V19h3v-1.5c0-1.74-2.78-2.72-4.71-2.95M12 16c1.53 0 3.24.5 4.23 1H7.77c.99-.5 2.7-1 4.23-1"
        />
      </svg>
      <svg
        v-else
        :key="`fol-svg-${playId}`"
        data-testid="home-tab-icon-svg"
        class="home-tab-icon-svg"
        :class="{ 'is-fx': animating }"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <g class="person-left">
          <path
            fill="currentColor"
            d="M5 8c.56 0 1.08.15 1.53.42c-.15 1.43.27 2.85 1.13 3.96C7.16 13.34 6.16 14 5 14a3 3 0 0 1-3-3a3 3 0 0 1 3-3M0 20v-1.5c0-1.39 1.89-2.56 4.45-2.9c-.59.68-.95 1.62-.95 2.65V20Z"
          />
        </g>
        <g class="person-right">
          <path
            fill="currentColor"
            d="M19 8a3 3 0 0 1 3 3a3 3 0 0 1-3 3c-1.16 0-2.16-.66-2.66-1.62a5.54 5.54 0 0 0 1.13-3.96c.45-.27.97-.42 1.53-.42M24 20h-3.5v-1.75c0-1.03-.36-1.97-.95-2.65c2.56.34 4.45 1.51 4.45 2.9Z"
          />
        </g>
        <g class="person-center">
          <path
            fill="currentColor"
            d="M12 5.5A3.5 3.5 0 0 1 15.5 9a3.5 3.5 0 0 1-3.5 3.5A3.5 3.5 0 0 1 8.5 9A3.5 3.5 0 0 1 12 5.5M5.5 18.25c0-2.07 2.91-3.75 6.5-3.75s6.5 1.68 6.5 3.75V20h-13Z"
          />
        </g>
      </svg>
    </template>
  </span>
</template>

<style scoped>
.home-tab-icon-slot {
  --home-tab-spring: cubic-bezier(0.34, 1.45, 0.64, 1);
  position: relative;
  display: inline-flex;
  width: 1.125rem;
  height: 1.125rem;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
}

.home-tab-icon-svg {
  display: block;
  width: 1.125rem;
  height: 1.125rem;
  overflow: visible;
}

/* 推荐：三颗四芒星错峰果冻弹跳 + 3 颗微星火花 */
.star-main { transform-origin: 9px 12px; }
.star-top { transform-origin: 19px 5px; }
.star-bot { transform-origin: 19px 19px; }

.is-fx .star-main {
  animation: home-tab-star-pop 380ms var(--home-tab-spring) both;
}
.is-fx .star-top {
  animation: home-tab-star-pop 380ms var(--home-tab-spring) 55ms both;
}
.is-fx .star-bot {
  animation: home-tab-star-pop 380ms var(--home-tab-spring) 105ms both;
}

@keyframes home-tab-star-pop {
  0% { transform: scale(0.25) rotate(-24deg); opacity: 0.4; }
  65% { transform: scale(1.26) rotate(8deg); opacity: 1; }
  100% { transform: scale(1) rotate(0deg); opacity: 1; }
}

.home-tab-spark-particle {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 9px;
  height: 9px;
  margin-left: -4.5px;
  margin-top: -4.5px;
  color: var(--md-sys-color-primary);
  pointer-events: none;
  animation: home-tab-spark-fly 460ms var(--md-motion-emphasized-decelerate) forwards;
}

@keyframes home-tab-spark-fly {
  0% {
    transform: translate3d(0, 0, 0) scale(0.3) rotate(0deg);
    opacity: 1;
  }
  55% {
    opacity: 1;
  }
  100% {
    transform: translate3d(var(--tx), var(--ty), 0) scale(1.05) rotate(var(--rot));
    opacity: 0;
  }
}

/* 最新：实心表盘轻弹 + 镂空分针顺时针快拨一圈归位 */
.clock-body {
  transform-origin: 12px 12px;
}
.clock-minute-hand {
  transform-origin: 12px 12px;
}
.is-fx .clock-body {
  animation: home-tab-clock-pop 340ms var(--home-tab-spring) both;
}
.is-fx .clock-minute-hand {
  animation: home-tab-clock-sweep 420ms cubic-bezier(0.16, 1, 0.3, 1) both;
}

@keyframes home-tab-clock-pop {
  0% { transform: scale(0.75); }
  60% { transform: scale(1.16); }
  100% { transform: scale(1); }
}
@keyframes home-tab-clock-sweep {
  0% { transform: rotate(-360deg); }
  100% { transform: rotate(0deg); }
}

/* 关注：前景主人物与左右伙伴错位轻跳聚拢 */
.person-center { transform-origin: 12px 16px; }
.person-left { transform-origin: 5px 16px; }
.person-right { transform-origin: 19px 16px; }

.is-fx .person-center {
  animation: home-tab-person-main 360ms var(--home-tab-spring) both;
}
.is-fx .person-left {
  animation: home-tab-person-left 380ms var(--home-tab-spring) 55ms both;
}
.is-fx .person-right {
  animation: home-tab-person-right 380ms var(--home-tab-spring) 55ms both;
}

@keyframes home-tab-person-main {
  0% { transform: translateY(2.5px) scale(0.8); }
  60% { transform: translateY(-2.4px) scale(1.12); }
  100% { transform: translateY(0) scale(1); }
}
@keyframes home-tab-person-left {
  0% { transform: translate(-2.6px, 2px) scale(0.78); opacity: 0.5; }
  65% { transform: translate(0.9px, -1.6px) scale(1.08); opacity: 1; }
  100% { transform: translate(0, 0) scale(1); opacity: 1; }
}
@keyframes home-tab-person-right {
  0% { transform: translate(2.6px, 2px) scale(0.78); opacity: 0.5; }
  65% { transform: translate(-0.9px, -1.6px) scale(1.08); opacity: 1; }
  100% { transform: translate(0, 0) scale(1); opacity: 1; }
}

@media (prefers-reduced-motion: reduce) {
  .is-fx .star-main,
  .is-fx .star-top,
  .is-fx .star-bot,
  .is-fx .clock-body,
  .is-fx .clock-minute-hand,
  .is-fx .person-center,
  .is-fx .person-left,
  .is-fx .person-right {
    animation: none;
  }
  .home-tab-spark-particle {
    display: none;
  }
}
</style>
