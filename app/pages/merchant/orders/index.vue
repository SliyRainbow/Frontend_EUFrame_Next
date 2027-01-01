<script setup lang="ts">
import LoadErrorState from '../../../components/ui/LoadErrorState.vue'
/**
 * 商户平台 · 订单：查单与发货。
 *
 * 状态筛选走服务端（商户端点支持 status 参数），不像买家侧那样只能过滤当前页——
 * 店主要处理的往往是第 3 页之后的积压单，客户端过滤会让它们根本出不来。
 *
 * 「这张单能不能发」只在 model/order.ts 的 canShip 一处判；这里只照着显示按钮。
 * 发货按钮看工作台的 canFulfilOrders：被平台暂停的店仍要把已付款的单发出去，关闭的店不给（后端同样拒绝）。
 * 列表不逐单去取售后（那是 N 次请求）；买家申请了退款还没处理完的单，发货时后端回 409 after_sale_pending，
 * 这里说明原因并重拉，详情页会禁用发货并给出售后链接。
 */
import { computed, defineAsyncComponent, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRoute, useRouter } from '#imports'
import StatusBadge, { type StatusTone } from '../../../components/ui/StatusBadge.vue'
import PageHeader from '../../../components/ui/PageHeader.vue'
import EmptyState from '../../../components/ui/EmptyState.vue'
import MerchantSuspendedNotice from '../../../components/merchant/MerchantSuspendedNotice.vue'
import BuyerAvatar from '../../../components/commerce/BuyerAvatar.vue'
import OrderLineThumbnail from '../../../components/commerce/OrderLineThumbnail.vue'
import TrackingLink from '../../../components/commerce/TrackingLink.vue'
import PaginationBar from '../../../components/shared/PaginationBar.vue'
import ModalDialog from '../../../components/ui/ModalDialog.vue'
import SideSheet from '../../../components/ui/SideSheet.vue'
import { useMerchantOrders } from '../../../composables/commerce/useMerchantOrders'
import { useMerchantOrderSummary } from '../../../composables/commerce/useMerchantOrderSummary'
import { useMerchantWorkspace } from '../../../composables/commerce/useMerchantWorkspace'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useSeo } from '../../../composables/ui/useSeo'
import { ApiError } from '../../../services/http'
import { isAfterSalePendingError } from '../../../features/commerce/api/merchantOrder'
import {
  canShip,
  formatShippingAddress,
  type Order,
  type OrderStatus
} from '../../../features/commerce/model/order'
import { formatOrderTime } from '../../../features/commerce/presentation/order'
import { isZeroAmount } from '../../../utils/amount'

const MerchantOrderDetailPanel = defineAsyncComponent(() => import('../../../components/merchant/MerchantOrderDetailPanel.vue'))

definePageMeta({ layout: 'merchant', middleware: ['merchant'] })

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const feedback = useFeedback()
const orders = useMerchantOrders()
const summary = useMerchantOrderSummary()
const merchant = useMerchantWorkspace()
const { sessionKey } = useAuthSession()

/** 顺序即店主的处理动线：先待发货，再在途，其余按生命周期排。 */
const STATUS_FILTERS: (OrderStatus | null)[]
  = [null, 'PAID', 'SHIPPED', 'PENDING_PAYMENT', 'FULFILLED', 'CANCELLED', 'REFUNDED']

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

function filterLabel(filter: OrderStatus | null): string {
  if (!filter) return t('merchant.orders.status.all')
  const base = t(`merchant.orders.status.${filter.toLowerCase()}`)
  if (!summary.loaded.value) return base
  const count = summary.countOf(filter)
  return count > 0 ? `${base} · ${count}` : base
}

function totalItemQuantity(order: Order): number {
  return order.lines.reduce((sum, line) => sum + line.quantity, 0)
}

function selectFilter(filter: OrderStatus | null, event: Event) {
  if (orders.status.value === filter) {
    const chip = event.currentTarget as (HTMLElement & { selected?: boolean }) | null
    if (chip) chip.selected = true
    return
  }
  void orders.filterBy(filter)
}

