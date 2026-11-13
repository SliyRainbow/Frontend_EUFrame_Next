<script setup lang="ts">
/**
 * 店面和商户工作台共用的公开评价展示。
 *
 * 匿名评价不展示作者，系统默认好评单独标识；商品信息和回复区域由选项及插槽提供。
 */
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import EvaluationStars from './EvaluationStars.vue'
import EvaluationPhotos from './EvaluationPhotos.vue'
import { safeImageUrl } from '../../composables/ui/useSafeUrl'
import { formatEvaluationDate } from '../../features/commerce/presentation/evaluation'
import type { PublicEvaluation } from '../../features/commerce/model/evaluation'

const props = withDefaults(defineProps<{
  evaluation: PublicEvaluation
  showProduct?: boolean
}>(), { showProduct: false })

const { t, locale } = useI18n()

const avatarFailed = ref(false)
const avatarUrl = computed(() => (avatarFailed.value ? '' : safeImageUrl(props.evaluation.author?.avatar ?? null)))
const authorName = computed(() => {
  if (props.evaluation.systemDefault) return t('pages.market.evaluations.systemDefault')
  return props.evaluation.author?.displayName ?? t('pages.market.evaluations.anonymous')
})
const placeholderIcon = computed(() => {
  if (props.evaluation.systemDefault) return 'i-lucide-badge-check'
  return props.evaluation.author ? 'i-lucide-user' : 'i-lucide-venetian-mask'
})
</script>

<template>
  <article :data-testid="`evaluation-${evaluation.id}`" class="flex gap-3 py-4">
    <span class="relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)]">
      <img v-if="avatarUrl" loading="lazy" decoding="async" :src="avatarUrl" alt="" class="absolute inset-0 size-full object-cover" @error="avatarFailed = true">
      <UIcon v-else :name="placeholderIcon" class="size-4" />
    </span>

    <div class="min-w-0 flex-1 space-y-2">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span data-testid="evaluation-author" class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">{{ authorName }}</span>
        <EvaluationStars :score="evaluation.score" />
        <time class="text-xs text-[var(--md-sys-color-on-surface-variant)]" :datetime="evaluation.createdAt">
          {{ formatEvaluationDate(evaluation.createdAt, locale) }}
        </time>
      </div>

      <p
        v-if="showProduct && evaluation.productTitle"
        data-testid="evaluation-product"
        class="text-xs text-[var(--md-sys-color-primary)]"
      >
        {{ evaluation.productTitle }}
      </p>
      <p v-if="evaluation.skuName" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('pages.market.evaluations.sku', { name: evaluation.skuName }) }}
      </p>

      <p
        v-if="evaluation.content"
        data-testid="evaluation-content"
        class="whitespace-pre-line break-words text-sm leading-relaxed text-[var(--md-sys-color-on-surface)]"
      >{{ evaluation.content }}</p>
      <p v-else data-testid="evaluation-no-text" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
        {{ evaluation.systemDefault ? t('pages.market.evaluations.systemDefaultText') : t('pages.market.evaluations.noText') }}
      </p>

      <EvaluationPhotos :urls="evaluation.imageUrls" />

      <div
        v-if="evaluation.reply"
        data-testid="evaluation-reply"
        class="rounded-[var(--md-sys-shape-small)] bg-[var(--md-sys-color-surface-container)] px-3 py-2 text-sm"
      >
        <span class="font-medium text-[var(--md-sys-color-on-surface)]">{{ t('pages.market.evaluations.reply') }}</span>
        <span class="whitespace-pre-line break-words text-[var(--md-sys-color-on-surface-variant)]">{{ evaluation.reply.content }}</span>
      </div>

      <slot name="footer" />
    </div>
  </article>
</template>
