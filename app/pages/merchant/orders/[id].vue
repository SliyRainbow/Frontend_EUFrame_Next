<script setup lang="ts">
/**
 * 商户平台 · 订单详情：成交明细、收货信息、发货、状态轨迹。
 *
 * 与列表页的分工：列表回答「有哪些单要处理」，这里回答「这一单到底怎么回事」——
 * 所以事件轨迹与这张单的售后只在这里出现，列表塞进去只会把每张卡片撑高一倍。
 *
 * 发货按钮看工作台的 canFulfilOrders：被平台暂停的店仍要把已付款的单发出去，关闭的店不能。
 * 买家申请了退款、店主还没处理完（model 的 holdsShipment）时发货按钮禁用，并给去处理售后的链接；
 * 后端同样会拒（409 after_sale_pending），撞上时重拉并提示——售后可能是在这一页打开之后才申请的。
 */
import { computed, onMounted, ref } from 'vue'
import { definePageMeta, useI18n, useRoute, useRuntimeConfig } from '#imports'
import MerchantSuspendedNotice from '../../../components/merchant/MerchantSuspendedNotice.vue'
import OrderAmountSummary from '../../../components/commerce/OrderAmountSummary.vue'
import TrackingLink from '../../../components/commerce/TrackingLink.vue'
import ModalDialog from '../../../components/ui/ModalDialog.vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useSeo } from '../../../composables/ui/useSeo'
import { useMerchantOrderSummary } from '../../../composables/commerce/useMerchantOrderSummary'
import { useMerchantWorkspace } from '../../../composables/commerce/useMerchantWorkspace'
import { ApiError } from '../../../services/http'
import {
  fetchMerchantOrderDetail,
  isAfterSalePendingError,
  shipMerchantOrder,
  type MerchantOrderDetail
} from '../../../features/commerce/api/merchant-order'
import { fetchMerchantOrderAfterSales } from '../../../features/commerce/api/merchant-after-sale'
import { holdsShipment, type AfterSale } from '../../../features/commerce/model/after-sale'
import { canShip, formatShippingAddress } from '../../../features/commerce/model/order'
import { isZeroAmount } from '../../../utils/amount'
import {
  afterSaleRefundValue,
  afterSaleStatusLabel,
  afterSaleStatusTone,
  formatAfterSaleTime,
  refundValueLabel
} from '../../../features/commerce/presentation/after-sale'

definePageMeta({ layout: 'merchant', middleware: ['merchant'] })

const { t, locale } = useI18n()
const route = useRoute()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
const summary = useMerchantOrderSummary()
const merchant = useMerchantWorkspace()

const orderId = computed(() => String(route.params.id ?? ''))
const detail = ref<MerchantOrderDetail | null>(null)
const loaded = ref(false)
const shipDialogOpen = ref(false)
const shipping = ref(false)
const shipForm = ref({ carrier: '', trackingNo: '', note: '' })
/** 这张单的售后（新的在前）。取不到时是空表：发货照给，后端仍会把关。 */
const afterSales = ref<AfterSale[]>([])

const order = computed(() => detail.value?.order.order ?? null)
/** 挡着发货的那张售后（规则在 model）：买家要退款，店主还没答复、平台还没裁定，或已经在退款。 */
const holdingAfterSale = computed(() => afterSales.value.find(holdsShipment) ?? null)

const shipFormReady = computed(() =>
  Boolean(shipForm.value.carrier.trim()) && Boolean(shipForm.value.trackingNo.trim()))

/** Material Web 的输入事件取值；与站内其它表单页一致。 */
function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

/**
 * 载入订单。
 *
 * 失败时保持 `loaded=false`，页面停在骨架屏——与站内其它详情页统一的失败表现
 * （不画错误块，异常由全局钩子弹 toast）。这里必须自己 catch：`void load()`
 * 抛出去就是一个没人接的 rejection。
 */
async function load() {
  try {
    detail.value = await fetchMerchantOrderDetail(orderId.value, { apiBase })
    loaded.value = true
    // 没付过款的单不会有售后，省一次请求
    if (detail.value.order.order.paidAt) void loadAfterSales()
    else afterSales.value = []
  } catch {
    loaded.value = false
  }
}

async function loadAfterSales() {
  try {
    afterSales.value = await fetchMerchantOrderAfterSales(orderId.value, { apiBase })
  } catch {
    // 全局错误钩子已提示；售后区不画，订单本身照常可看
  }
}

function openShipDialog() {
  shipForm.value = { carrier: '', trackingNo: '', note: '' }
  shipDialogOpen.value = true
}