// ---------------------------------------------------------------------------
// 发货对话框
// ---------------------------------------------------------------------------

const activeOrderId = ref<string | null>(null)
const activeOrderPaid = computed<boolean | undefined>(() => {
  if (!activeOrderId.value) return undefined
  const matched = orders.orders.value.find(item => item.order.id === activeOrderId.value)
  if (!matched) return undefined
  return Boolean(matched.order.paidAt)
})
const shipping = ref<Order | null>(null)
const shipForm = ref({ carrier: '', trackingNo: '', note: '' })
watch(sessionKey, () => {
  activeOrderId.value = null
  shipping.value = null
  shipForm.value = { carrier: '', trackingNo: '', note: '' }
}, { flush: 'sync' })

function openOrderDrawer(orderId: string) {
  activeOrderId.value = orderId
}

function closeOrderDrawer() {
  activeOrderId.value = null
  if (route.query?.orderId) {
    const nextQuery = { ...route.query }
    delete nextQuery.orderId
    void router?.replace({ query: nextQuery })
  }
}

function handleDrawerShipped() {
  void orders.refresh()
}

function syncOrderFromQuery() {
  const raw = Array.isArray(route.query?.orderId) ? route.query.orderId[0] : route.query?.orderId
  const target = typeof raw === 'string' ? raw.trim() : ''
  if (target) activeOrderId.value = target
}

watch(() => route.query?.orderId, () => {
  syncOrderFromQuery()
})

const shipFormReady = computed(() =>
  Boolean(shipForm.value.carrier.trim()) && Boolean(shipForm.value.trackingNo.trim()))

function openShipDialog(order: Order) {
  shipping.value = order
  shipForm.value = { carrier: '', trackingNo: '', note: '' }
}

async function confirmShip() {
  const order = shipping.value
  if (!order || !shipFormReady.value) return
  try {
    const shipped = await orders.shipOrder(order.id, {
      carrier: shipForm.value.carrier.trim(),
      trackingNo: shipForm.value.trackingNo.trim(),
      note: shipForm.value.note.trim() || null
    })
    if (!shipped || shipping.value !== order) return
  } catch (error) {
    // 买家申请了退款还没处理完：说清楚为什么发不了；其余错误由全局错误钩子提示，对话框留着好改
    if (isAfterSalePendingError(error)) {
      if (error instanceof ApiError) error.silent = true
      shipping.value = null
      feedback.warning(t('merchant.orders.afterSalePending'))
      void orders.refresh()
    }
    return
  }
  shipping.value = null
  // 待办角标要跟着掉；带状态筛选时这张单已不属于当前列表，重拉一次
  void summary.refresh()
  if (orders.status.value !== null) void orders.refresh()
}

// ---------------------------------------------------------------------------
// 加载
// ---------------------------------------------------------------------------

onMounted(() => {
  // 工作台的待办卡片带着 ?status=PAID 进来，直接落到对应筛选；结算/售后/通知带着 ?orderId= 进来时直接展开抽屉
  const requested = String(route.query.status ?? '').toUpperCase()
  const initial = STATUS_FILTERS.find(candidate => candidate === requested) ?? null
  syncOrderFromQuery()
  void orders.filterBy(initial)
})

