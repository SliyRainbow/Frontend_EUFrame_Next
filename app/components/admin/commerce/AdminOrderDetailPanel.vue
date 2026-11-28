<script setup lang="ts">
/**
 * 平台后台订单详情面板（右侧滑出抽屉与独立详情页共用）：
 * 统一采用左标签、右数值的对齐轴线，隐藏无数据的空流水区块（无现金支付/无售后/无退款时不渲染空卡片），
 * 仅在存在异常未入账收款（UNAPPLIED）或失败/待核对退款时展示处置引导。
 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import AdminCommerceStatus from './AdminCommerceStatus.vue'
import AdminCommerceTimeline from './AdminCommerceTimeline.vue'
import AdminCopyableText from './AdminCopyableText.vue'
import BuyerAvatar from '../../commerce/BuyerAvatar.vue'
import MerchantAvatar from '../../commerce/MerchantAvatar.vue'
import OrderAmountSummary from '../../commerce/OrderAmountSummary.vue'
import OrderLineThumbnail from '../../commerce/OrderLineThumbnail.vue'
import TrackingLink from '../../commerce/TrackingLink.vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { ApiError } from '../../../services/http'
import { fetchAdminOrder } from '../../../features/commerce/api/order-admin'
import type { AdminOrderDetail } from '../../../features/commerce/model/order-admin'
import {
  formatShippingAddress,
  isCashPayable,
  isPointsPayable,
  type Order,
  type OrderLine
} from '../../../features/commerce/model/order'
import type { AfterSale, Refund } from '../../../features/commerce/model/after-sale'
import { formatOrderTime } from '../../../features/commerce/presentation/order'
import { formatMoneyAmount } from '../../../utils/amount'
import { isValidId } from '../../../utils/id'

const props = defineProps<{
  orderId: string
}>()

const emit = defineEmits<{
  filterMerchant: [merchantId: string]
}>()

const PAGE = 'admin.orders.detail'

const { t, locale } = useI18n()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
const { sessionKey } = useAuthSession()

const detail = ref<AdminOrderDetail | null>(null)
const pending = ref(true)
const failed = ref(false)
const identity = computed(() => JSON.stringify([sessionKey.value, props.orderId]))
const reads = useRequestScope(identity)

const order = computed(() => detail.value?.order ?? null)
const quantity = computed(() => order.value?.lines.reduce((sum, line) => sum + line.quantity, 0) ?? 0)

function resetState() {
  detail.value = null
  failed.value = false
  pending.value = isValidId(props.orderId)
}

async function load() {
  const id = props.orderId
  if (!isValidId(id)) {
    pending.value = false
    detail.value = null
    failed.value = false
    return
  }
  const request = reads.begin(true)
  pending.value = true
  failed.value = false
  detail.value = null
  try {
    const result = await fetchAdminOrder(id, { apiBase, signal: request.signal })
    if (!request.current()) return
    detail.value = result
  } catch (error) {
    if (!request.current()) return
    if (error instanceof ApiError) {
      error.silent = true
      if (error.status === 404) return
    }
    failed.value = true
    feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

watch(identity, () => {
  resetState()
  void load()
}, { immediate: true })

function money(amount: string | null): string {
  return t('admin.commerce.money', { amount: formatMoneyAmount(amount) })
}

function points(value: number | null): string {
  return t('admin.commerce.points', { points: value ?? 0 })
}

function priceOptions(amount: string | null, pts: number | null): string {
  const parts: string[] = []
  if (amount !== null) parts.push(money(amount))
  if (pts !== null) parts.push(points(pts))
  return parts.join(t('admin.commerce.or')) || money('0')
}

function lineTotal(line: OrderLine): string {
  if (order.value?.paymentMethod === 'POINTS') return points(line.lineTotalPoints)
  if (order.value?.paymentMethod !== null) return money(line.lineTotalAmount)
  const parts: string[] = []
  if (line.unitPriceAmount !== null) parts.push(money(line.lineTotalAmount))
  if (line.unitPricePoints !== null) parts.push(points(line.lineTotalPoints))
  return parts.join(t('admin.commerce.or'))
}

function totalLabel(target: Order): string {
  if (target.paymentMethod === 'POINTS') return points(target.totalPoints)
  if (target.paymentMethod !== null) return money(target.totalAmount)
  const parts: string[] = []
  if (isCashPayable(target)) parts.push(money(target.totalAmount))
  if (isPointsPayable(target)) parts.push(points(target.totalPoints))
  return parts.join(t('admin.commerce.or')) || money(target.totalAmount)
}

function afterSaleValue(sale: AfterSale): string {
  return sale.paymentMethod === 'POINTS' ? points(sale.refundPoints) : money(sale.refundAmount)
}

function refundValue(refund: Refund): string {
  return refund.method === 'POINTS' ? points(refund.points) : money(refund.amount)
}

function refundDeskLink(refund: Refund): string | null {
  if (refund.status === 'UNKNOWN') return '/admin/commerce/refunds'
  if (refund.status === 'FAILED') return '/admin/commerce/refunds?tab=failed'
  return null
}

function time(iso: string | null): string {
  return formatOrderTime(iso, locale.value)
}

function onMerchantClick(event: MouseEvent, merchantId: string) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
  emit('filterMerchant', merchantId)
}
</script>

<template>
  <div data-testid="admin-order-detail-panel" class="space-y-3.5">
    <div
      v-if="pending"
      data-testid="admin-order-detail-skeleton"
      class="space-y-3.5"
      aria-hidden="true"
    >
      <div class="ef-shimmer h-36 w-full rounded-[var(--md-sys-shape-large)]" />
      <div class="ef-shimmer h-44 w-full rounded-[var(--md-sys-shape-large)]" />
      <div class="ef-shimmer h-32 w-full rounded-[var(--md-sys-shape-large)]" />
    </div>

    <LoadErrorState
      v-else-if="failed"
      :message="t('admin.common.operationFailed')"
      retry-test-id="admin-order-detail-retry"
      @retry="load"
    />

    <div
      v-else-if="!detail || !order"
      data-testid="admin-order-detail-missing"
      class="rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-lowest)] p-10 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]"
    >
      {{ t(`${PAGE}.missing`) }}
    </div>

    <template v-else>
      <!-- 概要卡片：顶部单号 + 状态 + 实付金额，下方统一左右对齐键值列表 -->
      <section
        data-testid="admin-order-detail-summary"
        class="rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-lowest)] p-4 sm:p-5"
      >
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex min-w-0 items-center gap-2">
            <AdminCopyableText
              :value="order.orderNo"
              :label="t(`${PAGE}.orderNo`)"
              test-id="admin-order-detail-order-no"
              prominent
            />
            <AdminCommerceStatus kind="order" :status="order.status" />
          </div>
          <div class="flex items-baseline gap-2">
            <span
              v-if="order.paymentMethod"
              class="rounded-full bg-[var(--md-sys-color-surface-container)] px-2.5 py-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]"
            >
              {{ t(`admin.commerce.paymentMethod.${order.paymentMethod}`) }}
            </span>
            <span v-else class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('admin.orders.unpaid') }}
            </span>
            <strong data-testid="admin-order-detail-total" class="text-lg font-bold tabular-nums text-[var(--md-sys-color-primary)]">
              {{ totalLabel(order) }}
            </strong>
          </div>
        </div>

        <dl class="mt-3.5 space-y-2.5 border-t border-[var(--md-sys-color-outline-variant)]/50 pt-3.5 text-xs sm:text-sm">
          <div class="flex items-center justify-between gap-4">
            <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.merchant`) }}</dt>
            <dd class="min-w-0">
              <span class="order-party-pill">
                <MerchantAvatar :src="order.merchantAvatarUrl" :name="order.merchantName" size="xs" />
                <NuxtLink
                  :to="`/admin/commerce/orders?merchantId=${order.merchantId}`"
                  class="order-party-pill__link"
                  @click="onMerchantClick($event, order.merchantId)"
                >{{ order.merchantName ?? t('admin.commerce.unknownMerchant', { id: order.merchantId }) }}<UIcon name="i-lucide-arrow-up-right" class="size-3 shrink-0 opacity-65" /></NuxtLink>
              </span>
            </dd>
          </div>

          <div class="flex items-center justify-between gap-4">
            <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.buyer`) }}</dt>
            <dd class="min-w-0">
              <NuxtLink :to="`/admin/users/${order.buyerUserId}`" class="order-party-pill order-party-pill--interactive">
                <BuyerAvatar :src="order.buyerAvatarUrl" :name="order.buyerName" size="xs" />
                <span v-if="order.buyerName" class="min-w-0 truncate font-medium text-[var(--md-sys-color-on-surface)]">
                  {{ order.buyerName }}
                  <span class="ml-1 font-mono font-normal text-[var(--md-sys-color-on-surface-variant)]">UID {{ order.buyerUserId }}</span>
                </span>
                <span v-else class="font-mono font-medium text-[var(--md-sys-color-on-surface)]">{{ t('admin.commerce.userId', { id: order.buyerUserId }) }}</span>
              </NuxtLink>
            </dd>
          </div>

          <div class="flex items-baseline justify-between gap-4">
            <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.createdAt`) }}</dt>
            <dd class="font-mono text-xs tabular-nums text-[var(--md-sys-color-on-surface)]">{{ time(order.createdAt) }}</dd>
          </div>

          <div v-if="order.paidAt" class="flex items-baseline justify-between gap-4">
            <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.paidAt`) }}</dt>
            <dd class="font-mono text-xs tabular-nums text-[var(--md-sys-color-on-surface)]">{{ time(order.paidAt) }}</dd>
          </div>

          <div v-if="order.cancelledAt" class="flex items-baseline justify-between gap-4">
            <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.cancelled`) }}</dt>
            <dd class="min-w-0 break-words text-right text-xs text-[var(--md-sys-color-on-surface)]">
              <span class="font-mono tabular-nums">{{ time(order.cancelledAt) }}</span>
              <template v-if="order.cancelReason"> · {{ order.cancelReason }}</template>
            </dd>
          </div>
        </dl>
      </section>

      <!-- 关联售后（仅在存在售后记录时显示，避免常态空卡片堆积） -->
      <section
        v-if="detail.afterSales.length"
        data-testid="admin-order-detail-after-sales"
        class="space-y-3 rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-lowest)] p-4 text-sm sm:p-5"
      >
        <h3 class="flex items-center gap-2 text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
          <UIcon name="i-lucide-heart-handshake" class="size-4 text-[var(--md-sys-color-primary)]" />
          {{ t(`${PAGE}.afterSales.title`) }}
        </h3>
        <ul class="divide-y divide-[var(--md-sys-color-outline-variant)]/50">
          <li
            v-for="sale in detail.afterSales"
            :key="sale.id"
            class="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
          >
            <div class="min-w-0 space-y-0.5">
              <div class="flex flex-wrap items-center gap-2">
                <AdminCommerceStatus kind="afterSale" :status="sale.status" />
                <span class="font-medium text-[var(--md-sys-color-on-surface)]">
                  {{ t(`admin.commerce.afterSaleType.${sale.type}`) }} · {{ afterSaleValue(sale) }}
                </span>
              </div>
              <p class="font-mono text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
                {{ t(`${PAGE}.afterSales.createdAt`, { time: time(sale.createdAt) }) }}
              </p>
            </div>
            <NuxtLink
              :to="`/admin/commerce/after-sales?id=${sale.id}`"
              :data-testid="`admin-order-detail-after-sale-${sale.id}`"
              class="admin-action-link admin-action-link--sm"
            >
              {{ sale.status === 'ESCALATED' ? t(`${PAGE}.afterSales.decide`) : t(`${PAGE}.afterSales.view`) }}
              <UIcon name="i-lucide-chevron-right" class="size-3.5" />
            </NuxtLink>
          </li>
        </ul>
      </section>

      <!-- 商品明细：成交快照 -->
      <section
        data-testid="admin-order-detail-lines"
        class="space-y-3 rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-lowest)] p-4 sm:p-5"
      >
        <h3 class="flex items-center gap-2 text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
          <UIcon name="i-lucide-shopping-bag" class="size-4 text-[var(--md-sys-color-primary)]" />
          {{ t(`${PAGE}.lines`, { count: quantity }) }}
        </h3>
        <ul class="divide-y divide-[var(--md-sys-color-outline-variant)]/50">
          <li
            v-for="line in order.lines"
            :key="line.id"
            :data-testid="`admin-order-detail-line-${line.id}`"
            class="flex items-center justify-between gap-3 py-2.5 text-sm first:pt-0 last:pb-0"
          >
            <div class="flex min-w-0 items-center gap-3">
              <OrderLineThumbnail :src="line.imageUrl" :alt="line.productTitle" size="md" fallback-icon="i-lucide-package" />
              <div class="min-w-0">
                <p class="truncate font-semibold text-[var(--md-sys-color-on-surface)]">{{ line.productTitle }}</p>
                <p class="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  {{ line.skuName }} · {{ priceOptions(line.unitPriceAmount, line.unitPricePoints) }} × {{ line.quantity }}
                </p>
              </div>
            </div>
            <span class="shrink-0 font-semibold tabular-nums text-[var(--md-sys-color-on-surface)]">{{ lineTotal(line) }}</span>
          </li>
        </ul>
        <OrderAmountSummary :order="order" class="border-t border-[var(--md-sys-color-outline-variant)]/50 pt-3" />
      </section>

      <!-- 收货与物流：与概要和金额拆分完全对齐的左标签/右值列表 -->
      <section
        data-testid="admin-order-detail-shipment"
        class="space-y-3 rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-lowest)] p-4 text-sm sm:p-5"
      >
        <h3 class="flex items-center gap-2 text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
          <UIcon name="i-lucide-map-pin" class="size-4 text-[var(--md-sys-color-primary)]" />
          {{ t(`${PAGE}.shipment.title`) }}
        </h3>
        <dl v-if="order.shipment" class="space-y-2.5 text-xs sm:text-sm">
          <div class="flex items-baseline justify-between gap-4">
            <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.shipment.receiver`) }}</dt>
            <dd class="text-right font-medium text-[var(--md-sys-color-on-surface)]">
              {{ order.shipment.receiverName }}
              <span class="ml-1 font-mono font-normal text-[var(--md-sys-color-on-surface-variant)]">{{ order.shipment.receiverPhone }}</span>
            </dd>
          </div>
          <div class="flex items-baseline justify-between gap-4">
            <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.shipment.address`) }}</dt>
            <dd class="min-w-0 break-words text-right text-[var(--md-sys-color-on-surface)]">
              {{ formatShippingAddress(order.shipment) }}
              <span v-if="order.shipment.postalCode" class="ml-1 font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">({{ order.shipment.postalCode }})</span>
            </dd>
          </div>
          <div class="flex items-center justify-between gap-4 border-t border-[var(--md-sys-color-outline-variant)]/50 pt-2.5">
            <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.shipment.tracking`) }}</dt>
            <dd class="text-right">
              <TrackingLink
                v-if="order.shipment.carrier"
                :carrier="order.shipment.carrier"
                :tracking-no="order.shipment.trackingNo"
              />
              <span v-else class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.shipment.notShipped`) }}</span>
            </dd>
          </div>
          <div v-if="order.shipment.shippedAt" class="flex items-baseline justify-between gap-4">
            <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.shipment.shippedLabel`) }}</dt>
            <dd class="font-mono text-xs tabular-nums text-[var(--md-sys-color-on-surface)]">{{ time(order.shipment.shippedAt) }}</dd>
          </div>
          <div v-if="order.shipment.merchantNote" class="flex items-baseline justify-between gap-4">
            <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.shipment.note`) }}</dt>
            <dd class="min-w-0 break-words text-right text-[var(--md-sys-color-on-surface)]">{{ order.shipment.merchantNote }}</dd>
          </div>
          <div v-if="order.shipment.confirmedAt" class="flex items-baseline justify-between gap-4">
            <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.shipment.confirmedAt`) }}</dt>
            <dd class="font-mono text-xs tabular-nums text-[var(--md-sys-color-on-surface)]">{{ time(order.shipment.confirmedAt) }}</dd>
          </div>
        </dl>
        <p v-else class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.shipment.none`) }}</p>
      </section>

      <!-- 现金支付流水（仅在开过在线支付单时展示；去除已收款/已关闭等状态下的口语化重复解释） -->
      <section
        v-if="detail.payments.length"
        data-testid="admin-order-detail-payments"
        class="space-y-3 rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-lowest)] p-4 text-sm sm:p-5"
      >
        <h3 class="flex items-center gap-2 text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
          <UIcon name="i-lucide-wallet-cards" class="size-4 text-[var(--md-sys-color-primary)]" />
          {{ t(`${PAGE}.payments.title`) }}
        </h3>
        <ul class="space-y-2.5">
          <li
            v-for="payment in detail.payments"
            :key="payment.payNo"
            :data-testid="`admin-order-detail-payment-${payment.payNo}`"
            class="space-y-2 rounded-[var(--md-sys-shape-medium)] border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-low)]/50 p-3 text-xs"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2">
                <AdminCommerceStatus kind="payment" :status="payment.status" />
                <span class="font-mono text-[var(--md-sys-color-on-surface-variant)]">{{ payment.payNo }}</span>
              </div>
              <span class="text-sm font-semibold tabular-nums text-[var(--md-sys-color-on-surface)]">{{ money(payment.amount) }}</span>
            </div>

            <div v-if="payment.channelTradeNo || payment.paidAt" class="space-y-1 border-t border-[var(--md-sys-color-outline-variant)]/40 pt-2">
              <div v-if="payment.channelTradeNo" class="flex items-center justify-between gap-3">
                <span class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.commerce.channelTradeNo') }}</span>
                <AdminCopyableText :value="payment.channelTradeNo" :label="t('admin.commerce.channelTradeNo')" />
              </div>
              <div v-if="payment.paidAt" class="flex items-baseline justify-between gap-3">
                <span class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.payments.paidLabel`) }}</span>
                <span class="font-mono tabular-nums text-[var(--md-sys-color-on-surface)]">{{ time(payment.paidAt) }}</span>
              </div>
            </div>

            <div
              v-if="payment.status === 'UNAPPLIED'"
              class="flex flex-wrap items-center justify-between gap-2 rounded-[var(--md-sys-shape-small)] bg-[var(--md-custom-color-warning-container)]/60 px-2.5 py-1.5 text-[var(--md-custom-color-on-warning-container)]"
            >
              <span>{{ t('admin.commerce.paymentStatusHint.UNAPPLIED') }}</span>
              <NuxtLink
                to="/admin/commerce/refunds?tab=due"
                :data-testid="`admin-order-detail-payment-due-${payment.payNo}`"
                class="admin-action-link admin-action-link--sm"
              >
                {{ t(`${PAGE}.payments.toDue`) }}
                <UIcon name="i-lucide-arrow-right" class="size-3.5" />
              </NuxtLink>
            </div>
          </li>
        </ul>
      </section>

      <!-- 退款记录（仅在存在退款记录时展示） -->
      <section
        v-if="detail.refunds.length"
        data-testid="admin-order-detail-refunds"
        class="space-y-3 rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-lowest)] p-4 text-sm sm:p-5"
      >
        <h3 class="flex items-center gap-2 text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
          <UIcon name="i-lucide-undo-2" class="size-4 text-[var(--md-sys-color-primary)]" />
          {{ t(`${PAGE}.refunds.title`) }}
        </h3>
        <ul class="space-y-2.5">
          <li
            v-for="refund in detail.refunds"
            :key="refund.id"
            :data-testid="`admin-order-detail-refund-${refund.id}`"
            class="space-y-1.5 rounded-[var(--md-sys-shape-medium)] border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-low)]/50 p-3 text-xs"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2">
                <AdminCommerceStatus kind="refund" :status="refund.status" />
                <span class="text-sm font-semibold tabular-nums text-[var(--md-sys-color-on-surface)]">{{ refundValue(refund) }}</span>
                <span class="text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t(`admin.commerce.paymentMethod.${refund.method}`) }}
                </span>
              </div>
              <NuxtLink
                v-if="refundDeskLink(refund)"
                :to="refundDeskLink(refund)!"
                :data-testid="`admin-order-detail-refund-desk-${refund.id}`"
                class="admin-action-link admin-action-link--sm"
              >
                {{ t(`${PAGE}.refunds.toDesk`) }}
                <UIcon name="i-lucide-arrow-right" class="size-3.5" />
              </NuxtLink>
            </div>
            <p class="flex flex-wrap items-center justify-between gap-2 text-[var(--md-sys-color-on-surface-variant)]">
              <span>{{ refund.afterSaleId ? t(`${PAGE}.refunds.forAfterSale`) : t(`${PAGE}.refunds.forUnapplied`) }} · <span class="font-mono">{{ refund.refundNo }}</span></span>
              <span class="font-mono tabular-nums">
                {{ time(refund.createdAt) }}
                <template v-if="refund.finishedAt"> → {{ time(refund.finishedAt) }}</template>
              </span>
            </p>
            <p v-if="refund.failureReason" class="break-words text-[var(--md-sys-color-error)]">
              {{ t(`${PAGE}.refunds.failureReason`, { reason: refund.failureReason }) }}
            </p>
          </li>
        </ul>
      </section>

      <!-- 状态变迁轨迹 -->
      <section class="space-y-3 rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-lowest)] p-4 sm:p-5">
        <h3 class="flex items-center gap-2 text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
          <UIcon name="i-lucide-history" class="size-4 text-[var(--md-sys-color-primary)]" />
          {{ t(`${PAGE}.timeline`) }}
        </h3>
        <AdminCommerceTimeline kind="order" :events="detail.timeline" test-id="admin-order-detail-timeline" />
      </section>
    </template>
  </div>
</template>

<style scoped>
.order-party-pill {
  display: inline-flex;
  height: 1.75rem;
  max-width: 100%;
  min-width: 0;
  align-items: center;
  gap: 0.375rem;
  border-radius: var(--md-sys-shape-full);
  background: var(--md-sys-color-surface-container);
  padding: 0.125rem 0.625rem 0.125rem 0.25rem;
  font-size: 0.75rem;
  text-decoration: none;
  transition: background-color var(--ui-duration-fast) var(--md-motion-emphasized), color var(--ui-duration-fast) var(--md-motion-emphasized);
}

.order-party-pill:hover {
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
}

.order-party-pill__link {
  display: inline-flex;
  min-width: 0;
  align-items: center;
  gap: 0.25rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 500;
  color: var(--md-sys-color-on-surface);
  text-decoration: none;
}

.order-party-pill:hover .order-party-pill__link {
  color: var(--md-sys-color-on-secondary-container);
}
</style>
