<script setup lang="ts">
/**
 * 表单错误提示原语：始终挂载在 DOM 中的无障碍实时区域（ARIA19）。
 *
 * 空消息时以 `sr-only` 保持挂载且不占布局空间，有错误时按场景切换内联、弹窗或横幅样式，
 * 以便 NVDA、JAWS 与 VoiceOver 可靠播报动态插入及重复触发的校验或接口错误。
 */
import { computed } from 'vue'

export type FormErrorAlertVariant = 'inline' | 'dialog' | 'banner'

const props = withDefaults(defineProps<{
  id: string
  message?: string | null
  variant?: FormErrorAlertVariant
  testId?: string
  announcementKey?: number
}>(), {
  message: '',
  variant: 'inline',
  testId: undefined,
  announcementKey: 0
})

const normalizedMessage = computed(() => props.message?.trim() ?? '')
const hasMessage = computed(() => normalizedMessage.value.length > 0)

const variantClass = computed(() => {
  if (props.variant === 'dialog') {
    return 'ui-dialog-error'
  }
  if (props.variant === 'banner') {
    return 'rounded-xl bg-[var(--md-sys-color-error-container)] px-4 py-2.5 text-sm font-medium text-[var(--md-sys-color-on-error-container)]'
  }
  return 'text-sm text-red-500'
})
</script>

<template>
  <p
    :id="id"
    role="alert"
    aria-atomic="true"
    :data-testid="testId || undefined"
    :class="hasMessage ? variantClass : 'sr-only'"
  >
    <span v-if="hasMessage" :key="announcementKey">{{ normalizedMessage }}</span>
  </p>
</template>
