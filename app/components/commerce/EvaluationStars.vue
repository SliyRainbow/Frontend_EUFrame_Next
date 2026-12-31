<script setup lang="ts">
/**
 * 五颗星：只读展示，或（editable 时）打分输入。
 *
 * <p>两种形态共用一个组件，是因为它们长得必须一样——买家打分时看到的星，
 * 就是提交后别人在商品页上看到的星。输入形态按 WAI-ARIA 的 radiogroup 实现：
 * 每颗星是一个 radio，方向键可以调分，读屏器会念出"4 星，满意"而不是"按钮"。</p>
 *
 * <p>实心 / 空心用 mdi 的 star 与 star-outline（与 ArticleActionRail 同一套图标），
 * 不用 lucide：lucide 的星只有描边，做不出"已选中"的实心。</p>
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import { useRadiogroup } from '../../composables/ui/useRadiogroup'

const props = withDefaults(defineProps<{
  score: number
  editable?: boolean
  size?: 'sm' | 'md' | 'lg'
}>(), {
  editable: false,
  size: 'sm'
})

const emit = defineEmits<{ 'update:score': [value: number] }>()

const { t } = useI18n()

const STARS = [1, 2, 3, 4, 5] as const
const sizeClass = computed(() => ({ sm: 'size-3.5', md: 'size-5', lg: 'size-7' })[props.size])

function choose(value: number) {
  if (props.editable) emit('update:score', value)
}

/** radiogroup 的方向键约定：左/下减一，右/上加一，停在 1–5 之间，并同步焦点到新选中的星。 */
const {
  radiogroupRef,
  radiogroupAttrs,
  optionAttrs,
  onKeydown
} = useRadiogroup<number>({
  keys: STARS,
  activeKey: () => (props.score >= 1 && props.score <= 5 ? props.score : null),
  wrap: false,
  invertVertical: true,
  isDisabled: () => !props.editable,
  onSelect: choose
})
</script>

<template>
  <div
    v-if="editable"
    ref="radiogroupRef"
    v-bind="radiogroupAttrs"
    data-testid="evaluation-stars-input"
    class="inline-flex items-center gap-1"
    :aria-label="t('pages.market.evaluations.scoreLabel')"
    @keydown="onKeydown"
  >
    <button
      v-for="value in STARS"
      :key="value"
      type="button"
      v-bind="optionAttrs(value)"
      :data-testid="`evaluation-star-${value}`"
      :aria-label="t('pages.market.evaluations.scoreOption', { score: value, name: t(`pages.market.evaluations.scoreNames.${value}`) })"
      class="rounded-full p-0.5 text-[var(--md-custom-color-rating)] transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)]"
      @click="choose(value)"
    >
      <UIcon :name="value <= score ? 'i-mdi-star' : 'i-mdi-star-outline'" :class="sizeClass" />
    </button>
  </div>
  <span
    v-else
    data-testid="evaluation-stars"
    class="inline-flex items-center text-[var(--md-custom-color-rating)]"
    role="img"
    :aria-label="t('pages.market.evaluations.scoreOption', { score, name: t(`pages.market.evaluations.scoreNames.${score}`) })"
  >
    <UIcon
      v-for="value in STARS"
      :key="value"
      :name="value <= score ? 'i-mdi-star' : 'i-mdi-star-outline'"
      :class="sizeClass"
    />
  </span>
</template>
