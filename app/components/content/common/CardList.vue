<script setup lang="ts" generic="T">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  items: T[]
  variant?: 'list' | 'grid'
  /** grid 排版的列/行间距类，默认 gap-3（12px）；页面可按需传更大的值 */
  gridGapClass?: string
  /**
   * 启用 TransitionGroup 让新增卡片淡入上抬、位移卡片走 FLIP 动画。
   * 只在 grid 排版下安全——columns 多列布局不支持 absolute 定位的 move 动画。
   */
  animated?: boolean
}>(), {
  variant: 'list',
  gridGapClass: 'gap-3',
  animated: false
})

const containerClass = computed(() =>
  props.variant === 'grid'
    ? `grid grid-cols-1 ${props.gridGapClass} sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4`
    : 'space-y-3'
)
</script>

<template>
  <TransitionGroup
    v-if="animated"
    tag="div"
    name="card-list"
    data-testid="card-list"
    :class="containerClass"
  >
    <div v-for="(item, idx) in items" :key="(item as { id?: string }).id ?? idx" class="card-list-item">
      <slot :item="item" :index="idx" />
    </div>
  </TransitionGroup>
  <div v-else data-testid="card-list" :class="containerClass">
    <template v-for="(item, idx) in items" :key="(item as { id?: string }).id ?? idx">
      <slot :item="item" :index="idx" />
    </template>
  </div>
</template>

<style scoped>
/* 新卡淡入上抬：与 page transition 同款 cubic-bezier，节奏一致。
   离场不做位移——loadMore 场景里只 append 不删，离场动画一般触发不到，
   保留 opacity 让万一用到也不突兀。 */
.card-list-enter-active {
  transition:
    opacity 320ms cubic-bezier(0.32, 0.72, 0, 1),
    transform 320ms cubic-bezier(0.32, 0.72, 0, 1);
}
.card-list-leave-active {
  transition: opacity 200ms ease-out;
  position: absolute;
}
.card-list-enter-from {
  opacity: 0;
  transform: translateY(12px);
}
.card-list-leave-to {
  opacity: 0;
}
/* FLIP move：剩余卡片重排时走过渡动画，不是瞬间跳位 */
.card-list-move {
  transition: transform 320ms cubic-bezier(0.32, 0.72, 0, 1);
}
</style>
