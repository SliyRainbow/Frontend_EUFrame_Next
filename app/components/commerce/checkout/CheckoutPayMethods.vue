<script setup lang="ts">
/**
 * 结算弹窗右栏的支付方式：余额 / 在线支付 / 积分，每一项都说清能不能用、为什么。
 *
 * <p>不可用的方式照样列出来并置灰、写明原因（余额不足、商品不收积分……），
 * 而不是悄悄藏掉——买家看到"积分支付"不见了，只会以为这个站不支持积分。</p>
 *
 * <p>可用性与应付金额全部来自 model/checkout 的 payMethodOptions，这里只负责画。</p>
 */
import { useI18n } from '#imports'
import type { CheckoutPayMethod, CheckoutWallet, PayMethodOption } from '../../../features/commerce/model/checkout'
import { compareAmounts, formatMoneyAmount } from '../../../utils/amount'

defineProps<{
  options: PayMethodOption[]
  modelValue: CheckoutPayMethod | null
  wallet: CheckoutWallet
  /** 余额与积分还在取：先画骨架，免得选中项在取回之后跳一下。 */
  loading: boolean
}>()

const emit = defineEmits<{ 'update:modelValue': [method: CheckoutPayMethod] }>()

const { t } = useI18n()

const ICONS: Record<CheckoutPayMethod, string> = {
  BALANCE: 'i-lucide-wallet',
  CASH: 'i-lucide-qr-code',
  POINTS: 'i-lucide-coins'
}

function keyOf(method: CheckoutPayMethod): string {
  return method.toLowerCase()
}

/** 这一项下面那行小字：可用时说余额/积分还剩多少，不可用时说为什么。 */
function detailOf(option: PayMethodOption, wallet: CheckoutWallet): string {
  const key = keyOf(option.method)
  if (option.reason === 'unsupported') return t('pages.checkout.methods.unsupported')
  const values = {
    amount: wallet.balance === null ? '—' : formatMoneyAmount(wallet.balance),
    points: wallet.points ?? '—'
  }
  if (option.reason === 'insufficient') {
    // 现金类付法里夹着积分商品时，缺的可能是积分而不是余额
    const shortOfPoints = option.quote !== null && option.quote.points > 0
      && wallet.points !== null && (compareAmounts(String(wallet.points), String(option.quote.points)) ?? -1) < 0
    return shortOfPoints
      ? t('pages.checkout.methods.points.insufficient', values)
      : t(`pages.checkout.methods.${key}.insufficient`, values)
  }
  return t(`pages.checkout.methods.${key}.available`, values)
}
</script>

<template>
  <section data-testid="checkout-pay-methods" class="space-y-2">
    <h3 class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
      {{ t('pages.checkout.payment') }}
    </h3>

    <div v-if="loading" class="space-y-2" aria-hidden="true">
      <div v-for="index in 3" :key="index" class="ef-shimmer h-12 rounded-[var(--md-sys-shape-medium)]" />
    </div>

    <div v-else role="radiogroup" :aria-label="t('pages.checkout.payment')" class="space-y-1.5">
      <label
        v-for="option in options"
        :key="option.method"
        :data-testid="`checkout-pay-${keyOf(option.method)}`"
        :class="[
          'flex items-center gap-3 rounded-[var(--md-sys-shape-medium)] border px-3 py-2 transition-colors',
          option.method === modelValue
            ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-surface-container)]'
            : 'border-[var(--md-sys-color-outline-variant)]',
          option.available ? 'cursor-pointer hover:bg-[var(--md-sys-color-surface-container)]' : 'cursor-not-allowed opacity-60'
        ]"
      >
        <UIcon :name="ICONS[option.method]" class="size-5 shrink-0 text-[var(--md-sys-color-primary)]" />
        <span class="min-w-0 flex-1">
          <span class="block text-sm font-medium text-[var(--md-sys-color-on-surface)]">
            {{ t(`pages.checkout.methods.${keyOf(option.method)}.label`) }}
          </span>
          <span :data-testid="`checkout-pay-${keyOf(option.method)}-detail`" class="block text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ detailOf(option, wallet) }}
          </span>
          <span
            v-if="option.available && option.method !== 'POINTS' && option.quote && option.quote.points > 0"
            class="block text-xs text-[var(--md-sys-color-on-surface-variant)]"
          >
            {{ t('pages.checkout.pointsAlso', { points: option.quote.points }) }}
          </span>
        </span>
        <md-radio
          name="checkout-pay-method"
          :aria-label="t(`pages.checkout.methods.${keyOf(option.method)}.label`)"
          :checked="option.method === modelValue || undefined"
          :disabled="!option.available || undefined"
          @change="emit('update:modelValue', option.method)"
        />
      </label>
    </div>
  </section>
</template>
