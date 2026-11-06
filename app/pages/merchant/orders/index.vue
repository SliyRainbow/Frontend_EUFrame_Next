<script setup lang="ts">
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
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRoute } from '#imports'
import EmptyState from '../../../components/content/common/EmptyState.vue'
import MerchantSuspendedNotice from '../../../components/merchant/MerchantSuspendedNotice.vue'
import TrackingLink from '../../../components/commerce/TrackingLink.vue'
import PaginationBar from '../../../components/shared/PaginationBar.vue'
import ModalDialog from '../../../components/ui/ModalDialog.vue'
import { useMerchantOrders } from '../../../composables/commerce/useMerchantOrders'
import { useMerchantOrderSummary } from '../../../composables/commerce/useMerchantOrderSummary'
import { useMerchantWorkspace } from '../../../composables/commerce/useMerchantWorkspace'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useSeo } from '../../../composables/ui/useSeo'
import { ApiError } from '../../../services/http'
import { isAfterSalePendingError } from '../../../features/commerce/api/merchant-order'
import {
  canShip,
  formatShippingAddress,
  type Order,
  type OrderStatus
} from '../../../features/commerce/model/order'
import { isZeroAmount } from '../../../utils/amount'

definePageMeta({ layout: 'merchant', middleware: ['merchant'] })

const { t } = useI18n()
const route = useRoute()
const feedback = useFeedback()
const orders = useMerchantOrders()
const summary = useMerchantOrderSummary()
const merchant = useMerchantWorkspace()
const { sessionKey } = useAuthSession()

/** 顺序即店主的处理动线：先待发货，再在途，其余按生命周期排。 */
const STATUS_FILTERS: (OrderStatus | null)[] =
  [null, 'PAID', 'SHIPPED', 'PENDING_PAYMENT', 'FULFILLED', 'CANCELLED', 'REFUNDED']

/** Material Web 的输入事件取值；与站内其它表单页一致。 */
function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

// ---------------------------------------------------------------------------
// 发货对话框
// ---------------------------------------------------------------------------

const shipping = ref<Order | null>(null)
const shipForm = ref({ carrier: '', trackingNo: '', note: '' })
watch(sessionKey, () => {
  shipping.value = null
  shipForm.value = { carrier: '', trackingNo: '', note: '' }
}, { flush: 'sync' })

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
  // 工作台的待办卡片带着 ?status=PAID 进来，直接落到对应筛选
  const requested = String(route.query.status ?? '').toUpperCase()
  const initial = STATUS_FILTERS.find(candidate => candidate === requested) ?? null
  void orders.filterBy(initial)
})

