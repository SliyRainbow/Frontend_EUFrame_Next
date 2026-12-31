<script setup lang="ts">
/**
 * 买家订单履约追踪与收货信息一体区（参考京东/淘宝订单详情黄金履约位）。
 *
 * 1. 置顶直接展示最新一条人性化订单/物流进展快照（已发货时内联承运商与物流查询链接），不折叠关键进展；
 * 2. 历史节点按时间倒序（最新在上）收纳于「更多进度」展开轴中，不暴露底层支付通道流水号，也不再设置生硬的「查看记录详情」二级折叠；
 * 3. 收货人姓名、电话与地址同区紧随其下，形成完整的「货在哪 + 寄往哪」履约闭环。
 */
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import TrackingLink from './TrackingLink.vue'
import type { Order, OrderEvent } from '../../features/commerce/model/order'
import { formatShippingAddress } from '../../features/commerce/model/order'
import { formatOrderTime } from '../../features/commerce/presentation/order'

const props = defineProps<{
  order: Order
  events: OrderEvent[]
}>()

const { t, locale } = useI18n()
const expanded = ref(true)

interface TrackingMilestone {
  key: string
  headline: string
  actorLabel: string
  detail: string | null
  createdAt: string
}

function buildMilestone(event: OrderEvent, index: number, isLatest: boolean): TrackingMilestone {
  const actorLabel = t(`pages.orders.actor.${event.actor.toLowerCase()}`)
  if (event.from === null && event.to === 'PENDING_PAYMENT') {
    return {
      key: `${index}-${event.createdAt}`,
      headline: t('pages.orders.placed'),
      actorLabel,
      detail: null,
      createdAt: event.createdAt
    }
  }
  if (event.to === 'PAID') {
    return {
      key: `${index}-${event.createdAt}`,
      headline: isLatest
        ? `${t('pages.orders.paymentConfirmed')}，${t('pages.orders.shipment.notShipped')}`
        : t('pages.orders.paymentConfirmed'),
      actorLabel,
      // 付款事件的 note 往往是支付网关流水号或底层状态字样，不对买家裸露
      detail: null,
      createdAt: event.createdAt
    }
  }
  if (event.to === 'SHIPPED') {
    return {
      key: `${index}-${event.createdAt}`,
      headline: t('pages.orders.shipped'),
      actorLabel,
      detail: props.order.shipment?.merchantNote
        ? `${t('pages.orders.shipment.note')}：${props.order.shipment.merchantNote}`
        : null,
      createdAt: event.createdAt
    }
  }
  if (event.to === 'FULFILLED') {
    return {
      key: `${index}-${event.createdAt}`,
      headline: t('pages.orders.completed'),
      actorLabel,
      detail: null,
      createdAt: event.createdAt
    }
  }
  if (event.to === 'CANCELLED') {
    const reason = props.order.cancelReason || event.note
    return {
      key: `${index}-${event.createdAt}`,
      headline: `${t('pages.orders.status.cancelled')}${event.from ? `（${t('pages.orders.eventTransition', { from: t(`pages.orders.status.${event.from.toLowerCase()}`), to: t('pages.orders.status.cancelled') })}）` : ''}`,
      actorLabel,
      detail: reason ? t('pages.orders.cancelReason', { reason }) : null,
      createdAt: event.createdAt
    }
  }
  if (event.to === 'REFUNDED') {
    return {
      key: `${index}-${event.createdAt}`,
      headline: t('pages.orders.statusHint.refunded'),
      actorLabel,
      detail: null,
      createdAt: event.createdAt
    }
  }
  return {
    key: `${index}-${event.createdAt}`,
    headline: event.from
      ? t('pages.orders.eventTransition', {
          from: t(`pages.orders.status.${event.from.toLowerCase()}`),
          to: t(`pages.orders.status.${event.to.toLowerCase()}`)
        })
      : t(`pages.orders.status.${event.to.toLowerCase()}`),
    actorLabel,
    detail: null,
    createdAt: event.createdAt
  }
}

/** 倒序排列：最新一条进展始终置顶，符合电商物流追踪阅读习惯。 */
const milestones = computed<TrackingMilestone[]>(() => {
  if (props.events.length > 0) {
    const lastIdx = props.events.length - 1
    return props.events.map((ev, idx) => buildMilestone(ev, idx, idx === lastIdx)).reverse()
  }
  // 极端情况下无事件流水时，以订单当前状态兜底生成一条快照
  const fallbackTime = props.order.cancelledAt ?? props.order.paidAt ?? props.order.createdAt
  return [{
    key: 'fallback',
    headline: t(`pages.orders.statusHint.${props.order.status.toLowerCase()}`),
    actorLabel: t('pages.orders.actor.system'),
    detail: null,
    createdAt: fallbackTime
  }]
})

const latest = computed(() => milestones.value[0]!)
const history = computed(() => milestones.value.slice(1))

const trackingIcon = computed(() => {
  if (props.order.status === 'SHIPPED' || props.order.shipment?.trackingNo) return 'i-lucide-truck'
  if (props.order.status === 'FULFILLED') return 'i-lucide-package-check'
  if (props.order.status === 'CANCELLED' || props.order.status === 'REFUNDED') return 'i-lucide-info'
  return 'i-lucide-package'
})
</script>

