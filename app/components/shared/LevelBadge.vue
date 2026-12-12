<script setup lang="ts">
/**
 * 全站统一的纯文字 MD3 等级胶囊标签（Lv.x，不附带图标）：
 * 提供 tonal（全站默认）、filled（当前等级实色高亮）、muted（未解锁灰阶）三种 MD3 语义色阶。
 */
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  level: number
  size?: 'xs' | 'sm' | 'md' | 'lg'
  /** 可选：等级名，例如 "进阶玩家"。不传则只显示 Lv.N */
  name?: string | null
  /** MD3 语义色阶：默认 tonal；等级阶梯图中可用于区分 filled（当前）与 muted（未解锁） */
  tone?: 'tonal' | 'filled' | 'muted'
}>(), {
  size: 'sm',
  name: null,
  tone: 'tonal'
})

const sizeClass = computed(() => {
  if (props.size === 'lg') return 'h-7 px-3 text-xs gap-1.5'
  if (props.size === 'md') return 'h-6 px-2.5 text-xs gap-1'
  if (props.size === 'xs') return 'h-4.5 px-1.5 text-[0.625rem] gap-1'
  return 'h-5 px-2 text-[0.6875rem] gap-1'
})

const toneClass = computed(() => {
  if (props.tone === 'filled') {
    return 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
  }
  if (props.tone === 'muted') {
    return 'bg-[var(--ef-content-card-surface)] text-[var(--md-sys-color-on-surface-variant)]'
  }
  return 'bg-[var(--md-sys-color-primary-container)]/80 text-[var(--md-sys-color-on-primary-container)]'
})
</script>

<template>
  <span
    data-testid="level-badge"
    :data-level="level"
    :class="[
      'inline-flex items-center justify-center rounded-full font-semibold tabular-nums leading-none select-none',
      sizeClass,
      toneClass
    ]"
  >
    <span>Lv.{{ level }}</span>
    <span v-if="name" class="font-medium opacity-90">{{ name }}</span>
  </span>
</template>
