<script setup lang="ts">
/**
 * 一条公开评价：作者、星数、日期、所购规格、正文、晒图、商家回复。
 *
 * <p>商品页与商户后台共用。作者为 null 时显示「匿名买家」——服务端对匿名评价
 * 根本不下发作者，这里没有"藏"的动作，也就没有藏漏的可能。</p>
 *
 * <p>系统默认好评另起一种呈现：署名处写「系统默认好评」、正文说明它是怎么来的——
 * 它不是买家的话，不能长得像买家写的评价（也不能像"只打了分没写字"的买家）。</p>
 *
 * <p>{@code showProduct} 给商户后台用：一页里混着多件商品的评价，要标出评的是哪件。
 * {@code footer} 插槽留给商户的回复表单，组件本身不认识"回复"这个动作。</p>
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
      <img v-if="avatarUrl" :src="avatarUrl" alt="" class="absolute inset-0 size-full object-cover" @error="avatarFailed = true">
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
