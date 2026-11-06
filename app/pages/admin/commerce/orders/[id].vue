<script setup lang="ts">
/**
 * 后台订单详情：一张单从下单到办结的全部经过，客服与核对退款的人都从这里看。
 *
 * 单独成页而不是弹层（与用户详情同一做法）：一张单要看的东西多——商品、收货、状态变迁、每一笔现金收款、
 * 售后与退款——而且要能从退款核对台、售后详情、待退回的款项直接链过来，刷新、转发链接都还在。
 *
 * 左栏是这张单本身（买了什么、经过了哪些状态），右栏是围绕它的钱与人：收货、现金收款、售后、退款。
 * 只读；裁定与核对各有各的台，这里只给入口。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, navigateTo, useI18n, useRoute, useRuntimeConfig } from '#imports'
import PageHeader from '../../../../components/content/common/PageHeader.vue'
import AdminCommerceStatus from '../../../../components/admin/commerce/AdminCommerceStatus.vue'
import AdminCommerceTimeline from '../../../../components/admin/commerce/AdminCommerceTimeline.vue'
import AdminCopyableText from '../../../../components/admin/commerce/AdminCopyableText.vue'
import MerchantAvatar from '../../../../components/commerce/MerchantAvatar.vue'
import OrderAmountSummary from '../../../../components/commerce/OrderAmountSummary.vue'
import TrackingLink from '../../../../components/commerce/TrackingLink.vue'
import { useFeedback } from '../../../../composables/ui/useFeedback'
import { useSeo } from '../../../../composables/ui/useSeo'
import { useAuthSession } from '../../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../../composables/ui/useRequestScope'
import { ApiError } from '../../../../services/http'
import { fetchAdminOrder } from '../../../../features/commerce/api/order-admin'
import type { AfterSale, Refund } from '../../../../features/commerce/model/after-sale'
import {
  formatShippingAddress,
  isCashPayable,
  isPointsPayable,
  type Order,
  type OrderLine
} from '../../../../features/commerce/model/order'
import type { AdminOrderDetail } from '../../../../features/commerce/model/order-admin'
import { formatOrderTime } from '../../../../features/commerce/presentation/order'
import { formatMoneyAmount } from '../../../../utils/amount'
import { isValidId, routeParamId } from '../../../../utils/id'

definePageMeta({ layout: 'admin', middleware: ['admin', 'administrator'] })

const PAGE = 'admin.orders.detail'

const { t, locale } = useI18n()
const route = useRoute()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
useSeo({ title: () => t(`${PAGE}.title`), robots: 'noindex,nofollow' })

const orderId = computed(() => routeParamId(route.params.id as string | string[] | undefined))
const detail = ref<AdminOrderDetail | null>(null)
/** 编号合法就从「加载中」起步：挂载前的第一帧不该闪一下「找不到这张订单」。 */
const pending = ref(isValidId(orderId.value))
const failed = ref(false)
const { sessionKey } = useAuthSession()
const identity = computed(() => JSON.stringify([sessionKey.value, orderId.value]))
const reads = useRequestScope(identity)
watch(identity, () => { detail.value = null; pending.value = false; failed.value = false }, { flush: 'sync' })
watch(orderId, () => { void load() })

const order = computed<Order | null>(() => detail.value?.order ?? null)
const quantity = computed(() => order.value?.lines.reduce((sum, line) => sum + line.quantity, 0) ?? 0)

