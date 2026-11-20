<script setup lang="ts">
import { computed } from 'vue'
import type { CarouselAutoplayProgress } from '../../../composables/ui/useCarouselAutoplay'

const props = withDefaults(defineProps<{
  progress: CarouselAutoplayProgress
  variant?: 'fill' | 'outline'
}>(), { variant: 'fill' })

const animationStyle = computed(() => ({
  '--carousel-progress-duration': `${props.progress.durationMs}ms`,
  '--carousel-progress-delay': `${-props.progress.elapsedMs}ms`,
  '--carousel-progress-state': props.progress.running ? 'running' : 'paused'
}))
</script>

<template>
  <span class="carousel-progress" :class="`carousel-progress--${variant}`" :style="animationStyle" :data-running="progress.running" aria-hidden="true">
    <svg v-if="variant === 'outline'" viewBox="0 0 100 100" preserveAspectRatio="none">
      <rect class="carousel-progress__track" x="1.5" y="2.5" width="97" height="95" rx="6" ry="10" vector-effect="non-scaling-stroke" />
      <rect :key="progress.revision" class="carousel-progress__stroke" x="1.5" y="2.5" width="97" height="95" rx="6" ry="10" pathLength="1" vector-effect="non-scaling-stroke" />
    </svg>
    <span v-else :key="progress.revision" class="carousel-progress__fill" />
  </span>
</template>

<style scoped>
.carousel-progress { position: absolute; inset: 0; overflow: hidden; border-radius: inherit; color: var(--carousel-progress-color, var(--md-sys-color-primary)); pointer-events: none; }
.carousel-progress__fill,
.carousel-progress__stroke { animation-duration: var(--carousel-progress-duration); animation-delay: var(--carousel-progress-delay); animation-timing-function: linear; animation-fill-mode: both; animation-play-state: var(--carousel-progress-state); }
.carousel-progress__fill { position: absolute; inset: 0; background: currentColor; transform-origin: left center; animation-name: carousel-progress-fill; }
.carousel-progress--outline { z-index: 2; }
.carousel-progress--outline svg { display: block; width: 100%; height: 100%; }
.carousel-progress--outline rect { fill: none; stroke: currentColor; stroke-width: 3; }
.carousel-progress__track { opacity: 0.28; }
.carousel-progress__stroke { stroke-dasharray: 1; stroke-linecap: round; animation-name: carousel-progress-stroke; }
@keyframes carousel-progress-fill { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@keyframes carousel-progress-stroke { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
</style>
