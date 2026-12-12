<script setup lang="ts">
import { computed } from 'vue'
import { navigateTo, useI18n } from '#imports'
import OrderPrice from './OrderPrice.vue'
import type { PassOrder } from '../../features/account/api/orders'
import { durationLabel, expiryLabel } from '../../features/system-shop/presentation/walletPrice'

const props = defineProps<{ order: PassOrder }>()
const { t, locale } = useI18n()

const passExpiryValue = computed(() => {
  if (props.order.expiresAt === null) return expiryLabel(null, true, locale.value, t)
  const time = new Date(props.order.expiresAt)
  if (!Number.isFinite(time.getTime())) return '—'
  return new Intl.DateTimeFormat(locale.value, { year: 'numeric', month: '2-digit', day: '2-digit' }).format(time)
})

function formatDateTime(iso: string | null): string {
  if (!iso) return '—'
  const ts = Date.parse(iso)
  if (!Number.isFinite(ts)) return iso
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
</script>

<template>
  <article :data-testid="`orders-pass-${order.id}`" class="ef-account-panel overflow-hidden">
    <header class="flex flex-wrap items-center gap-2.5 border-b border-slate-100 px-5 py-3.5 text-sm dark:border-slate-800">
      <span class="inline-flex items-center gap-2 font-semibold text-[var(--md-sys-color-on-surface)]">
        <span class="grid size-5 shrink-0 place-items-center rounded-full bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]">
          <UIcon name="i-lucide-badge-check" class="size-3.5" />
        </span>
        <span>{{ t('contentPass.title') }}</span>
      </span>
      <span class="hidden text-slate-300 dark:text-slate-700 sm:inline" aria-hidden="true">·</span>
      <span class="break-all text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.orders.orderNoLabel') }} <span class="font-mono tabular-nums">{{ order.purchaseNo }}</span></span>
      <span class="ml-auto inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">{{ t('pages.orders.status.fulfilled') }}</span>
    </header>

    <div class="flex items-center gap-3.5 px-5 py-3.5">
      <div class="grid size-14 shrink-0 place-items-center rounded-[var(--md-sys-shape-medium)] bg-[var(--ef-content-card-surface)] text-[var(--md-sys-color-primary)] sm:size-16">
        <UIcon name="i-lucide-sparkles" class="size-6" />
      </div>
      <div class="min-w-0 flex-1">
        <p class="line-clamp-1 text-sm font-semibold text-[var(--md-sys-color-on-surface)]">{{ order.name }}</p>
        <div class="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          <span class="inline-flex items-center rounded-md bg-[var(--ef-content-card-surface)] px-2 py-0.5">
            {{ durationLabel(order.durationDays, t) }}
          </span>
          <span>
            {{ order.expiryKnown ? t('pages.orders.passExpiry', { expiry: passExpiryValue }) : t('pages.orders.passExpiryUnknown') }}
          </span>
        </div>
      </div>
    </div>

    <footer class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-[var(--ef-content-card-surface)]/45 px-5 py-3 text-sm dark:border-slate-800">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
        <time class="tabular-nums" :datetime="order.createdAt">{{ formatDateTime(order.createdAt) }}</time>
      </div>

      <div class="ml-auto flex flex-wrap items-center gap-2">
        <span
          v-if="order.paymentMethod === 'REDEMPTION'"
          class="mr-1 inline-flex items-center gap-1 rounded-full bg-[var(--ef-content-card-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--md-sys-color-primary)]"
        >
          <UIcon name="i-lucide-ticket" class="size-3.5" />
          <span>{{ t('contentPass.history.redemption') }}</span>
        </span>
        <div v-else class="mr-1 flex items-baseline gap-1.5">
          <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.orders.paidAmount') }}</span>
          <OrderPrice
            :amount="order.paymentMethod === 'POINTS' ? null : order.paidAmount"
            :points="order.paymentMethod === 'POINTS' ? order.paidPoints : null"
            class="text-base font-bold text-[var(--md-sys-color-primary)] sm:text-lg"
          />
        </div>
        <md-text-button
          :data-testid="`pass-order-detail-${order.id}`"
          @click="navigateTo('/account/content-pass')"
        >
          {{ t('pages.orders.detail') }}
        </md-text-button>
      </div>
    </footer>
  </article>
</template>
