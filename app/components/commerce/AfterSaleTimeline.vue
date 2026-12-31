<script setup lang="ts">
/**
 * 售后的每一步：谁（买家/店主/平台/系统）在什么时候把它从哪一步推到了哪一步，附带当时写的话。
 *
 * <p>买家与店主的详情页共用，状态名按各自的视角说（买家「等待店主处理」，店主「待答复」）。
 * 两类话不在这里重复：页面别处已经摆出来的（店主的答复、寄回的运单号，由 hiddenNotes 传进来），
 * 以及退款中途的留痕（重新发起、没退成、结果不明）——那里面是支付通道的原话，只按进展类型说一句，
 * 每笔退款的细节看退款记录。</p>
 */
import { useI18n } from '#imports'
import AfterSaleEvidenceGrid from './AfterSaleEvidenceGrid.vue'
import type { AfterSaleEvent } from '../../features/commerce/model/afterSale'
import {
  afterSaleStatusLabel,
  formatAfterSaleTime,
  type AfterSalePerspective
} from '../../features/commerce/presentation/afterSale'

const props = withDefaults(defineProps<{
  events: AfterSaleEvent[]
  perspective: AfterSalePerspective
  /** 页面别处已经展示过的话，时间线里不再重复。 */
  hiddenNotes?: ReadonlyArray<string | null>
  embedded?: boolean
}>(), {
  hiddenNotes: () => [],
  embedded: false
})

const { t, locale } = useI18n()

function title(event: AfterSaleEvent): string {
  if (event.from === null) return t('pages.afterSales.timeline.requested')
  if (event.refundProgress) return t(`pages.afterSales.timeline.refundProgress.${event.refundProgress}`)
  if (event.from === event.to) return t('pages.afterSales.timeline.refundUpdate')
  return t('pages.afterSales.timeline.transition', {
    from: afterSaleStatusLabel(event.from, props.perspective, t),
    to: afterSaleStatusLabel(event.to, props.perspective, t)
  })
}

function visibleNote(event: AfterSaleEvent): string | null {
  if (!event.note || event.from === event.to) return null
  return props.hiddenNotes.includes(event.note) ? null : event.note
}
</script>

<template>
  <section
    data-testid="after-sale-timeline"
    :class="embedded ? 'p-5 sm:px-6' : 'ef-account-panel p-5'"
    aria-labelledby="after-sale-timeline-heading"
  >
    <h2 id="after-sale-timeline-heading" class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
      {{ t('pages.afterSales.timeline.title') }}
    </h2>
    <ol v-if="events.length" :class="embedded ? 'mt-3.5' : 'mt-5'">
      <li
        v-for="(event, index) in events"
        :key="index"
        data-testid="after-sale-event"
        class="relative ml-1 border-l border-slate-200 pb-4 pl-4 last:border-transparent last:pb-0 dark:border-slate-700"
      >
        <span
          class="absolute -left-[4.5px] top-1.5 size-2 rounded-full"
          :class="index === events.length - 1 ? 'bg-[var(--md-sys-color-primary)]' : 'bg-slate-300 dark:bg-slate-600'"
          aria-hidden="true"
        />
        <p class="text-xs font-medium text-[var(--md-sys-color-on-surface)] sm:text-sm">
          {{ title(event) }}
        </p>
        <p class="mt-0.5 flex flex-wrap gap-x-2.5 gap-y-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          <time class="tabular-nums" :datetime="event.createdAt">{{ formatAfterSaleTime(event.createdAt, locale) }}</time>
          <span data-testid="after-sale-event-actor">{{ t(`pages.afterSales.actor.${event.actor.toLowerCase()}`) }}</span>
        </p>
        <p
          v-if="visibleNote(event)"
          data-testid="after-sale-event-note"
          class="mt-1.5 whitespace-pre-line break-words text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]"
        >
          {{ visibleNote(event) }}
        </p>
        <AfterSaleEvidenceGrid
          v-if="event.evidences?.length"
          :evidences="event.evidences"
          :title="title(event)"
          test-id-prefix="after-sale-event-evidence"
        />
      </li>
    </ol>
    <p v-else class="mt-3.5 text-xs text-[var(--md-sys-color-on-surface-variant)] sm:text-sm">
      {{ t('pages.afterSales.timeline.empty') }}
    </p>
  </section>
</template>
