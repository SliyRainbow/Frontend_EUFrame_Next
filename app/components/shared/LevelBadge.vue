<script setup lang="ts">
/**
 * 按等级区间配色的共享徽章，统一展示 Lv.N，并提供三种尺寸。
 */
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  level: number
  size?: 'sm' | 'md' | 'lg'
  /** 可选：等级名，例如 "进阶玩家"。不传则只显示 Lv.N */
  name?: string | null
}>(), {
  size: 'sm',
  name: null
})

const sizeClass = computed(() => {
  if (props.size === 'lg') return 'h-7 px-2.5 text-sm'
  if (props.size === 'md') return 'h-6 px-2 text-xs'
  return 'h-5 px-1.5 text-[0.6875rem]'
})

/**
 * 4 档配色，与等级中心阶梯图、闪电胶囊同步。
 *   1-3   emerald 绿（萌新）
 *   4-6   sky/cyan 青蓝（活跃）
 *   7-9   violet 紫（资深）
 *   10+   rose 粉（核心 / 最高梯度）
 *
 * 单色浅底 + 深色文字，比渐变更克制；dark 模式同样反向。
 */
const tierClass = computed(() => {
  const lv = props.level
  if (lv <= 3) return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
  if (lv <= 6) return 'bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300'
  if (lv <= 9) return 'bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300'
  return 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
})
</script>

<template>
  <span
    data-testid="level-badge"
    :data-level="level"
    :class="[
      'inline-flex items-center gap-1 rounded-md font-bold tabular-nums',
      sizeClass,
      tierClass
    ]"
  >
    <span>Lv.{{ level }}</span>
    <span v-if="name" class="font-semibold opacity-90">{{ name }}</span>
  </span>
</template>
