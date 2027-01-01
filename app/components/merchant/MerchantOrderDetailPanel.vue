<script setup lang="ts">
/**
 * 商户订单详情面板（右侧滑出抽屉专用）：保留清晰的分区卡片层次感，呈现成交明细、收货物流、售后关联与状态轨迹。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import StatusBadge, { type StatusTone } from '../ui/StatusBadge.vue'
import MerchantSuspendedNotice from './MerchantSuspendedNotice.vue'
import BuyerAvatar from '../commerce/BuyerAvatar.vue'
import OrderAmountSummary from '../commerce/OrderAmountSummary.vue'
import OrderLineThumbnail from '../commerce/OrderLineThumbnail.vue'
import TrackingLink from '../commerce/TrackingLink.vue'
import LoadErrorState from '../ui/LoadErrorState.vue'
import ModalDialog from '../ui/ModalDialog.vue'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useMerchantOrderSummary } from '../../composables/commerce/useMerchantOrderSummary'
import { useMerchantWorkspace } from '../../composables/commerce/useMerchantWorkspace'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { ApiError } from '../../services/http'
import {
  fetchMerchantOrderDetail,
  isAfterSalePendingError,
  shipMerchantOrder,
  type MerchantOrderDetail
} from '../../features/commerce/api/merchantOrder'
import { fetchMerchantOrderAfterSales } from '../../features/commerce/api/merchantAfterSale'
import { holdsShipment, type AfterSale } from '../../features/commerce/model/afterSale'
import { canShip, formatShippingAddress, type OrderStatus } from '../../features/commerce/model/order'
import { formatOrderTime } from '../../features/commerce/presentation/order'
import { isZeroAmount } from '../../utils/amount'
import {
  afterSaleRefundValue,
  afterSaleStatusLabel,
  afterSaleStatusTone,
  formatAfterSaleTime,
  refundValueLabel
} from '../../features/commerce/presentation/afterSale'

const props = defineProps<{
  orderId: string
  paid?: boolean
}>()

const emit = defineEmits<{
  shipped: [orderId: string]
}>()

const { t, locale } = useI18n()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
const summary = useMerchantOrderSummary()
const merchant = useMerchantWorkspace()
const { sessionKey, isAuthenticated } = useAuthSession()

const detail = ref<MerchantOrderDetail | null>(null)
const loaded = ref(false)
const loadFailed = ref(false)
const pending = ref(false)
const shipDialogOpen = ref(false)
const shipping = ref(false)
const shipForm = ref({ carrier: '', trackingNo: '', note: '' })
const afterSales = ref<AfterSale[]>([])

const identity = computed(() => JSON.stringify([sessionKey.value, props.orderId]))
const reads = useRequestScope(identity)
const writes = useRequestScope(identity)

const ORDER_TONES: Record<OrderStatus, StatusTone> = {
  PENDING_PAYMENT: 'neutral',
  PAID: 'warning',
  SHIPPED: 'info',
  FULFILLED: 'success',
  CANCELLED: 'neutral',
  REFUNDED: 'neutral'
}

function orderStatusTone(status: OrderStatus): StatusTone {
  return ORDER_TONES[status] ?? 'neutral'
}

watch(identity, () => {
  detail.value = null
  afterSales.value = []
  loaded.value = loadFailed.value = pending.value = shipping.value = shipDialogOpen.value = false
  shipForm.value = { carrier: '', trackingNo: '', note: '' }
}, { flush: 'sync' })
watch(identity, () => { if (isAuthenticated.value && props.orderId) void load() })

const order = computed(() => detail.value?.order.order ?? null)
const holdingAfterSale = computed(() => afterSales.value.find(holdsShipment) ?? null)

const shipFormReady = computed(() =>
  Boolean(shipForm.value.carrier.trim()) && Boolean(shipForm.value.trackingNo.trim()))

async function load() {
  if (!props.orderId) return
  const request = reads.begin(true)
  if (!request.current()) return
  const target = props.orderId
  const knownPaid = props.paid === true || Boolean(detail.value?.order.order.paidAt)
  pending.value = true
  loadFailed.value = false
  try {
    const detailPromise = fetchMerchantOrderDetail(target, { apiBase, signal: request.signal })
    const afterSalesPromise: Promise<AfterSale[] | null> | null = knownPaid
      ? fetchMerchantOrderAfterSales(target, { apiBase, signal: request.signal }).catch((failure) => {
          if (!request.current() && failure instanceof ApiError) failure.silent = true
          return null
        })
      : null
    const result = await detailPromise
    if (!request.current()) return
    detail.value = result
    loaded.value = true
    afterSales.value = []
    if (result.order.order.paidAt) {
      const sales = afterSalesPromise
        ? await afterSalesPromise
        : await fetchMerchantOrderAfterSales(target, { apiBase, signal: request.signal }).catch((failure) => {
            if (!request.current() && failure instanceof ApiError) failure.silent = true
            return null
          })
      if (request.current() && sales !== null) afterSales.value = sales
    }
  } catch (failure) {
    if (request.current()) loadFailed.value = true
    else if (failure instanceof ApiError) failure.silent = true
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

function openShipDialog() {
  shipForm.value = { carrier: '', trackingNo: '', note: '' }
  shipDialogOpen.value = true
}

async function confirmShip() {
  if (!shipFormReady.value || shipping.value) return
  const request = writes.begin()
  if (!request.current()) return
  shipping.value = true
  try {
    await shipMerchantOrder(props.orderId, {
      carrier: shipForm.value.carrier.trim(),
      trackingNo: shipForm.value.trackingNo.trim(),
      note: shipForm.value.note.trim() || null
    }, { apiBase, signal: request.signal })
    if (!request.current()) return
    shipDialogOpen.value = false
    await load()
    if (request.current()) {
      void summary.refresh()
      emit('shipped', props.orderId)
    }
  } catch (error) {
    if (!request.current()) {
      if (error instanceof ApiError) error.silent = true
      return
    }
    if (isAfterSalePendingError(error)) {
      if (error instanceof ApiError) error.silent = true
      shipDialogOpen.value = false
      feedback.warning(t('merchant.orders.afterSalePending'))
      await load()
    }
  } finally {
    if (request.current()) shipping.value = false
    request.finish()
  }
}

onMounted(() => { void load() })
</script>

<template>
  <div data-testid="merchant-order-detail-panel" class="space-y-4">
    <LoadErrorState
      v-if="loadFailed"
      data-testid="merchant-order-detail-error"
      :message="t('common.loadFailed')"
      :pending="pending || undefined"
      retry-test-id="merchant-order-detail-retry"
      @retry="load"
    />
    <div v-if="!loaded && !loadFailed" data-testid="merchant-order-detail-skeleton" class="space-y-3.5" aria-hidden="true">
      <div class="ef-shimmer h-20 w-full rounded-[var(--md-sys-shape-large)]" />
      <div class="ef-shimmer h-44 w-full rounded-[var(--md-sys-shape-large)]" />
      <div class="ef-shimmer h-36 w-full rounded-[var(--md-sys-shape-large)]" />
    </div>

    <template v-else-if="order">
      <div
        class="flex flex-wrap items-center justify-between gap-3 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-lowest)] p-4"
      >
        <div class="min-w-0 space-y-1">
          <div class="flex flex-wrap items-center gap-2">
            <p class="font-mono text-base font-bold text-[var(--md-sys-color-on-surface)] sm:text-lg">
              #{{ order.orderNo }}
            </p>
            <StatusBadge
              :tone="orderStatusTone(order.status)"
              :label="t(`merchant.orders.status.${order.status.toLowerCase()}`)"
            />
          </div>
          <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('merchant.orders.createdAt') }} {{ formatOrderTime(order.createdAt, locale) }}
          </p>
        </div>

        <md-filled-button
          v-if="merchant.canFulfilOrders.value && canShip(order)"
          data-testid="merchant-order-detail-ship"
          :disabled="holdingAfterSale !== null || undefined"
          @click="openShipDialog"
        >
          {{ t('merchant.orders.ship') }}
        </md-filled-button>
      </div>

      <MerchantSuspendedNotice />

      <div
        v-if="holdingAfterSale && canShip(order)"
        role="status"
        data-testid="merchant-order-detail-after-sale-hold"
        class="flex flex-wrap items-center justify-between gap-3 rounded-[var(--md-sys-shape-large)] bg-[var(--md-custom-color-warning-container)] px-4 py-3 text-sm text-[var(--md-custom-color-on-warning-container)]"
      >
        <p class="min-w-0 flex-1">
          {{ t('merchant.orderDetail.afterSaleHold') }}
        </p>
        <NuxtLink
          :to="`/merchant/after-sales/${holdingAfterSale.id}`"
          data-testid="merchant-order-detail-after-sale-link"
          class="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[var(--md-sys-color-surface-container-lowest)]/90 px-3 text-xs leading-none font-semibold text-[var(--md-custom-color-on-warning-container)] transition-colors hover:bg-[var(--md-sys-color-surface-container-lowest)]"
        >
          {{ t('merchant.orderDetail.handleAfterSale') }}
          <UIcon name="i-lucide-chevron-right" class="size-3.5 shrink-0" />
        </NuxtLink>
      </div>

      <!-- 关联售后 -->
      <div
        v-if="afterSales.length"
        data-testid="merchant-order-detail-after-sales"
        class="space-y-2.5 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-lowest)] p-4 sm:p-5"
      >
        <h3 class="flex items-center gap-2 text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
          <UIcon name="i-lucide-heart-handshake" class="size-4 text-[var(--md-sys-color-primary)]" />
          {{ t('merchant.orderDetail.afterSales') }}
        </h3>
        <ul class="divide-y divide-[var(--md-sys-color-outline-variant)]/50">
          <li
            v-for="afterSale in afterSales"
            :key="afterSale.id"
            :data-testid="`merchant-order-detail-after-sale-${afterSale.id}`"
            class="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm first:pt-0 last:pb-0"
          >
            <span class="text-[var(--md-sys-color-on-surface)]">{{ t(`pages.afterSales.type.${afterSale.type.toLowerCase()}`) }}</span>
            <span class="rounded-full px-2 py-0.5 text-xs font-semibold" :class="afterSaleStatusTone(afterSale.status)">
              {{ afterSaleStatusLabel(afterSale.status, 'merchant', t) }}
            </span>
            <span class="tabular-nums text-[var(--md-sys-color-on-surface)]">{{ refundValueLabel(afterSaleRefundValue(afterSale), t) }}</span>
            <time class="text-xs text-[var(--md-sys-color-on-surface-variant)]" :datetime="afterSale.createdAt">{{ formatAfterSaleTime(afterSale.createdAt, locale) }}</time>
            <NuxtLink
              :to="`/merchant/after-sales/${afterSale.id}`"
              class="ml-auto inline-flex h-7 items-center gap-1 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-2.5 text-xs leading-none font-medium text-[var(--md-sys-color-on-surface)] transition-colors hover:text-[var(--md-sys-color-primary)]"
            >
              {{ t('merchant.orderDetail.viewAfterSale') }}
              <UIcon name="i-lucide-chevron-right" class="size-3 shrink-0" />
            </NuxtLink>
          </li>
        </ul>
      </div>

      <!-- 成交明细 -->
      <div class="space-y-3.5 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-lowest)] p-4 sm:p-5">
        <h3 class="flex items-center gap-2 text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
          <UIcon name="i-lucide-shopping-bag" class="size-4 text-[var(--md-sys-color-primary)]" />
          {{ t('merchant.orderDetail.lines') }}
        </h3>
        <ul class="divide-y divide-[var(--md-sys-color-outline-variant)]/40">
          <li
            v-for="line in order.lines"
            :key="line.id"
            class="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0"
          >
            <OrderLineThumbnail
              :src="line.imageUrl"
              :alt="line.productTitle"
              size="md"
              fallback-icon="i-lucide-package"
            />
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                {{ line.productTitle }}
              </p>
              <span class="mt-0.5 inline-block rounded bg-[var(--md-sys-color-surface-container)] px-1.5 py-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ line.skuName }}
              </span>
            </div>
            <div class="shrink-0 text-right text-sm tabular-nums text-[var(--md-sys-color-on-surface)]">
              <p class="font-medium">
                <template v-if="line.unitPriceAmount">
                  ¥{{ line.unitPriceAmount }}
                </template>
                <template v-if="line.unitPricePoints !== null">
                  {{ line.unitPriceAmount ? ' / ' : '' }}{{ line.unitPricePoints }} {{ t('merchant.orders.points') }}
                </template>
              </p>
              <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                × {{ line.quantity }}
              </p>
            </div>
          </li>
        </ul>
        <OrderAmountSummary :order="order" class="border-t border-[var(--md-sys-color-outline-variant)]/60 pt-3" />
        <div class="flex flex-wrap items-baseline justify-between gap-2 border-t border-[var(--md-sys-color-outline-variant)]/60 pt-3">
          <dl v-if="order.paymentMethod" class="flex items-center gap-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            <dt>{{ t('merchant.orderDetail.paymentMethod') }}</dt>
            <dd
              data-testid="merchant-order-detail-payment-method"
              class="rounded-full bg-[var(--md-sys-color-surface-container)] px-2.5 py-0.5 font-medium text-[var(--md-sys-color-on-surface)]"
            >
              {{ t(`merchant.orderDetail.paymentMethodValue.${order.paymentMethod.toLowerCase()}`) }}
            </dd>
          </dl>
          <p class="ml-auto text-base font-bold tabular-nums text-[var(--md-sys-color-primary)]">
            <span class="mr-1.5 text-xs font-normal text-[var(--md-sys-color-on-surface-variant)]">{{ t('merchant.orderDetail.total') }}</span>
            <template v-if="!isZeroAmount(order.totalAmount)">
              ¥{{ order.totalAmount }}
            </template>
            <template v-if="order.totalPoints > 0">
              {{ isZeroAmount(order.totalAmount) ? '' : ' / ' }}{{ order.totalPoints }} {{ t('merchant.orders.points') }}
            </template>
          </p>
        </div>
      </div>

      <!-- 收货与物流 -->
      <div
        v-if="order.shipment"
        data-testid="merchant-order-detail-shipment"
        class="space-y-3 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-lowest)] p-4 text-sm sm:p-5"
      >
        <h3 class="flex items-center gap-2 text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
          <UIcon name="i-lucide-map-pin" class="size-4 text-[var(--md-sys-color-primary)]" />
          {{ t('merchant.orderDetail.shipment') }}
        </h3>
        <dl class="space-y-2 text-xs sm:text-sm">
          <div class="flex items-center justify-between gap-3">
            <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('merchant.orders.buyer') }}
            </dt>
            <dd class="inline-flex items-center justify-end gap-1.5 text-right leading-none font-medium text-[var(--md-sys-color-on-surface)]">
              <BuyerAvatar :src="detail?.order.buyerAvatarUrl" :name="detail?.order.buyerName" size="sm" />
              <span class="leading-none">{{ detail?.order.buyerName ?? t('merchant.orders.buyerUnknown') }}</span>
            </dd>
          </div>
          <div class="flex justify-between gap-3">
            <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('merchant.orders.receiver') }}
            </dt>
            <dd class="text-right font-medium text-[var(--md-sys-color-on-surface)]">
              {{ order.shipment.receiverName }} <span class="font-mono font-normal">{{ order.shipment.receiverPhone }}</span>
            </dd>
          </div>
          <div class="flex justify-between gap-3">
            <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('merchant.orderDetail.address') }}
            </dt>
            <dd class="text-right text-[var(--md-sys-color-on-surface)]">
              {{ formatShippingAddress(order.shipment) }}
            </dd>
          </div>
          <div v-if="order.shipment.postalCode" class="flex justify-between gap-3">
            <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('merchant.orderDetail.postalCode') }}
            </dt>
            <dd class="font-mono text-[var(--md-sys-color-on-surface)]">
              {{ order.shipment.postalCode }}
            </dd>
          </div>
          <div v-if="order.shipment.trackingNo" class="flex justify-between gap-3 border-t border-[var(--md-sys-color-outline-variant)]/50 pt-2">
            <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('merchant.orders.tracking') }}
            </dt>
            <dd class="text-right">
              <TrackingLink :carrier="order.shipment.carrier" :tracking-no="order.shipment.trackingNo" />
            </dd>
          </div>
          <div v-if="order.shipment.merchantNote" class="flex justify-between gap-3">
            <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('merchant.orderDetail.shipNote') }}
            </dt>
            <dd class="text-right text-[var(--md-sys-color-on-surface)]">
              {{ order.shipment.merchantNote }}
            </dd>
          </div>
        </dl>
      </div>
      <div
        v-else-if="order.status === 'PAID'"
        class="flex items-start gap-2 rounded-[var(--md-sys-shape-large)] bg-[var(--md-custom-color-warning-container)]/60 px-4 py-3 text-xs text-[var(--md-custom-color-on-warning-container)]"
      >
        <UIcon name="i-lucide-alert-circle" class="mt-0.5 size-4 shrink-0" />
        <span>{{ t('merchant.orders.shipmentMissing') }}</span>
      </div>

      <!-- 状态轨迹 -->
      <div class="space-y-3 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-lowest)] p-4 sm:p-5">
        <h3 class="flex items-center gap-2 text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
          <UIcon name="i-lucide-history" class="size-4 text-[var(--md-sys-color-primary)]" />
          {{ t('merchant.orderDetail.timeline') }}
        </h3>
        <ol class="relative ml-2 space-y-3 border-l border-[var(--md-sys-color-outline-variant)] pl-4 text-sm">
          <li v-for="(event, index) in detail?.events ?? []" :key="index" class="relative">
            <span
              class="absolute -left-[21px] top-1.5 size-2.5 rounded-full ring-4 ring-[var(--md-sys-color-surface-container-lowest)]"
              :class="index === (detail?.events.length ?? 1) - 1 ? 'bg-[var(--md-sys-color-primary)]' : 'bg-[var(--md-sys-color-outline)]'"
              aria-hidden="true"
            />
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <span class="font-medium text-[var(--md-sys-color-on-surface)]">{{ t(`merchant.orders.status.${event.to.toLowerCase()}`) }}</span>
              <time class="text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]" :datetime="event.createdAt">
                {{ formatOrderTime(event.createdAt, locale) }}
              </time>
            </div>
            <p v-if="event.note" class="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ event.note }}
            </p>
          </li>
        </ol>
      </div>
    </template>

    <ModalDialog
      :open="shipDialogOpen"
      icon="i-lucide-truck"
      data-testid="merchant-order-detail-ship-dialog"
      :title="t('merchant.orders.shipDialog.title')"
      @close="shipDialogOpen = false"
    >
      <form id="merchant-order-detail-ship-form" class="ui-dialog-form" @submit.prevent="confirmShip">
        <p class="ui-dialog-lead">
          {{ t('merchant.orders.shipDialog.hint') }}
        </p>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('merchant.orders.shipDialog.carrier') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model="shipForm.carrier"
              type="text"
              data-testid="merchant-order-detail-carrier"
              :placeholder="t('merchant.orders.shipDialog.carrier')"
              required
              class="ui-dialog-field__input"
              :aria-label="t('merchant.orders.shipDialog.carrier')"
            >
          </label>
        </div>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('merchant.orders.shipDialog.trackingNo') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model="shipForm.trackingNo"
              type="text"
              data-testid="merchant-order-detail-tracking-no"
              :placeholder="t('merchant.orders.shipDialog.trackingNo')"
              required
              class="ui-dialog-field__input"
              :aria-label="t('merchant.orders.shipDialog.trackingNo')"
            >
          </label>
        </div>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('merchant.orders.shipDialog.note') }}</span>
          <label class="ui-dialog-field ui-dialog-field--textarea">
            <textarea
              v-model="shipForm.note"
              data-testid="merchant-order-detail-note"
              rows="2"
              :placeholder="t('merchant.orders.shipDialog.note')"
              class="ui-dialog-field__input"
              :aria-label="t('merchant.orders.shipDialog.note')"
            />
          </label>
        </div>
      </form>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="shipDialogOpen = false">
          {{ t('common.cancel') }}
        </button>
        <button
          data-testid="merchant-order-detail-ship-confirm"
          type="button"
          :disabled="!shipFormReady || shipping"
          class="ui-dialog-btn ui-dialog-btn--primary"
          @click="confirmShip"
        >
          {{ t('merchant.orders.shipDialog.confirm') }}
        </button>
      </template>
    </ModalDialog>
  </div>
</template>
