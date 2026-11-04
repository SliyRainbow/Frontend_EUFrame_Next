<script setup lang="ts">
/**
 * 订单行上的评价格：评过了显示自己的星数、屏蔽状态与商家回复；没评过显示「评价」按钮。
 *
 * <p>被屏蔽的评价照实告诉作者本人（连同平台给的理由）：商品页上已经看不到它了，
 * 不说的话买家只会以为评价"丢了"。商家回复也在这里看——买家不会为了看回复专门去翻商品页。</p>
 */
import { useI18n } from '#imports'
import EvaluationStars from './EvaluationStars.vue'
import { formatEvaluationDate } from '../../features/commerce/presentation/evaluation'
import type { MyEvaluation } from '../../features/commerce/model/evaluation'

defineProps<{
  lineId: string
  /** 这一行上我的评价；null 表示还没评。 */
  evaluation: MyEvaluation | null
  /** 能不能评：商品已被删除的行评不了（评价要挂在商品上）。 */
  evaluable: boolean
}>()

const emit = defineEmits<{ evaluate: [] }>()

const { t, locale } = useI18n()
</script>

<template>
  <div
    v-if="evaluation"
    :data-testid="`order-line-evaluation-${lineId}`"
    class="mt-3 space-y-2 rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container-low)] px-3 py-2.5 text-xs"
  >
    <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-[var(--md-sys-color-on-surface-variant)]">
      <EvaluationStars :score="evaluation.score" />
      <span class="font-medium text-[var(--md-sys-color-on-surface)]">
        {{ evaluation.systemDefault ? t('pages.market.evaluations.systemDefault') : t('pages.orders.evaluation.evaluated') }}
      </span>
      <time :datetime="evaluation.createdAt">{{ formatEvaluationDate(evaluation.createdAt, locale) }}</time>
      <span v-if="evaluation.anonymous">· {{ t('pages.orders.evaluation.anonymous') }}</span>
    </div>
    <p v-if="evaluation.content" class="line-clamp-2 whitespace-pre-line break-words text-sm text-[var(--md-sys-color-on-surface)]">{{ evaluation.content }}</p>
    <p
      v-if="evaluation.hidden"
      :data-testid="`order-line-evaluation-hidden-${lineId}`"
      role="status"
      class="flex items-start gap-1.5 text-[var(--md-sys-color-error)]"
    >
      <UIcon name="i-lucide-eye-off" class="mt-px size-3.5 shrink-0" />
      <span class="break-words">
        {{ t('pages.orders.evaluation.hidden') }}
        <template v-if="evaluation.hiddenReason">{{ t('pages.orders.evaluation.hiddenReason', { reason: evaluation.hiddenReason }) }}</template>
      </span>
    </p>
    <p v-if="evaluation.reply" class="break-words text-[var(--md-sys-color-on-surface-variant)]">
      <span class="font-medium text-[var(--md-sys-color-on-surface)]">{{ t('pages.market.evaluations.reply') }}</span>{{ evaluation.reply.content }}
    </p>
  </div>
  <div v-else-if="evaluable" class="mt-3 flex justify-end">
    <md-outlined-button :data-testid="`order-line-evaluate-${lineId}`" @click="emit('evaluate')">
      <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- the Material Web custom element reads the native slot. -->
      <UIcon slot="icon" name="i-lucide-message-square-heart" class="size-4" />
      {{ t('pages.orders.evaluation.evaluate') }}
    </md-outlined-button>
  </div>
</template>
