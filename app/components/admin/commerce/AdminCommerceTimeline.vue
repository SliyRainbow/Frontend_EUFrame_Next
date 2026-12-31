<script setup lang="ts">
/**
 * 订单或售后的时间线：每一步从什么状态到什么状态、谁做的、什么时候、留了什么话。
 *
 * <p>订单事件与售后事件同形（from 为 null 是创建本身；from 与 to 相同的是不换状态的留痕，
 * 比如退款没退成、收到了没能入账的钱），这里只按 kind 换一套状态文案。
 * 留痕的话直接展开：平台来这里就是要看「发生过什么」，退款失败的原因就在这些话里。</p>
 */
import { useI18n } from '#imports'
import AfterSaleEvidenceGrid from '../../commerce/AfterSaleEvidenceGrid.vue'
import type { AfterSaleEvidenceView } from '../../../features/commerce/model/afterSale'
import { formatOrderTime } from '../../../features/commerce/presentation/order'

export interface CommerceTimelineEvent {
  from: string | null
  to: string
  actor: string
  note: string | null
  /** 售后退款中途的进展（重新发起、没退成、结果不明）；订单事件与换了状态的记录没有。 */
  refundProgress?: string | null
  createdAt: string
  /** 售后步骤附带的私有凭证图片（订单事件没有）。 */
  evidences?: readonly AfterSaleEvidenceView[]
}

const props = defineProps<{
  events: readonly CommerceTimelineEvent[]
  kind: 'order' | 'afterSale'
  testId?: string
}>()

const { t, locale } = useI18n()

function statusLabel(status: string): string {
  return t(`admin.commerce.${props.kind}Status.${status}`)
}

function title(event: CommerceTimelineEvent): string {
  if (event.from === null) {
    return props.kind === 'order' ? t('admin.commerce.timeline.placed') : t('admin.commerce.timeline.requested')
  }
  if (event.refundProgress) return t(`admin.commerce.timeline.refundProgress.${event.refundProgress}`)
  if (event.from === event.to) return t('admin.commerce.timeline.remark', { status: statusLabel(event.to) })
  return t('admin.commerce.timeline.transition', { from: statusLabel(event.from), to: statusLabel(event.to) })
}
</script>

<template>
  <ol v-if="events.length" class="space-y-0" :data-testid="testId">
    <li
      v-for="(event, index) in events"
      :key="index"
      data-testid="admin-commerce-timeline-event"
      class="relative ml-1 border-l border-[var(--md-sys-color-outline-variant)] pb-4 pl-4 last:border-transparent last:pb-0"
    >
      <span
        class="absolute -left-[5px] top-1.5 size-2 rounded-full"
        :class="index === events.length - 1 ? 'bg-[var(--md-sys-color-primary)]' : 'bg-[var(--md-sys-color-outline)]'"
        aria-hidden="true"
      />
      <p class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
        {{ title(event) }}
      </p>
      <p class="mt-0.5 flex flex-wrap gap-x-3 text-xs text-[var(--md-sys-color-on-surface-variant)]">
        <time :datetime="event.createdAt">{{ formatOrderTime(event.createdAt, locale) }}</time>
        <span>{{ t(`admin.commerce.actor.${event.actor}`) }}</span>
      </p>
      <p
        v-if="event.note"
        class="mt-1 whitespace-pre-line break-words text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]"
      >
        {{ event.note }}
      </p>
      <AfterSaleEvidenceGrid
        v-if="event.evidences?.length"
        :evidences="event.evidences"
        :title="title(event)"
        test-id-prefix="admin-commerce-timeline-evidence"
      />
    </li>
  </ol>
  <p v-else class="text-sm text-[var(--md-sys-color-on-surface-variant)]" :data-testid="testId">
    {{ t('admin.commerce.timeline.empty') }}
  </p>
</template>
