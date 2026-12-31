<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from '#imports'
import UIcon from '../../ui/UIcon.vue'
import { useReducedMotion } from '../../../composables/ui/useReducedMotion'
import CarouselProgress from './CarouselProgress.vue'
import type { CarouselAutoplayProgress } from '../../../composables/ui/useCarouselAutoplay'

const props = withDefaults(defineProps<{
  items?: Array<{ id: string | number, label: string }>
  activeIndex?: number
  label: string
  showIndicators?: boolean
  progress?: CarouselAutoplayProgress
  disabled?: boolean
  itemTestId?: string
  indexedTestIds?: boolean
  autoplayPaused?: boolean
  showPauseToggle?: boolean
}>(), {
  items: () => [],
  activeIndex: 0,
  showIndicators: true,
  progress: undefined,
  disabled: false,
  itemTestId: undefined,
  indexedTestIds: false,
  autoplayPaused: false,
  showPauseToggle: false
})
const emit = defineEmits<{ select: [index: number], togglePause: [] }>()
const { t } = useI18n()
const reducedMotion = useReducedMotion()
const showPause = computed(() => props.showPauseToggle && !reducedMotion.value && (!props.showIndicators || props.items.length > 1))

function select(index: number) {
  if (!props.disabled) emit('select', index)
}

function togglePause() {
  if (!props.disabled) emit('togglePause')
}
</script>

<template>
  <div
    class="ui-carousel-pagination"
    :class="{ 'ui-carousel-pagination--controls-only': !showIndicators, 'ui-carousel-pagination--has-pause': showPause }"
    role="group"
    :aria-label="label"
    :style="{ '--carousel-item-count': items.length }"
  >
    <slot name="previous" />
    <div v-if="showIndicators" class="ui-carousel-pagination__items">
      <button
        v-for="(item, index) in items"
        :key="item.id"
        type="button"
        class="ui-carousel-pagination__button"
        :data-testid="itemTestId ? (indexedTestIds ? `${itemTestId}-${index}` : itemTestId) : undefined"
        :data-active="index === activeIndex"
        :aria-label="item.label"
        :aria-pressed="index === activeIndex"
        :disabled="disabled"
        @click="select(index)"
      >
        <span aria-hidden="true" :class="{ 'has-progress': progress && index === activeIndex }"><CarouselProgress v-if="progress && index === activeIndex" :progress="progress" /></span><md-ripple :disabled="disabled" />
      </button>
    </div>
    <slot name="next" />
    <span v-if="showPause" class="ui-carousel-pagination__pause">
      <button
        type="button"
        class="ui-icon-button ui-icon-button--tonal ui-carousel-pagination__toggle"
        data-testid="carousel-autoplay-toggle"
        :aria-label="autoplayPaused ? t('common.carousel.resumeAutoplay') : t('common.carousel.pauseAutoplay')"
        :aria-pressed="autoplayPaused"
        :disabled="disabled"
        @click="togglePause"
      >
        <UIcon :name="autoplayPaused ? 'i-lucide-play' : 'i-lucide-pause'" class="size-5" aria-hidden="true" />
        <md-ripple :disabled="disabled" />
      </button>
    </span>
  </div>
</template>
