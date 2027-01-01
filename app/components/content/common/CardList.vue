<script setup lang="ts" generic="T">
import { computed, onMounted, ref, watch } from 'vue'
import { useGsapReveal } from '../../../composables/ui/useGsapReveal'
import { useReducedMotion } from '../../../composables/ui/useReducedMotion'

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

const listRoot = ref<HTMLElement | { $el?: unknown } | null>(null)
const reducedMotion = useReducedMotion()
const { entering: feedEntering, reveal: revealInitialItems } = useGsapReveal(listRoot, {
  enabled: () => props.animated,
  selector: ':scope > .card-list-item',
  reducedMotion
})

watch(() => props.items.length, () => {
  void revealInitialItems()
}, { flush: 'post' })

onMounted(() => {
  void revealInitialItems()
})
</script>

<template>
  <TransitionGroup
    v-if="animated"
    ref="listRoot"
    tag="div"
    name="card-list"
    :css="!reducedMotion"
    data-testid="card-list"
    :class="[containerClass, feedEntering ? 'card-list-stage-entering' : '']"
  >
    <div v-for="(item, idx) in items" :key="(item as { id?: string }).id ?? idx" class="card-list-item">
      <slot :item="item" :index="idx" />
    </div>
  </TransitionGroup>
  <div v-else ref="listRoot" data-testid="card-list" :class="containerClass">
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
    opacity var(--ui-duration-enter) var(--md-motion-emphasized-decelerate),
    transform var(--ui-duration-enter) var(--md-motion-emphasized-decelerate);
}
.card-list-leave-active {
  transition: opacity var(--ui-duration-exit) var(--md-motion-emphasized-accelerate);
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
  transition: transform var(--ui-duration-enter) var(--md-motion-emphasized);
}
.card-list-stage-entering > .card-list-item {
  opacity: 0;
}
@media (prefers-reduced-motion: reduce) {
  .card-list-enter-active,
  .card-list-leave-active,
  .card-list-move { transition: none; }
  .card-list-enter-from { transform: none; }
}
</style>
