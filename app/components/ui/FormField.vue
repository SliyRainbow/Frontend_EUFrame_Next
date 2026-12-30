<script setup lang="ts">
/**
 * 通用表单字段容器：自动生成唯一 id 并通过 <label :for="id"> 与控件建立程序化关联（WCAG H44）。
 * 保持领域无关，仅依赖 Vue 核心 API。
 */
import { computed, useId } from 'vue'

const props = withDefaults(defineProps<{
  label: string
  id?: string
  srOnly?: boolean
  hint?: string
  error?: string
  labelClass?: string
}>(), {
  id: '',
  srOnly: false,
  hint: '',
  error: '',
  labelClass: 'ui-dialog-field-label'
})

const generatedId = useId()
const fieldId = computed(() => props.id || generatedId)
</script>

<template>
  <div class="ui-dialog-field-group">
    <label
      :for="fieldId"
      :class="srOnly ? 'sr-only' : labelClass"
    >
      {{ label }}
    </label>
    <slot :id="fieldId" />
    <p v-if="error" class="ui-dialog-error">{{ error }}</p>
    <p v-else-if="hint" class="ui-dialog-field__hint m-0">{{ hint }}</p>
  </div>
</template>
