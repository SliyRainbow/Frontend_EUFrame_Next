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
  /** 可选跳转链接，传入后整张卡片可点击进入对应视图 */
  to?: string
}>()

const toneToBg: Record<'blue' | 'amber' | 'emerald' | 'rose' | 'slate', string> = {
  blue: 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]',
  amber: 'bg-[var(--md-custom-color-warning-container)] text-[var(--md-custom-color-on-warning-container)]',
  emerald: 'bg-[var(--md-custom-color-success-container)] text-[var(--md-custom-color-on-success-container)]',
  rose: 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]',
  slate: 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)]'
}
</script>

<template>
  <NuxtLink
    v-if="to"
    :to="to"
    class="group flex items-center gap-4 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-5 transition-colors hover:bg-[var(--md-sys-color-surface-container)]"
  >
    <span
      v-if="icon"
      :class="['grid size-12 shrink-0 place-items-center rounded-xl', toneToBg[tone ?? 'blue']]"
    >
      <UIcon :name="icon" class="size-6" />
    </span>
    <div class="min-w-0 flex-1">
      <div class="flex items-center justify-between gap-2 text-sm text-[var(--md-sys-color-on-surface-variant)]">
        <span class="truncate">{{ label }}</span>
        <UIcon name="i-lucide-arrow-up-right" class="size-4 shrink-0 opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--md-sys-color-primary)] group-hover:opacity-100" />
      </div>
      <div class="mt-1 text-2xl font-extrabold text-[var(--md-sys-color-on-surface)]">{{ value }}</div>
      <div v-if="hint" class="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ hint }}</div>
      <slot />
    </div>
  </NuxtLink>
  <div
    v-else
    class="flex items-center gap-4 rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-5"
  >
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
