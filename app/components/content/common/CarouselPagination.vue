<script setup lang="ts">
const props = withDefaults(defineProps<{
  items: Array<{ id: string | number; label: string }>
  activeIndex: number
  label: string
  disabled?: boolean
  itemTestId?: string
  indexedTestIds?: boolean
}>(), { disabled: false, itemTestId: undefined, indexedTestIds: false })
const emit = defineEmits<{ select: [index: number] }>()

function select(index: number) {
  if (!props.disabled) emit('select', index)
}
</script>

<template>
  <div class="ui-carousel-pagination" role="group" :aria-label="label">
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
    ><span aria-hidden="true" /><md-ripple :disabled="disabled" /></button>
  </div>
</template>
