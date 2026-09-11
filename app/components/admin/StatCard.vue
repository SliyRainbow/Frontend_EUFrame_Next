<script setup lang="ts">
/**
 * 仪表盘单个统计卡。
 *
 * Slot：默认 slot 用于自定义底部状态（如趋势 / 链接），常规场景只需传 props 即可。
 */
defineProps<{
  label: string
  value: string | number
  /** lucide 图标 name，留空则不渲染图标列 */
  icon?: string
  /** 额外的辅助文本，如对比同比、单位等 */
  hint?: string
  /** 主题色调；默认蓝。仅影响 icon 圆角块底色。 */
  tone?: 'blue' | 'amber' | 'emerald' | 'rose' | 'slate'
}>()

const toneToBg: Record<'blue' | 'amber' | 'emerald' | 'rose' | 'slate', string> = {
  blue: 'bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-300',
  amber: 'bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-300',
  emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-300',
  rose: 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-300',
  slate: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300'
}
</script>

<template>
  <div class="flex items-center gap-4 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-5">
    <span
      v-if="icon"
      :class="['grid size-12 shrink-0 place-items-center rounded-xl', toneToBg[tone ?? 'blue']]"
    >
      <UIcon :name="icon" class="size-6" />
    </span>
    <div class="min-w-0 flex-1">
      <div class="text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ label }}</div>
      <div class="mt-1 text-2xl font-extrabold text-[var(--md-sys-color-on-surface)]">{{ value }}</div>
      <div v-if="hint" class="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ hint }}</div>
      <slot />
    </div>
  </div>
</template>
