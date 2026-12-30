<script setup lang="ts" generic="T extends string">
/**
 * 轻量胶囊式标签切换栏：基于 `useTablist` 提供完整的 WAI-ARIA Tabs 键盘导航、流动 `tabindex` 与面板联动 ID。
 */
import { useTablist, type TablistOrientation } from '../../composables/ui/useTablist'

export interface UiTabItem<K extends string = string> {
  key: K
  label: string
  icon?: string
  disabled?: boolean
  testId?: string
}

const props = withDefaults(defineProps<{
  items: readonly UiTabItem<T>[]
  modelValue: T
  label: string
  idPrefix?: string
  orientation?: TablistOrientation
  isPanelMounted?: (key: T) => boolean
  panelIdFor?: (key: T) => string | undefined
  testId?: string
}>(), {
  idPrefix: undefined,
  orientation: 'horizontal',
  isPanelMounted: undefined,
  panelIdFor: undefined,
  testId: 'ui-tabs'
})

const emit = defineEmits<{
  'update:modelValue': [value: T]
}>()

const {
  tablistRef,
  tabId,
  panelId,
  tablistAttrs,
  tabAttrs,
  panelAttrs,
  onKeydown,
  focusTab
} = useTablist<T>({
  keys: () => props.items.map(item => item.key),
  activeKey: () => props.modelValue,
  onSelect: (key) => {
    if (key !== props.modelValue) {
      emit('update:modelValue', key)
    }
  },
  idPrefix: () => props.idPrefix,
  orientation: () => props.orientation,
  isPanelMounted: props.isPanelMounted,
  isDisabled: key => Boolean(props.items.find(item => item.key === key)?.disabled),
  panelIdFor: props.panelIdFor
})

defineExpose({
  tabId,
  panelId,
  panelAttrs,
  focusTab
})
</script>

<template>
  <div
    ref="tablistRef"
    v-bind="tablistAttrs"
    :aria-label="label"
    :data-testid="testId"
    class="flex flex-wrap gap-1.5 rounded-2xl bg-[var(--md-sys-color-surface-container)] p-1.5"
    @keydown="onKeydown"
  >
    <button
      v-for="item in items"
      :key="item.key"
      type="button"
      v-bind="tabAttrs(item.key)"
      :disabled="item.disabled"
      :data-testid="item.testId ?? `${testId}-${item.key}`"
      class="inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 sm:flex-initial"
      :class="modelValue === item.key
        ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] shadow-xs'
        : 'text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)]'"
      @click="emit('update:modelValue', item.key)"
    >
      <UIcon v-if="item.icon" :name="item.icon" class="size-3.5 shrink-0" />
      <span>{{ item.label }}</span>
    </button>
  </div>
</template>
