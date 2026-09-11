<script setup lang="ts">
/**
 * 管理端列表搜索框。
 *
 * 外观走全站统一的 `.md-search-field`（见 main.css）：40px 药丸 + 左图标，
 * 与公开站顶栏搜索一致，而不是 MD3 默认那个 56px 带浮动标签的表单控件——
 * 后者摆在筛选栏里过重，也和站内其它输入框不像一家。
 *
 * 交互只有两件事：回车提交、有内容时给一个清除按钮（清除即刻回到未筛选列表）。
 * 不配"搜索"按钮：列表页的搜索是即时意图，多一个按钮就多一次点击。
 * 不设 maxlength——MD3 会因此渲染 "0 / N" 字符计数器，把药丸下面撑出一行。
 */
import { useI18n } from '#imports'

const props = withDefaults(defineProps<{
  modelValue: string
  placeholder?: string
  disabled?: boolean
  testId?: string
  ariaLabel?: string
}>(), {
  placeholder: '',
  disabled: false,
  testId: 'admin-search',
  ariaLabel: ''
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  /** 回车或清除后触发，参数是最终关键词（清除时为空串） */
  search: [value: string]
}>()

const { t } = useI18n()

function onInput(event: Event) {
  emit('update:modelValue', (event.target as EventTarget & { value?: string }).value ?? '')
}

function clear() {
  emit('update:modelValue', '')
  emit('search', '')
}
</script>

<!-- Material Web components expose native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <md-filled-text-field
    class="md-search-field admin-search-field"
    :data-testid="testId"
    :placeholder="placeholder"
    :aria-label="ariaLabel || placeholder"
    :value="modelValue"
    :disabled="disabled"
    @input="onInput"
    @keydown.enter="emit('search', props.modelValue)"
  >
    <UIcon slot="leading-icon" name="i-lucide-search" />
    <md-icon-button
      v-if="modelValue"
      slot="trailing-icon"
      type="button"
      :data-testid="`${testId}-clear`"
      :aria-label="t('admin.common.clearSearch')"
      @click="clear"
    >
      <UIcon name="i-lucide-x" class="size-4" />
    </md-icon-button>
  </md-filled-text-field>
</template>

<style scoped>
.admin-search-field {
  width: 100%;
  max-width: 320px;
}

@media (max-width: 700px) {
  .admin-search-field { max-width: none; }
}
</style>
