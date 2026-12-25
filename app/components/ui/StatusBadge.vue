<script setup lang="ts">
/**
 * 全局统一语义状态徽标（管理端、商户端与业务工作台共用）。
 *
 * 所有色调均绑定 MD3 语义容器与前景令牌，确保亮色与深色模式下对比度一致达标。
 */
export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'primary' | 'neutral'
export type AdminStatusTone = StatusTone

withDefaults(defineProps<{
  tone?: StatusTone
  label?: string
  size?: 'sm' | 'md'
}>(), {
  tone: 'neutral',
  label: undefined,
  size: 'md'
})

const TONE_CLASSES: Record<StatusTone, string> = {
  success: 'bg-[var(--md-custom-color-success-container)] text-[var(--md-custom-color-on-success-container)]',
  warning: 'bg-[var(--md-custom-color-warning-container)] text-[var(--md-custom-color-on-warning-container)]',
  danger: 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]',
  info: 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]',
  primary: 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]',
  neutral: 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)]'
}

const SIZE_CLASSES: Record<'sm' | 'md', string> = {
  sm: 'px-2 py-0.5 text-[11px]',
  md: 'px-2.5 py-0.5 text-xs'
}
</script>

<template>
  <span
    :class="[
      'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full font-semibold leading-5',
      SIZE_CLASSES[size],
      TONE_CLASSES[tone]
    ]"
  >
    <slot>{{ label }}</slot>
  </span>
</template>
