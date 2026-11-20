<script setup lang="ts">
import CarouselProgress from './CarouselProgress.vue'
import type { CarouselAutoplayProgress } from '../../../composables/ui/useCarouselAutoplay'

const props = withDefaults(defineProps<{
  items?: Array<{ id: string | number; label: string }>
  activeIndex?: number
  label: string
  showIndicators?: boolean
  progress?: CarouselAutoplayProgress
  disabled?: boolean
  itemTestId?: string
  indexedTestIds?: boolean
}>(), { items: () => [], activeIndex: 0, showIndicators: true, progress: undefined, disabled: false, itemTestId: undefined, indexedTestIds: false })
const emit = defineEmits<{ select: [index: number] }>()

function select(index: number) {
  if (!props.disabled) emit('select', index)
}
</script>

<template>
  <div class="ui-carousel-pagination" :class="{ 'ui-carousel-pagination--controls-only': !showIndicators }" role="group" :aria-label="label" :style="{ '--carousel-item-count': items.length }">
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
      ><span aria-hidden="true" :class="{ 'has-progress': progress && index === activeIndex }"><CarouselProgress v-if="progress && index === activeIndex" :progress="progress" /></span><md-ripple :disabled="disabled" /></button>
    </div>
    <slot name="next" />
  </div>
</template>
