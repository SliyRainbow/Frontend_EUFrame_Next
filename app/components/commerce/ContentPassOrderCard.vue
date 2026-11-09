<script setup lang="ts">
import { useI18n } from '#imports'
import type { PassOrder } from '../../features/account/api/account-orders'
import { durationLabel, expiryLabel } from '../../features/system-shop/presentation/wallet-price'

defineProps<{ order: PassOrder }>()
const { t, locale } = useI18n()
</script>

<template>
  <article :data-testid="`orders-pass-${order.id}`" class="rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface)] p-4">
    <header class="flex flex-wrap items-center gap-2 text-sm">
      <span class="break-all font-medium">{{ t('pages.orders.orderNo', { no: order.purchaseNo }) }}</span>
      <span class="ml-auto rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">{{ t('pages.orders.status.fulfilled') }}</span>
    </header>
    <p class="mt-2 text-sm">{{ order.name }} · {{ durationLabel(order.durationDays, t) }}</p>
    <footer class="mt-3 flex flex-wrap items-center gap-3 text-sm">
      <span class="font-semibold tabular-nums">{{ order.paymentMethod === 'REDEMPTION' ? t('contentPass.history.redemption') : order.paymentMethod === 'POINTS' ? t('pages.market.card.points', { points: order.paidPoints }) : t('pages.market.card.money', { amount: order.paidAmount }) }}</span>
      <time class="text-xs text-[var(--md-sys-color-on-surface-variant)]" :datetime="order.createdAt">{{ new Date(order.createdAt).toLocaleString(locale) }}</time>
    </footer>
    <details class="mt-3 text-sm">
      <summary class="w-fit cursor-pointer text-[var(--md-sys-color-primary)]">{{ t('pages.orders.detail') }}</summary>
      <p class="mt-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ order.expiryKnown ? t('pages.orders.passExpiry', { expiry: expiryLabel(order.expiresAt, true, locale, t) }) : t('pages.orders.passExpiryUnknown') }}</p>
      <NuxtLink to="/account/content-pass" class="mt-2 inline-block text-[var(--md-sys-color-primary)]">{{ t('contentPass.title') }}</NuxtLink>
    </details>
  </article>
</template>
