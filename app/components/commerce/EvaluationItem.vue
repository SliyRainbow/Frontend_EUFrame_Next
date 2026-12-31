<script setup lang="ts">
/**
 * 店面和商户工作台共用的公开评价展示。
 *
 * 匿名评价隐去作者并展示匿名图标；非匿名的系统默认好评正常展示买家头像与昵称，并附带默认好评标识与说明。
 */
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import EvaluationStars from './EvaluationStars.vue'
import EvaluationPhotos from './EvaluationPhotos.vue'
import { safeImageUrl } from '../../utils/safeUrl'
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
  if (props.evaluation.author?.displayName) return props.evaluation.author.displayName
  if (props.evaluation.anonymous) return t('pages.market.evaluations.anonymous')
  if (props.evaluation.systemDefault) return t('pages.market.evaluations.systemDefault')
  return t('pages.market.evaluations.anonymous')
})
const placeholderIcon = computed(() => {
  if (props.evaluation.author) return 'i-lucide-user'
  if (props.evaluation.anonymous) return 'i-lucide-venetian-mask'
  return props.evaluation.systemDefault ? 'i-lucide-badge-check' : 'i-lucide-venetian-mask'
})
</script>

<template>
  <article :data-testid="`evaluation-${evaluation.id}`" class="flex gap-3 py-4">
    <span class="relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)]">
      <img v-if="avatarUrl" loading="lazy" decoding="async" :src="avatarUrl" alt="" class="absolute inset-0 size-full object-cover" @error="avatarFailed = true">
      <UIcon v-else :name="placeholderIcon" class="size-4" />
    </span>

    <div class="min-w-0 flex-1 space-y-2">
      <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span data-testid="evaluation-author" class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">{{ authorName }}</span>
        <EvaluationStars :score="evaluation.score" />
        <span
          v-if="evaluation.systemDefault && evaluation.author"
          data-testid="evaluation-default-badge"
          class="rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2 py-0.5 text-[11px] leading-none text-[var(--md-sys-color-on-surface-variant)]"
        >
          {{ t('pages.market.evaluations.systemDefault') }}
        </span>
        <time class="text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]" :datetime="evaluation.createdAt">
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
      >
        {{ evaluation.content }}
      </p>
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