<template>
  <section
    data-testid="order-tracking"
    class="border-t border-slate-100 bg-[var(--ef-content-card-surface)]/30 px-5 py-3.5 dark:border-slate-800"
    :aria-label="t('pages.orders.events')"
  >
    <!-- 订单/物流进展时间轴：所有节点共用左侧 w-8 图标轴线，正文与时间/角色严格同列对齐 -->
    <ol class="space-y-0">
      <li
        data-testid="order-event"
        class="relative flex items-start gap-3"
        :class="expanded && history.length > 0 ? 'pb-2.5' : ''"
      >
        <span
          v-if="expanded && history.length > 0"
          aria-hidden="true"
          class="absolute bottom-0 left-4 top-[34px] -translate-x-1/2 border-l border-slate-200/90 dark:border-slate-700"
        />
        <div class="relative z-10 mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-[var(--md-sys-color-primary-container)]/65 text-[var(--md-sys-color-primary)]">
          <UIcon :name="trackingIcon" class="size-4" />
        </div>

        <div class="min-w-0 flex-1 flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm">
              <span class="font-semibold text-[var(--md-sys-color-on-surface)]">{{ latest.headline }}</span>
              <span
                v-if="order.shipment?.trackingNo"
                data-testid="order-detail-tracking"
                class="inline-flex items-center text-xs font-medium text-[var(--md-sys-color-primary)]"
              >
                <TrackingLink :carrier="order.shipment.carrier" :tracking-no="order.shipment.trackingNo" />
              </span>
            </div>
            <p v-if="latest.detail" class="mt-0.5 break-words text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ latest.detail }}
            </p>
            <p class="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              <time class="tabular-nums" :datetime="latest.createdAt">{{ formatOrderTime(latest.createdAt, locale) }}</time>
              <span aria-hidden="true">·</span>
              <span>{{ latest.actorLabel }}</span>
            </p>
          </div>

          <button
            v-if="history.length > 0"
            type="button"
            data-testid="order-tracking-toggle"
            :aria-expanded="expanded"
            class="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-[var(--md-sys-color-primary)] transition hover:bg-[var(--md-sys-color-primary-container)]/45"
            @click="expanded = !expanded"
          >
            <span>{{ t('pages.orders.events') }}</span>
            <UIcon
              name="i-lucide-chevron-down"
              class="size-3.5 transition-transform duration-200"
              :class="expanded ? 'rotate-180' : ''"
            />
          </button>
        </div>
      </li>

      <li
        v-for="(item, idx) in history"
        v-show="expanded"
        :key="item.key"
        data-testid="order-event"
        class="relative flex items-start gap-3 text-xs"
        :class="idx < history.length - 1 ? 'pb-2' : ''"
      >
        <span
          aria-hidden="true"
          class="absolute left-4 top-0 -translate-x-1/2 border-l border-slate-200/90 dark:border-slate-700"
          :class="idx < history.length - 1 ? 'bottom-0' : 'h-2'"
        />
        <div class="relative z-10 flex w-8 shrink-0 justify-center pt-1">
          <span
            class="size-2 rounded-full bg-slate-300 ring-2 ring-[var(--md-sys-color-surface)] dark:bg-slate-600"
            aria-hidden="true"
          />
        </div>
        <div class="min-w-0 flex-1">
          <p class="font-medium leading-4 text-[var(--md-sys-color-on-surface-variant)]">
            {{ item.headline }}
          </p>
          <p v-if="item.detail" class="mt-0.5 break-words text-[var(--md-sys-color-on-surface-variant)]">
            {{ item.detail }}
          </p>
          <p class="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-[var(--ef-text-muted)]">
            <time class="tabular-nums" :datetime="item.createdAt">{{ formatOrderTime(item.createdAt, locale) }}</time>
            <span aria-hidden="true">·</span>
            <span>{{ item.actorLabel }}</span>
          </p>
        </div>
      </li>
    </ol>

    <!-- 收货人信息（与订单/物流追踪合为一处履约卡片，避免首尾割裂） -->
    <div
      v-if="order.shipment"
      data-testid="order-detail-shipment"
      class="mt-3 flex items-start gap-3 border-t border-slate-200/60 pt-3 dark:border-slate-700/60"
    >
      <div class="mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-white/80 text-[var(--md-sys-color-on-surface-variant)] dark:bg-slate-800/80">
        <UIcon name="i-lucide-map-pin" class="size-4" />
      </div>
      <div class="min-w-0 flex-1 text-xs sm:text-sm">
        <p class="font-medium text-[var(--md-sys-color-on-surface)]">
          {{ order.shipment.receiverName }}
          <span class="ml-1.5 font-normal tabular-nums text-[var(--md-sys-color-on-surface-variant)]">{{ order.shipment.receiverPhone }}</span>
        </p>
        <p class="mt-0.5 min-w-0 break-words text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]">
          {{ formatShippingAddress(order.shipment) }}
        </p>
        <p
          v-if="order.shipment.merchantNote && order.status !== 'SHIPPED'"
          class="mt-0.5 min-w-0 break-words text-xs text-[var(--md-sys-color-on-surface-variant)]"
        >
          {{ t('pages.orders.shipment.note') }}：{{ order.shipment.merchantNote }}
        </p>
      </div>
    </div>
  </section>
</template>