useSeo({ title: () => t('merchant.orders.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <section data-testid="merchant-orders-page" class="space-y-5">
    <PageHeader icon="i-lucide-receipt" :title="t('merchant.orders.title')" :description="t('merchant.orders.description')" />

    <MerchantSuspendedNotice />

    <div class="flex flex-wrap items-center justify-between gap-3">
      <div data-testid="merchant-orders-filters" class="flex flex-wrap gap-2">
        <md-filter-chip
          v-for="filter in STATUS_FILTERS"
          :key="filter ?? 'all'"
          :data-testid="`merchant-orders-filter-${(filter ?? 'all').toLowerCase()}`"
          :label="filterLabel(filter)"
          :selected="orders.status.value === filter || undefined"
          @click="selectFilter(filter, $event)"
        />
      </div>
      <span v-if="orders.loaded.value && !orders.loadFailed.value" class="text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('merchant.common.totalCount', { count: orders.totalElements.value }) }}
      </span>
    </div>

    <LoadErrorState v-if="orders.loadFailed.value" data-testid="merchant-orders-error" :message="t('common.loadFailed')" :pending="orders.pending.value || undefined" @retry="orders.refresh" />
    <div v-if="!orders.loaded.value && !orders.loadFailed.value" data-testid="merchant-orders-skeleton" class="space-y-3" aria-hidden="true">
      <div v-for="placeholder in 3" :key="placeholder" class="ef-shimmer h-32 rounded-[var(--md-sys-shape-large)]" />
    </div>

    <EmptyState
      v-else-if="orders.loaded.value && !orders.loadFailed.value && orders.orders.value.length === 0"
      plain
      data-testid="merchant-orders-empty"
      icon="i-lucide-receipt"
      :message="t('merchant.orders.empty')"
    />

    <div v-else class="space-y-3.5">
      <article
        v-for="item in orders.orders.value"
        :key="item.order.id"
        :data-testid="`merchant-order-${item.order.id}`"
        class="overflow-hidden rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-lowest)]"
      >
        <header class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-[var(--md-sys-color-outline-variant)]/45 bg-[var(--md-sys-color-surface-container-low)]/70 px-4 py-2.5 sm:px-5">
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
            <StatusBadge
              :tone="orderStatusTone(item.order.status)"
              :label="t(`merchant.orders.status.${item.order.status.toLowerCase()}`)"
            />
            <button
              type="button"
              :data-testid="`merchant-order-no-${item.order.id}`"
              class="inline-flex cursor-pointer items-center font-mono text-sm leading-none font-semibold text-[var(--md-sys-color-on-surface)] transition-colors hover:text-[var(--md-sys-color-primary)] hover:underline"
              @click="openOrderDrawer(item.order.id)"
            >
              #{{ item.order.orderNo }}
            </button>
            <span class="inline-flex items-center gap-1 leading-none text-[var(--md-sys-color-on-surface-variant)]">
              <UIcon name="i-lucide-clock-3" class="size-3.5 shrink-0 opacity-75" />
              <time :datetime="item.order.createdAt">{{ formatOrderTime(item.order.createdAt, locale) }}</time>
            </span>
            <span
              :data-testid="`merchant-order-buyer-${item.order.id}`"
              class="buyer-pill inline-flex h-6 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-surface-container)] py-0.5 pr-2.5 pl-1 text-xs text-[var(--md-sys-color-on-surface-variant)]"
            >
              <BuyerAvatar :src="item.buyerAvatarUrl" :name="item.buyerName" size="xs" />
              <span class="buyer-pill__text">{{ t('merchant.orders.buyer') }}</span>
              <strong class="buyer-pill__name font-medium text-[var(--md-sys-color-on-surface)]">
                {{ item.buyerName ?? t('merchant.orders.buyerUnknown') }}
              </strong>
            </span>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <span
              v-if="item.order.paymentMethod"
              class="rounded-full bg-[var(--md-sys-color-surface-container)] px-2.5 py-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]"
            >
              {{ t(`merchant.orderDetail.paymentMethodValue.${item.order.paymentMethod.toLowerCase()}`) }}
            </span>
            <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('merchant.orders.itemCount', { count: totalItemQuantity(item.order) }) }}
            </span>
            <span class="text-base font-bold tabular-nums text-[var(--md-sys-color-primary)]">
              <template v-if="!isZeroAmount(item.order.totalAmount)">¥{{ item.order.totalAmount }}</template>
              <template v-if="item.order.totalPoints > 0">
                {{ isZeroAmount(item.order.totalAmount) ? '' : ' / ' }}{{ item.order.totalPoints }} {{ t('merchant.orders.points') }}
              </template>
            </span>
          </div>
        </header>

        <div class="grid gap-4 p-4 sm:p-5 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] lg:items-center">
          <ul class="divide-y divide-[var(--md-sys-color-outline-variant)]/40">
            <li
              v-for="line in item.order.lines"
              :key="line.id"
              class="flex items-center gap-3 py-2 first:pt-0 last:pb-0"
            >
              <OrderLineThumbnail
                :src="line.imageUrl"
                :alt="line.productTitle"
                size="md"
                fallback-icon="i-lucide-shopping-bag"
              />
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-1.5">
                  <NuxtLink
                    v-if="line.productId"
                    :to="`/market/${encodeURIComponent(line.productId)}`"
                    class="truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)] hover:text-[var(--md-sys-color-primary)] hover:underline"
                  >
                    {{ line.productTitle }}
                  </NuxtLink>
                  <span v-else class="truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                    {{ line.productTitle }}
                  </span>
                </div>
                <div class="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  <span class="rounded bg-[var(--md-sys-color-surface-container)] px-1.5 py-0.5">{{ line.skuName }}</span>
                  <span v-if="line.unitPriceAmount || line.unitPricePoints !== null" class="tabular-nums">
                    <template v-if="line.unitPriceAmount">¥{{ line.unitPriceAmount }}</template>
                    <template v-if="line.unitPricePoints !== null">
                      {{ line.unitPriceAmount ? ' / ' : '' }}{{ line.unitPricePoints }} {{ t('merchant.orders.points') }}
                    </template>
                  </span>
                </div>
              </div>
              <span class="shrink-0 rounded-full bg-[var(--md-sys-color-surface-container)] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[var(--md-sys-color-on-surface)]">
                × {{ line.quantity }}
              </span>
            </li>
          </ul>

          <div class="space-y-2 border-t border-[var(--md-sys-color-outline-variant)]/40 pt-3 text-xs lg:border-t-0 lg:border-l lg:pt-0 lg:pl-5">
            <template v-if="item.order.shipment">
              <div class="flex items-start gap-2">
                <UIcon name="i-lucide-map-pin" class="mt-0.5 size-4 shrink-0 text-[var(--md-sys-color-primary)]" />
                <div class="min-w-0 space-y-0.5">
                  <p class="font-medium text-[var(--md-sys-color-on-surface)]">
                    {{ item.order.shipment.receiverName }}
                    <span class="ml-1.5 font-mono font-normal text-[var(--md-sys-color-on-surface-variant)]">{{ item.order.shipment.receiverPhone }}</span>
                  </p>
                  <p class="leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
                    {{ formatShippingAddress(item.order.shipment) }}
                  </p>
                </div>
              </div>
              <div v-if="item.order.shipment.trackingNo" class="flex items-center gap-2">
                <UIcon name="i-lucide-truck" class="size-4 shrink-0 text-[var(--md-sys-color-secondary)]" />
                <span class="text-[var(--md-sys-color-on-surface-variant)]">{{ t('merchant.orders.tracking') }}</span>
                <TrackingLink :carrier="item.order.shipment.carrier" :tracking-no="item.order.shipment.trackingNo" />
              </div>
            </template>
            <div
              v-else-if="item.order.status === 'PAID'"
              class="flex items-start gap-2 rounded-[var(--md-sys-shape-medium)] bg-[var(--md-custom-color-warning-container)]/55 px-3 py-2 text-[var(--md-custom-color-on-warning-container)]"
            >
              <UIcon name="i-lucide-alert-circle" class="mt-0.5 size-4 shrink-0" />
              <span class="leading-relaxed">{{ t('merchant.orders.shipmentMissing') }}</span>
            </div>
            <p v-else class="text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('merchant.orders.noShipment') }}
            </p>
          </div>

          <div class="flex flex-wrap items-center justify-end gap-2 lg:flex-col lg:items-stretch lg:pl-2">
            <md-filled-button
              v-if="merchant.canFulfilOrders.value && canShip(item.order)"
              :data-testid="`merchant-order-ship-${item.order.id}`"
              :disabled="orders.busyId.value === item.order.id || undefined"
              @click="openShipDialog(item.order)"
            >
              {{ t('merchant.orders.ship') }}
            </md-filled-button>
            <button
              type="button"
              :data-testid="`merchant-order-open-${item.order.id}`"
              class="inline-flex h-9 cursor-pointer items-center justify-center gap-1 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 text-xs font-medium text-[var(--md-sys-color-on-surface)] transition-colors hover:text-[var(--md-sys-color-primary)]"
              @click="openOrderDrawer(item.order.id)"
            >
              {{ t('merchant.orders.viewDetail') }}
              <UIcon name="i-lucide-chevron-right" class="size-3.5" />
            </button>
          </div>
        </div>
      </article>

      <PaginationBar
        v-if="orders.totalPages.value > 1"
        data-testid="merchant-orders-pagination"
        :current="orders.page.value"
        :total-pages="orders.totalPages.value"
        :total-elements="orders.totalElements.value"
        :disabled="orders.pending.value"
        @change="orders.goToPage"
      />
    </div>

    <ModalDialog
      :open="shipping !== null"
      icon="i-lucide-truck"
      data-testid="merchant-ship-dialog"
      :title="t('merchant.orders.shipDialog.title')"
      @close="shipping = null"
    >
      <form id="merchant-ship-form" class="ui-dialog-form" @submit.prevent="confirmShip">
        <p class="ui-dialog-lead">
          {{ t('merchant.orders.shipDialog.hint') }}
        </p>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('merchant.orders.shipDialog.carrier') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model="shipForm.carrier"
              type="text"
              data-testid="merchant-ship-carrier"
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
              data-testid="merchant-ship-tracking-no"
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
              data-testid="merchant-ship-note"
              rows="2"
              :placeholder="t('merchant.orders.shipDialog.note')"
              class="ui-dialog-field__input"
              :aria-label="t('merchant.orders.shipDialog.note')"
            />
          </label>
        </div>
      </form>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="shipping = null">
          {{ t('common.cancel') }}
        </button>
        <button
          data-testid="merchant-ship-confirm"
          type="button"
          :disabled="!shipFormReady || orders.busyId.value !== null"
          class="ui-dialog-btn ui-dialog-btn--primary"
          @click="confirmShip"
        >
          {{ t('merchant.orders.shipDialog.confirm') }}
        </button>
      </template>
    </ModalDialog>

    <SideSheet
      :open="activeOrderId !== null"
      data-testid="merchant-order-detail-drawer"
      icon="i-lucide-receipt"
      :title="t('merchant.orderDetail.title')"
      :subtitle="t('merchant.orderDetail.drawerSubtitle')"
      :close-label="t('merchant.orderDetail.closeDrawer')"
      close-test-id="merchant-order-drawer-close"
      max-width="38rem"
      @close="closeOrderDrawer"
    >
      <MerchantOrderDetailPanel
        v-if="activeOrderId"
        :order-id="activeOrderId"
        :paid="activeOrderPaid"
        @shipped="handleDrawerShipped"
      />
    </SideSheet>
  </section>
</template>

<style scoped>
/* 统一使用中日韩 UI 字体族渲染胶囊内的中文标签与拉丁/数字昵称，消除 Windows 下 Segoe UI 与微软雅黑混排的字面基线差；
   在支持 CSS Inline Layout 3 的现代浏览器中进一步按字形大写顶边与字母基线精确裁切上下留白。 */
.buyer-pill {
  font-family: "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif;
}

.buyer-pill__text,
.buyer-pill__name {
  line-height: 1;
}

@supports (text-box-trim: trim-both) {
  .buyer-pill__text,
  .buyer-pill__name {
    text-box-trim: trim-both;
    text-box-edge: cap alphabetic;
  }
}
</style>
