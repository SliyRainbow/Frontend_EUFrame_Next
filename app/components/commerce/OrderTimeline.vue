<script setup lang="ts">
import { useI18n } from '#imports'
import type { OrderEvent } from '../../features/commerce/model/order'
import { formatOrderTime } from '../../features/commerce/presentation/order'

defineProps<{ events: OrderEvent[] }>()
const { t, locale } = useI18n()
</script>

<template>
  <section class="rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface)] p-5" aria-labelledby="order-timeline-heading">
    <h2 id="order-timeline-heading" class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">{{ t('pages.orders.events') }}</h2>
    <ol v-if="events.length" class="mt-5">
      <li v-for="(event, index) in events" :key="index" data-testid="order-event" class="relative ml-1 border-l border-[var(--md-sys-color-outline-variant)] pb-5 pl-5 last:border-transparent last:pb-0">
        <span class="absolute -left-[5px] top-1.5 size-2 rounded-full" :class="index === events.length - 1 ? 'bg-[var(--md-sys-color-primary)]' : 'bg-[var(--md-sys-color-outline)]'" aria-hidden="true" />
        <p class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
          {{ event.from ? t('pages.orders.eventTransition', { from: t(`pages.orders.status.${event.from.toLowerCase()}`), to: t(`pages.orders.status.${event.to.toLowerCase()}`) }) : t('pages.orders.placed') }}
        </p>
        <p class="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          <time :datetime="event.createdAt">{{ formatOrderTime(event.createdAt, locale) }}</time>
          <span>{{ t(`pages.orders.actor.${event.actor.toLowerCase()}`) }}</span>
        </p>
        <details v-if="event.note" class="mt-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          <summary class="w-fit cursor-pointer rounded py-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-primary)]">{{ t('pages.orders.eventDetails') }}</summary>
          <p class="mt-1 break-all leading-6">{{ event.note }}</p>
        </details>
      </li>
    </ol>
    <p v-else class="mt-4 text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.orders.noEvents') }}</p>
  </section>
</template>
