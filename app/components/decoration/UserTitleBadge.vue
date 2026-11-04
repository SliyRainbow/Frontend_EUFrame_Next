<script setup lang="ts">
/**
 * 昵称旁的头衔徽章。颜色由头衔色在固定色调上推出：浅色模式深字浅底、深色模式浅字深底，
 * 不论管理员选了什么颜色都看得清。没有头衔（title 为空）时什么都不画。
 */
import { computed } from 'vue'
import type { TitleLook } from '../../features/decoration/model/decoration'
import { titleBadgeStyle } from '../../features/decoration/presentation/decoration'

const props = defineProps<{ title: Pick<TitleLook, 'text' | 'color'> | null | undefined }>()

const style = computed(() => (props.title ? titleBadgeStyle(props.title.color) : undefined))
</script>

<template>
  <span
    v-if="title"
    data-testid="user-title-badge"
    class="user-title-badge inline-flex shrink-0 items-center rounded-[var(--md-sys-shape-small)] px-1.5 text-[0.6875rem] font-semibold leading-[1.125rem]"
    :style="style"
  >{{ title.text }}</span>
</template>

<style scoped>
.user-title-badge {
  color: var(--title-fg-light);
  background-color: var(--title-bg-light);
}

:global(.dark) .user-title-badge {
  color: var(--title-fg-dark);
  background-color: var(--title-bg-dark);
}
</style>
