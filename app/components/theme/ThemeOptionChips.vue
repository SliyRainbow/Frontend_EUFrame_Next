<script setup lang="ts" generic="T extends string | number">
/**
 * 单选的一排选项（Material 的 filter chip）。
 *
 * 选中状态只听 v-model：点击时拦下 chip 自己的翻转，再改 v-model——否则再点一次已选中的那个，
 * chip 会自己变成未选中，与 v-model 对不上。
 */
defineProps<{
  options: readonly { value: T; label: string }[]
  /** 这组选项是什么，给读屏软件 */
  label: string
  testIdPrefix: string
}>()

const model = defineModel<T>({ required: true })

function choose(event: Event, value: T) {
  event.preventDefault()
  model.value = value
}
</script>

<template>
  <md-chip-set role="radiogroup" :aria-label="label">
    <md-filter-chip
      v-for="option in options"
      :key="String(option.value)"
      :data-testid="`${testIdPrefix}-${String(option.value).toLowerCase()}`"
      :label="option.label"
      :selected="model === option.value || undefined"
      :aria-checked="model === option.value"
      role="radio"
      @click="choose($event, option.value)"
    />
  </md-chip-set>
</template>