async function confirmShip() {
  if (!shipFormReady.value || shipping.value) return
  shipping.value = true
  try {
    await shipMerchantOrder(orderId.value, {
      carrier: shipForm.value.carrier.trim(),
      trackingNo: shipForm.value.trackingNo.trim(),
      note: shipForm.value.note.trim() || null
    }, { apiBase })
    shipDialogOpen.value = false
    // 重拉而不是就地拼：发货会同时产生一条状态事件，拼出来的轨迹会缺这一条
    await load()
    void summary.refresh()
  } catch (error) {
    // 买家刚申请了退款：说清楚为什么发不了，重拉之后发货按钮会禁用并给出售后链接
    if (isAfterSalePendingError(error)) {
      if (error instanceof ApiError) error.silent = true
      shipDialogOpen.value = false
      feedback.warning(t('merchant.orders.afterSalePending'))
      await load()
    }
  } finally {
    shipping.value = false
  }
}

onMounted(() => { void load() })

useSeo({ title: () => t('merchant.orderDetail.title'), robots: 'noindex,nofollow' })
</script>

<template>
  <section data-testid="merchant-order-detail-page" class="space-y-5">
    <!-- 取不到数据一直停在骨架屏，异常靠全局 toast——与站内详情页统一的失败表现 -->
    <div v-if="!loaded || !order" data-testid="merchant-order-detail-skeleton" class="space-y-4" aria-hidden="true">
      <div class="ef-shimmer h-24 w-full rounded-[var(--md-sys-shape-large)]" />
      <div class="ef-shimmer h-48 w-full rounded-[var(--md-sys-shape-large)]" />
    </div>

    <template v-else>
      <header class="flex flex-wrap items-center justify-between gap-3">
        <div class="space-y-1">
          <h1 class="font-mono text-lg font-bold text-[var(--md-sys-color-on-surface)]">{{ order.orderNo }}</h1>
          <span class="rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2.5 py-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`merchant.orders.status.${order.status.toLowerCase()}`) }}
          </span>
        </div>
        <md-filled-button
          v-if="merchant.canFulfilOrders.value && canShip(order)"
          data-testid="merchant-order-detail-ship"
          :disabled="holdingAfterSale !== null || undefined"
          @click="openShipDialog"
        >
          {{ t('merchant.orders.ship') }}
        </md-filled-button>
      </header>

      <MerchantSuspendedNotice />

      <!-- 买家申请了退款、还没处理完：先处理售后再发货（发出去的话，钱退了货也到了买家手里） -->
      <div
        v-if="holdingAfterSale && canShip(order)"
        role="status"
        data-testid="merchant-order-detail-after-sale-hold"
        class="flex flex-wrap items-center justify-between gap-3 rounded-[var(--md-sys-shape-large)] bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
      >
        <p class="min-w-0 flex-1">{{ t('merchant.orderDetail.afterSaleHold') }}</p>
        <NuxtLink
          :to="`/merchant/after-sales/${holdingAfterSale.id}`"
          data-testid="merchant-order-detail-after-sale-link"
          class="shrink-0 font-semibold underline"
        >
          {{ t('merchant.orderDetail.handleAfterSale') }}
        </NuxtLink>
      </div>

      <!-- 这张单的售后：新的在前 -->
      <div
        v-if="afterSales.length"
        data-testid="merchant-order-detail-after-sales"
        class="space-y-2 rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)] p-4"
      >
        <h2 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">{{ t('merchant.orderDetail.afterSales') }}</h2>
        <ul class="divide-y divide-[var(--md-sys-color-outline-variant)]">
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
              class="ml-auto text-xs font-medium text-[var(--md-sys-color-primary)] hover:underline"
            >
              {{ t('merchant.orderDetail.viewAfterSale') }}
            </NuxtLink>
          </li>
        </ul>
      </div>

      <!-- 成交明细 -->
      <div class="space-y-3 rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)] p-4">
        <h2 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">{{ t('merchant.orderDetail.lines') }}</h2>
        <ul class="space-y-2">
          <li
            v-for="line in order.lines"
            :key="line.id"
            class="flex flex-wrap items-center justify-between gap-2 text-sm"
          >
            <span class="text-[var(--md-sys-color-on-surface)]">{{ line.productTitle }} · {{ line.skuName }}</span>
            <span class="text-[var(--md-sys-color-on-surface-variant)]">
              <template v-if="line.unitPriceAmount">¥{{ line.unitPriceAmount }}</template>
              <template v-if="line.unitPricePoints !== null">
                {{ line.unitPriceAmount ? ' / ' : '' }}{{ line.unitPricePoints }} {{ t('merchant.orders.points') }}
              </template>
              × {{ line.quantity }}
            </span>
          </li>
        </ul>
        <OrderAmountSummary :order="order" class="border-t border-[var(--md-sys-color-outline-variant)] pt-3" />
        <p class="text-right text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
          {{ t('merchant.orderDetail.total') }}
          <template v-if="!isZeroAmount(order.totalAmount)">¥{{ order.totalAmount }}</template>
          <template v-if="order.totalPoints > 0">
            {{ isZeroAmount(order.totalAmount) ? '' : ' / ' }}{{ order.totalPoints }} {{ t('merchant.orders.points') }}
          </template>
        </p>
        <!-- 合计列的是成交标价（双价单两种都写），买家实际用什么付清的单独写明：退款要原路退回 -->
        <dl v-if="order.paymentMethod" class="flex justify-end gap-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          <dt>{{ t('merchant.orderDetail.paymentMethod') }}</dt>
          <dd data-testid="merchant-order-detail-payment-method">
            {{ t(`merchant.orderDetail.paymentMethodValue.${order.paymentMethod.toLowerCase()}`) }}
          </dd>
        </dl>
      </div>

      <!-- 收货与物流：V57 之前的老单没有收货信息 -->
      <div
        v-if="order.shipment"
        data-testid="merchant-order-detail-shipment"
        class="space-y-2 rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)] p-4 text-sm"
      >
        <h2 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">{{ t('merchant.orderDetail.shipment') }}</h2>
        <dl class="space-y-1 text-[var(--md-sys-color-on-surface-variant)]">
          <div class="flex gap-2">
            <dt>{{ t('merchant.orders.receiver') }}</dt>
            <dd>{{ order.shipment.receiverName }} {{ order.shipment.receiverPhone }}</dd>
          </div>
          <div class="flex gap-2">
            <dt>{{ t('merchant.orderDetail.address') }}</dt>
            <dd>{{ formatShippingAddress(order.shipment) }}</dd>
          </div>
          <div v-if="order.shipment.postalCode" class="flex gap-2">
            <dt>{{ t('merchant.orderDetail.postalCode') }}</dt>
            <dd>{{ order.shipment.postalCode }}</dd>
          </div>
          <div v-if="order.shipment.trackingNo" class="flex gap-2">
            <dt>{{ t('merchant.orders.tracking') }}</dt>
            <dd><TrackingLink :carrier="order.shipment.carrier" :tracking-no="order.shipment.trackingNo" /></dd>
          </div>
          <div v-if="order.shipment.merchantNote" class="flex gap-2">
            <dt>{{ t('merchant.orderDetail.shipNote') }}</dt>
            <dd>{{ order.shipment.merchantNote }}</dd>
          </div>
        </dl>
      </div>

      <!-- 状态轨迹 -->
      <div class="space-y-2 rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)] p-4">
        <h2 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">{{ t('merchant.orderDetail.timeline') }}</h2>
        <ol class="space-y-2 text-sm text-[var(--md-sys-color-on-surface-variant)]">
          <li v-for="(event, index) in detail?.events ?? []" :key="index" class="flex flex-wrap gap-2">
            <span>{{ t(`merchant.orders.status.${event.to.toLowerCase()}`) }}</span>
            <span class="opacity-70">{{ event.createdAt }}</span>
            <span v-if="event.note" class="opacity-70">· {{ event.note }}</span>
          </li>
        </ol>
      </div>
    </template>

    <ModalDialog
      :open="shipDialogOpen"
      data-testid="merchant-order-detail-ship-dialog"
      :title="t('merchant.orders.shipDialog.title')"
      @close="shipDialogOpen = false"
    >
      <form class="space-y-4" @submit.prevent="confirmShip">
        <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('merchant.orders.shipDialog.hint') }}
        </p>
        <md-outlined-text-field
          class="w-full"
          data-testid="merchant-order-detail-carrier"
          :label="t('merchant.orders.shipDialog.carrier')"
          :value="shipForm.carrier"
          required
          @input="shipForm.carrier = valueFromEvent($event)"
        />
        <md-outlined-text-field
          class="w-full"
          data-testid="merchant-order-detail-tracking-no"
          :label="t('merchant.orders.shipDialog.trackingNo')"
          :value="shipForm.trackingNo"
          required
          @input="shipForm.trackingNo = valueFromEvent($event)"
        />
        <md-outlined-text-field
          class="w-full"
          data-testid="merchant-order-detail-note"
          type="textarea"
          :rows="2"
          :label="t('merchant.orders.shipDialog.note')"
          :value="shipForm.note"
          @input="shipForm.note = valueFromEvent($event)"
        />
        <div class="flex justify-end gap-2">
          <md-outlined-button type="button" @click="shipDialogOpen = false">{{ t('common.cancel') }}</md-outlined-button>
          <md-filled-button
            data-testid="merchant-order-detail-ship-confirm"
            type="submit"
            :disabled="!shipFormReady || shipping || undefined"
          >
            {{ t('merchant.orders.shipDialog.confirm') }}
          </md-filled-button>
        </div>
      </form>
    </ModalDialog>
  </section>
</template>
