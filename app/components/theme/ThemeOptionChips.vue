<script setup lang="ts" generic="T extends string | number">
/**
 * 单选的一排选项（原生按钮 + 共享 `.ui-chip` 样式，遵循 WAI-ARIA Radio Group 模式）。
 */
import UIcon from '../ui/UIcon.vue'
import { useRadiogroup } from '../../composables/ui/useRadiogroup'

const props = defineProps<{
  options: readonly { value: T, label: string }[]
  /** 这组选项是什么，给读屏软件 */
  label: string
  testIdPrefix: string
}>()

const model = defineModel<T>({ required: true })

const {
  radiogroupRef,
  radiogroupAttrs,
  optionAttrs,
  onKeydown
} = useRadiogroup<T>({
  keys: () => props.options.map(option => option.value),
  activeKey: model,
  onSelect: (value) => { model.value = value }
})
</script>

<template>
  <div
    ref="radiogroupRef"
    v-bind="radiogroupAttrs"
    :aria-label="label"
    class="ui-chip-group"
    @keydown="onKeydown"
  >
    <button
      v-for="option in options"
      :key="String(option.value)"
      type="button"
      v-bind="optionAttrs(option.value)"
      :data-testid="`${testIdPrefix}-${String(option.value).toLowerCase()}`"
      class="ui-chip"
      :class="{ 'ui-chip--selected': model === option.value }"
      @click="model = option.value"
    >
      <UIcon
        v-if="model === option.value"
        name="i-lucide-check"
        class="size-3.5 shrink-0"
        aria-hidden="true"
      />
      <span>{{ option.label }}</span>
      <md-ripple />
    </button>
  </div>
</template>
