<script setup lang="ts">
/**
 * 等级徽章。简洁风：单色背景 + Lv.数字，无 icon、无渐变、无 ring。
 *
 * 设计要点：
 *   - 文案统一为 "Lv.N"（首字母大写、带点），与等级中心主标题 "Lv.1" 风格一致
 *   - 颜色按 4 档梯度走：1-3 / 4-6 / 7-9 / 10+，让用户能"一眼看出梯度"
 *     梯度本身是等级感的来源，不能丢；其它装饰（icon / 渐变 / ring）反而抢戏
 *   - 三个 size 都不带 icon，更克制：列表角标、个人主页、等级中心都用同一套视觉
 *
 * 使用：
 *   <LevelBadge :level="user.level" />              // sm 默认
 *   <LevelBadge :level="user.level" size="md" />    // 个人主页
 *   <LevelBadge :level="user.level" size="lg" />    // 等级中心 / 大型展示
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