useSeo({ title: () => t('merchant.orders.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <section data-testid="merchant-orders-page" class="space-y-5">
    <header class="space-y-1.5">
      <h1 class="text-xl font-bold text-[var(--md-sys-color-on-surface)]">{{ t('merchant.orders.title') }}</h1>
      <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('merchant.orders.description') }}
      </p>
    </header>

    <MerchantSuspendedNotice />

    <!-- eslint-disable-next-line vue/no-deprecated-slot-attribute -- Material Web components expose native named slots. -->
    <div data-testid="merchant-orders-filters" class="flex flex-wrap gap-2">
      <md-filter-chip
        v-for="filter in STATUS_FILTERS"
        :key="filter ?? 'all'"
        :data-testid="`merchant-orders-filter-${(filter ?? 'all').toLowerCase()}`"
        :label="filter ? t(`merchant.orders.status.${filter.toLowerCase()}`) : t('merchant.orders.status.all')"
        :selected="orders.status.value === filter || undefined"
        @click="orders.filterBy(filter)"
      />
    </div>

    <div v-if="orders.loadFailed.value" role="alert" data-testid="merchant-orders-error" class="flex items-center gap-3 py-6 text-sm">
      {{ t('common.loadFailed') }}
      <md-text-button :disabled="orders.pending.value || undefined" @click="orders.refresh">{{ t('common.retry') }}</md-text-button>
    </div>
    <div v-if="!orders.loaded.value && !orders.loadFailed.value" data-testid="merchant-orders-skeleton" class="space-y-3" aria-hidden="true">
      <div v-for="placeholder in 3" :key="placeholder" class="ef-shimmer h-32 rounded-[var(--md-sys-shape-large)]" />
    </div>

    <EmptyState
      v-else-if="orders.loaded.value && !orders.loadFailed.value && orders.orders.value.length === 0"
      data-testid="merchant-orders-empty"
      :message="t('merchant.orders.empty')"
    />

    <div v-else class="space-y-3">
      <article
        v-for="item in orders.orders.value"
        :key="item.order.id"
        :data-testid="`merchant-order-${item.order.id}`"
        class="space-y-3 rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)] p-4"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-3">
            <NuxtLink
              :to="`/merchant/orders/${item.order.id}`"
              class="font-mono text-sm text-[var(--md-sys-color-primary)] hover:underline"
            >
              {{ item.order.orderNo }}
            </NuxtLink>
            <span class="rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2.5 py-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ t(`merchant.orders.status.${item.order.status.toLowerCase()}`) }}
            </span>
          </div>
          <span class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
            <template v-if="!isZeroAmount(item.order.totalAmount)">¥{{ item.order.totalAmount }}</template>
            <template v-if="item.order.totalPoints > 0">
              {{ isZeroAmount(item.order.totalAmount) ? '' : ' / ' }}{{ item.order.totalPoints }} {{ t('merchant.orders.points') }}
            </template>
          </span>
        </div>

        <ul class="space-y-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
          <li v-for="line in item.order.lines" :key="line.id">
            {{ line.productTitle }} · {{ line.skuName }} × {{ line.quantity }}
          </li>
        </ul>

        <div class="flex flex-wrap items-end justify-between gap-3">
          <dl class="space-y-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            <div class="flex gap-2">
              <dt>{{ t('merchant.orders.buyer') }}</dt>
              <dd>{{ item.buyerName ?? t('merchant.orders.buyerUnknown') }}</dd>
            </div>
            <div v-if="item.order.shipment" class="flex gap-2">
              <dt>{{ t('merchant.orders.receiver') }}</dt>
              <dd>
                {{ item.order.shipment.receiverName }} {{ item.order.shipment.receiverPhone }}
                · {{ formatShippingAddress(item.order.shipment) }}
              </dd>
            </div>
            <div v-if="item.order.shipment?.trackingNo" class="flex gap-2">
              <dt>{{ t('merchant.orders.tracking') }}</dt>
              <dd><TrackingLink :carrier="item.order.shipment.carrier" :tracking-no="item.order.shipment.trackingNo" /></dd>
            </div>
          </dl>

          <md-filled-button
            v-if="merchant.canFulfilOrders.value && canShip(item.order)"
            :data-testid="`merchant-order-ship-${item.order.id}`"
            :disabled="orders.busyId.value === item.order.id || undefined"
            @click="openShipDialog(item.order)"
          >
            {{ t('merchant.orders.ship') }}
          </md-filled-button>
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
      data-testid="merchant-ship-dialog"
      :title="t('merchant.orders.shipDialog.title')"
      @close="shipping = null"
    >
      <form class="space-y-4" @submit.prevent="confirmShip">
        <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('merchant.orders.shipDialog.hint') }}
        </p>
        <md-outlined-text-field
          class="w-full"
          data-testid="merchant-ship-carrier"
          :label="t('merchant.orders.shipDialog.carrier')"
          :value="shipForm.carrier"
          required
          @input="shipForm.carrier = valueFromEvent($event)"
        />
        <md-outlined-text-field
          class="w-full"
          data-testid="merchant-ship-tracking-no"
          :label="t('merchant.orders.shipDialog.trackingNo')"
          :value="shipForm.trackingNo"
          required
          @input="shipForm.trackingNo = valueFromEvent($event)"
        />
        <md-outlined-text-field
          class="w-full"
          data-testid="merchant-ship-note"
          type="textarea"
          :rows="2"
          :label="t('merchant.orders.shipDialog.note')"
          :value="shipForm.note"
          @input="shipForm.note = valueFromEvent($event)"
        />
        <div class="flex justify-end gap-2">
          <md-outlined-button type="button" @click="shipping = null">{{ t('common.cancel') }}</md-outlined-button>
          <md-filled-button
            data-testid="merchant-ship-confirm"
            type="submit"
            :disabled="!shipFormReady || orders.busyId.value !== null || undefined"
          >
            {{ t('merchant.orders.shipDialog.confirm') }}
          </md-filled-button>
        </div>
      </form>
    </ModalDialog>
  </section>
</template>
