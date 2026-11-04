<script setup lang="ts">
/**
 * 一档在卖的通行证套餐：分级、时长、标价，以及买下会怎样（开通到哪天、续到哪天、升级后到哪天）。
 * 不能买的照样列出来，写明为什么（已永久拥有、持有更高分级、未满 18 周岁……），没有按钮。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { PassPlanOffer } from '../../features/content-pass/model/content-pass'
import {
  planActionLabel,
  ratingHint,
  ratingLabel,
  unavailableLabel
} from '../../features/content-pass/presentation/content-pass'
import { durationLabel, expiryLabel, priceSummary } from '../../features/system-shop/presentation/wallet-price'

const props = defineProps<{ offer: PassPlanOffer }>()

const emit = defineEmits<{ buy: [offer: PassPlanOffer] }>()

const { t, locale } = useI18n()

const outcome = computed(() => (props.offer.change === null
  ? null
  : t('contentPass.plan.result', { expiry: expiryLabel(props.offer.resultingExpiresAt, true, locale.value, t) })))
</script>

<template>
  <article
    data-testid="content-pass-plan"
    :data-plan-id="offer.id"
    class="flex flex-col gap-2 rounded-[var(--ef-card-radius-xl)] bg-[var(--ef-content-card-surface)] p-4"
  >
    <div class="flex items-start justify-between gap-2">
      <div class="min-w-0">
        <h3 class="truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)]">{{ offer.name }}</h3>
        <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ ratingLabel(offer.rating, t) }} · {{ durationLabel(offer.durationDays, t) }}
        </p>
      </div>
      <span
        v-if="offer.ageAttestationRequired"
        data-testid="content-pass-plan-adult"
        class="shrink-0 rounded-full bg-[var(--md-sys-color-error-container)] px-2 py-0.5 text-xs font-medium text-[var(--md-sys-color-on-error-container)]"
      >18+</span>
    </div>
    <p class="text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">{{ offer.description || ratingHint(offer.rating, t) }}</p>
    <p data-testid="content-pass-plan-price" class="text-base font-bold tabular-nums text-[var(--md-sys-color-primary)]">
      {{ priceSummary(offer, t) }}
    </p>

    <div class="mt-auto space-y-2 pt-1">
      <template v-if="offer.change">
        <p data-testid="content-pass-plan-outcome" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ outcome }}</p>
        <md-filled-tonal-button :data-testid="`content-pass-buy-${offer.id}`" @click="emit('buy', offer)">
          {{ planActionLabel(offer, t) }}
        </md-filled-tonal-button>
      </template>
      <p
        v-else-if="offer.unavailableReason"
        data-testid="content-pass-plan-unavailable"
        class="text-xs text-[var(--md-sys-color-on-surface-variant)]"
      >{{ unavailableLabel(offer.unavailableReason, t) }}</p>
    </div>
  </article>
</template>