async function load() {
  if (!isValidId(orderId.value)) return
  const request = reads.begin(true)
  pending.value = true
  failed.value = false
  try {
    const result = await fetchAdminOrder(orderId.value, { apiBase, signal: request.signal })
    if (request.current()) detail.value = result
  } catch (error) {
    if (!request.current()) return
    failed.value = true
    if (error instanceof ApiError) error.silent = true
    feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

function money(amount: string | null): string {
  return t('admin.commerce.money', { amount: formatMoneyAmount(amount) })
}

function points(value: number): string {
  return t('admin.commerce.points', { points: value })
}

/** 标价：现金价、积分价各有就都写上（双价商品两样都能付，写成「或」）。 */
function priceOptions(amount: string | null, pointValue: number | null): string {
  const options: string[] = []
  if (amount !== null) options.push(money(amount))
  if (pointValue !== null) options.push(points(pointValue))
  return options.join(t('admin.commerce.or')) || t('admin.commerce.none')
}

function lineTotal(line: OrderLine): string {
  return priceOptions(line.unitPriceAmount === null ? null : line.lineTotalAmount,
    line.unitPricePoints === null ? null : line.lineTotalPoints)
}

/** 合计：付清了的按实际付款方式，没付的写可选的成交标价。 */
function totalLabel(current: Order): string {
  if (current.paymentMethod === 'POINTS') return points(current.totalPoints)
  if (current.paymentMethod !== null) return money(current.totalAmount)
  return priceOptions(isCashPayable(current) ? current.totalAmount : null,
    isPointsPayable(current) ? current.totalPoints : null)
}

function afterSaleValue(sale: AfterSale): string {
  return sale.refundAmount !== null ? money(sale.refundAmount) : points(sale.refundPoints)
}

function refundValue(refund: Refund): string {
  return refund.points !== null ? points(refund.points) : money(refund.amount)
}

/** 结果不明、没退成的退款各有核对台的一栏。 */
function refundDeskLink(refund: Refund): string | null {
  if (refund.status === 'UNKNOWN') return '/admin/commerce/refunds'
  if (refund.status === 'FAILED') return '/admin/commerce/refunds?tab=failed'
  return null
}

function time(iso: string | null): string {
  return formatOrderTime(iso, locale.value)
}

onMounted(() => { void load() })
</script>

<!-- Material Web components expose native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section data-testid="admin-order-detail-page" class="space-y-5 pb-8">
    <PageHeader icon="i-lucide-receipt-text" :title="t(`${PAGE}.title`)" :description="order?.orderNo ?? ''">
      <template #actions>
        <md-outlined-button type="button" data-testid="admin-order-detail-back" @click="navigateTo('/admin/commerce/orders')">
          <UIcon slot="icon" name="i-lucide-arrow-left" />
          {{ t(`${PAGE}.back`) }}
        </md-outlined-button>
      </template>
    </PageHeader>

    <div
      v-if="pending && !detail"
      class="grid min-h-48 place-items-center rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)]"
    >
      <md-circular-progress indeterminate :aria-label="t('admin.common.loading')" />
    </div>

    <div v-else-if="failed" role="alert" class="flex items-center justify-center gap-3 p-12 text-sm">
      {{ t('admin.common.operationFailed') }}
      <md-text-button data-testid="admin-order-detail-retry" @click="load">{{ t('common.retry') }}</md-text-button>
    </div>

    <div
      v-else-if="!detail || !order"
      data-testid="admin-order-detail-missing"
      class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-12 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]"
    >
      {{ t(`${PAGE}.missing`) }}
    </div>

    <template v-else>
      <!-- 概要：哪张单、谁卖给谁、付了多少、怎么付的、走到哪一步 -->
      <section
        data-testid="admin-order-detail-summary"
        class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-5"
      >
        <div class="flex flex-wrap items-center gap-3">
          <AdminCopyableText :value="order.orderNo" :label="t(`${PAGE}.orderNo`)" test-id="admin-order-detail-order-no" />
          <AdminCommerceStatus kind="order" :status="order.status" />
        </div>
        <dl class="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 xl:grid-cols-4">
          <div>
            <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.merchant`) }}</dt>
            <dd class="mt-1 flex items-center gap-2">
              <MerchantAvatar :src="order.merchantAvatarUrl" :name="order.merchantName" size="sm" />
              <NuxtLink
                :to="`/admin/commerce/orders?merchantId=${order.merchantId}`"
                class="text-[var(--md-sys-color-primary)] hover:underline"
              >
                {{ order.merchantName ?? t('admin.commerce.unknownMerchant', { id: order.merchantId }) }}
              </NuxtLink>
            </dd>
          </div>
          <div>
            <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.buyer`) }}</dt>
            <dd class="mt-1">
              <NuxtLink :to="`/admin/users/${order.buyerUserId}`" class="text-[var(--md-sys-color-primary)] hover:underline">
                {{ t('admin.commerce.userId', { id: order.buyerUserId }) }}
              </NuxtLink>
            </dd>
          </div>
          <div>
            <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.total`) }}</dt>
            <dd data-testid="admin-order-detail-total" class="mt-1 font-semibold tabular-nums">{{ totalLabel(order) }}</dd>
          </div>
          <div>
            <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.paymentMethod`) }}</dt>
            <dd class="mt-1">
              {{ order.paymentMethod ? t(`admin.commerce.paymentMethod.${order.paymentMethod}`) : t('admin.orders.unpaid') }}
            </dd>
          </div>
          <div>
            <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.createdAt`) }}</dt>
            <dd class="mt-1">{{ time(order.createdAt) }}</dd>
          </div>
          <div>
            <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.paidAt`) }}</dt>
            <dd class="mt-1">{{ time(order.paidAt) }}</dd>
          </div>
          <div v-if="order.cancelledAt" class="sm:col-span-2">
            <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.cancelled`) }}</dt>
            <dd class="mt-1 break-words">{{ time(order.cancelledAt) }} · {{ order.cancelReason ?? t('admin.commerce.none') }}</dd>
          </div>
        </dl>
      </section>

      <div class="grid gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div class="min-w-0 space-y-5">
          <!-- 商品明细：成交快照 -->
          <section class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-5" data-testid="admin-order-detail-lines">
            <h2 class="font-bold text-[var(--md-sys-color-on-surface)]">{{ t(`${PAGE}.lines`, { count: quantity }) }}</h2>
            <ul class="mt-3 divide-y divide-[var(--md-sys-color-outline-variant)]">
              <li v-for="line in order.lines" :key="line.id" :data-testid="`admin-order-detail-line-${line.id}`" class="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-3 text-sm">
                <div class="min-w-0">
                  <p class="break-words font-medium text-[var(--md-sys-color-on-surface)]">{{ line.productTitle }}</p>
                  <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                    {{ t(`${PAGE}.lineSku`, { sku: line.skuName }) }} · {{ priceOptions(line.unitPriceAmount, line.unitPricePoints) }} × {{ line.quantity }}
                  </p>
                </div>
                <span class="tabular-nums">{{ lineTotal(line) }}</span>
              </li>
            </ul>
            <OrderAmountSummary :order="order" class="mt-1 border-t border-[var(--md-sys-color-outline-variant)] pt-3" />
          </section>

          <section class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-5">
            <h2 class="mb-3 font-bold text-[var(--md-sys-color-on-surface)]">{{ t(`${PAGE}.timeline`) }}</h2>
            <AdminCommerceTimeline kind="order" :events="detail.timeline" test-id="admin-order-detail-timeline" />
          </section>
        </div>

        <div class="min-w-0 space-y-5">
          <!-- 收货：下单时刻的快照 -->
          <section class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-5 text-sm" data-testid="admin-order-detail-shipment">
            <h2 class="mb-3 font-bold text-[var(--md-sys-color-on-surface)]">{{ t(`${PAGE}.shipment.title`) }}</h2>
            <dl v-if="order.shipment" class="grid gap-x-4 gap-y-2 sm:grid-cols-[5.5rem_minmax(0,1fr)]">
              <dt class="text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.shipment.receiver`) }}</dt>
              <dd>{{ order.shipment.receiverName }} {{ order.shipment.receiverPhone }}</dd>
              <dt class="text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.shipment.address`) }}</dt>
              <dd class="break-words">
                {{ formatShippingAddress(order.shipment) }}
                <span v-if="order.shipment.postalCode" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">（{{ order.shipment.postalCode }}）</span>
              </dd>
              <dt class="text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.shipment.tracking`) }}</dt>
              <dd>
                <template v-if="order.shipment.carrier">
                  <TrackingLink :carrier="order.shipment.carrier" :tracking-no="order.shipment.trackingNo" />
                  <span class="block text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.shipment.shippedAt`, { time: time(order.shipment.shippedAt) }) }}</span>
                </template>
                <span v-else class="text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.shipment.notShipped`) }}</span>
              </dd>
              <template v-if="order.shipment.merchantNote">
                <dt class="text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.shipment.note`) }}</dt>
                <dd class="break-words">{{ order.shipment.merchantNote }}</dd>
              </template>
              <template v-if="order.shipment.confirmedAt">
                <dt class="text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.shipment.confirmedAt`) }}</dt>
                <dd>{{ time(order.shipment.confirmedAt) }}</dd>
              </template>
            </dl>
            <p v-else class="text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.shipment.none`) }}</p>
          </section>

          <!-- 现金收款：开过的每一个支付链接；没能入账的要退回 -->
          <section class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-5 text-sm" data-testid="admin-order-detail-payments">
            <h2 class="mb-3 font-bold text-[var(--md-sys-color-on-surface)]">{{ t(`${PAGE}.payments.title`) }}</h2>
            <ul v-if="detail.payments.length" class="space-y-3">
              <li
                v-for="payment in detail.payments"
                :key="payment.payNo"
                :data-testid="`admin-order-detail-payment-${payment.payNo}`"
                class="space-y-1 rounded-[var(--md-sys-shape-medium)] border border-[var(--md-sys-color-outline-variant)] p-3"
              >
                <div class="flex flex-wrap items-center gap-2">
                  <AdminCommerceStatus kind="payment" :status="payment.status" />
                  <span class="font-medium tabular-nums">{{ money(payment.amount) }}</span>
                  <span class="font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ payment.payNo }}</span>
                </div>
                <p class="text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]">{{ t(`admin.commerce.paymentStatusHint.${payment.status}`) }}</p>
                <p class="flex flex-wrap items-center gap-x-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t('admin.commerce.channelTradeNo') }}
                  <AdminCopyableText :value="payment.channelTradeNo" :label="t('admin.commerce.channelTradeNo')" />
                  <span v-if="payment.paidAt"> · {{ t(`${PAGE}.payments.paidAt`, { time: time(payment.paidAt) }) }}</span>
                </p>
                <NuxtLink
                  v-if="payment.status === 'UNAPPLIED'"
                  to="/admin/commerce/refunds?tab=due"
                  :data-testid="`admin-order-detail-payment-due-${payment.payNo}`"
                  class="inline-block text-xs font-medium text-[var(--md-sys-color-primary)] hover:underline"
                >
                  {{ t(`${PAGE}.payments.toDue`) }}
                </NuxtLink>
              </li>
            </ul>
            <p v-else class="text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.payments.empty`) }}</p>
          </section>

          <!-- 这张单的售后：裁定在售后台做 -->
          <section class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-5 text-sm" data-testid="admin-order-detail-after-sales">
            <h2 class="mb-3 font-bold text-[var(--md-sys-color-on-surface)]">{{ t(`${PAGE}.afterSales.title`) }}</h2>
            <ul v-if="detail.afterSales.length" class="space-y-2">
              <li
                v-for="sale in detail.afterSales"
                :key="sale.id"
                class="flex flex-wrap items-center justify-between gap-2 rounded-[var(--md-sys-shape-medium)] border border-[var(--md-sys-color-outline-variant)] p-3"
              >
                <div class="min-w-0 space-y-0.5">
                  <p class="flex flex-wrap items-center gap-2">
                    <AdminCommerceStatus kind="afterSale" :status="sale.status" />
                    <span>{{ t(`admin.commerce.afterSaleType.${sale.type}`) }} · {{ afterSaleValue(sale) }}</span>
                  </p>
                  <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.afterSales.createdAt`, { time: time(sale.createdAt) }) }}</p>
                </div>
                <NuxtLink
                  :to="`/admin/commerce/after-sales?id=${sale.id}`"
                  :data-testid="`admin-order-detail-after-sale-${sale.id}`"
                  class="text-xs font-medium text-[var(--md-sys-color-primary)] hover:underline"
                >
                  {{ sale.status === 'ESCALATED' ? t(`${PAGE}.afterSales.decide`) : t(`${PAGE}.afterSales.view`) }}
                </NuxtLink>
              </li>
            </ul>
            <p v-else class="text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.afterSales.empty`) }}</p>
          </section>

          <!-- 这张单的退款：售后退款与退回没能入账的现金 -->
          <section class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-5 text-sm" data-testid="admin-order-detail-refunds">
            <h2 class="mb-3 font-bold text-[var(--md-sys-color-on-surface)]">{{ t(`${PAGE}.refunds.title`) }}</h2>
            <ul v-if="detail.refunds.length" class="space-y-2">
              <li
                v-for="refund in detail.refunds"
                :key="refund.id"
                :data-testid="`admin-order-detail-refund-${refund.id}`"
                class="space-y-1 rounded-[var(--md-sys-shape-medium)] border border-[var(--md-sys-color-outline-variant)] p-3"
              >
                <p class="flex flex-wrap items-center gap-2">
                  <AdminCommerceStatus kind="refund" :status="refund.status" />
                  <span class="font-medium tabular-nums">{{ refundValue(refund) }}</span>
                  <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                    {{ t(`admin.commerce.paymentMethod.${refund.method}`) }} · {{ refund.refundNo }}
                  </span>
                </p>
                <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  {{ refund.afterSaleId ? t(`${PAGE}.refunds.forAfterSale`) : t(`${PAGE}.refunds.forUnapplied`) }}
                  · {{ t(`${PAGE}.refunds.startedAt`, { time: time(refund.createdAt) }) }}
                  <template v-if="refund.finishedAt"> · {{ t(`${PAGE}.refunds.finishedAt`, { time: time(refund.finishedAt) }) }}</template>
                </p>
                <p v-if="refund.failureReason" class="break-words text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t(`${PAGE}.refunds.failureReason`, { reason: refund.failureReason }) }}
                </p>
                <NuxtLink
                  v-if="refundDeskLink(refund)"
                  :to="refundDeskLink(refund)!"
                  :data-testid="`admin-order-detail-refund-desk-${refund.id}`"
                  class="inline-block text-xs font-medium text-[var(--md-sys-color-primary)] hover:underline"
                >
                  {{ t(`${PAGE}.refunds.toDesk`) }}
                </NuxtLink>
              </li>
            </ul>
            <p v-else class="text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.refunds.empty`) }}</p>
          </section>
        </div>
      </div>
    </template>
  </section>
</template>
