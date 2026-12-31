<script setup lang="ts">
/**
 * 通用表单字段容器：自动生成唯一 id 并通过 <label :for="id"> 与控件建立程序化关联（WCAG H44），
 * 同时导出 errorId / hintId / describedBy / invalid 供控件绑定 aria-invalid 与 aria-describedby，
 * 并通过持久挂载的 FormErrorAlert 播报校验错误（WCAG SC 3.3.1 / SC 4.1.3）。
 */
import { computed, ref, useId, watch } from 'vue'
import FormErrorAlert from './FormErrorAlert.vue'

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
const errorId = computed(() => `${fieldId.value}-error`)
const hintId = computed(() => `${fieldId.value}-hint`)
const hasError = computed(() => Boolean(props.error?.trim()))
const hasHint = computed(() => Boolean(props.hint?.trim()))
const describedBy = computed(() => {
  if (hasError.value) return errorId.value
  if (hasHint.value) return hintId.value
  return undefined
})

const errorAnnouncementKey = ref(0)
watch(() => props.error, (next) => {
  if (next?.trim()) {
    errorAnnouncementKey.value += 1
  }
})
</script>

<template>
  <div class="ui-dialog-field-group">
    <label
      :for="fieldId"
      :class="srOnly ? 'sr-only' : labelClass"
    >
      {{ label }}
    </label>
    <slot
      :id="fieldId"
      :error-id="errorId"
      :hint-id="hintId"
      :described-by="describedBy"
      :invalid="hasError"
    />
    <FormErrorAlert
      :id="errorId"
      :message="error"
      :announcement-key="errorAnnouncementKey"
      variant="dialog"
    />
    <p v-if="!hasError && hasHint" :id="hintId" class="ui-dialog-field__hint m-0">
      {{ hint }}
    </p>
  </div>
</template>
