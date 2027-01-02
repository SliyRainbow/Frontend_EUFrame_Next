<script setup lang="ts">
/**
 * 买家订单详情居中圆角弹窗。
 *
 * 在「我的订单」列表页原地弹出，保留列表筛选与滚动位置；
 * 点击「申请售后」或「评价」时在同一弹窗壳体内平滑切换为表单视图，不叠加第二层弹窗；
 * 订单信息与费用明细双栏并排消除空白区，状态流转留痕收敛为紧凑底栏。
 */
import { computed, defineAsyncComponent, onMounted, ref, watch } from 'vue'
import { navigateTo, useI18n, useRuntimeConfig } from '#imports'
import { submitPaymentForm } from '../../features/commerce/api/paymentSubmit'
import type { OnlinePaymentChannel } from '../../features/commerce/api/paymentChannels'
import OrderAmountSummary from './OrderAmountSummary.vue'
import OrderItems from './OrderItems.vue'
import OrderLineEvaluation from './OrderLineEvaluation.vue'
import OrderPrice from './OrderPrice.vue'
import OrderTimeline from './OrderTimeline.vue'
import PaymentChannelDialog from './PaymentChannelDialog.vue'
import IconButton from '../ui/IconButton.vue'
import LoadErrorState from '../ui/LoadErrorState.vue'
import ModalDialog from '../ui/ModalDialog.vue'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useOrderBuyAgain } from '../../composables/commerce/useOrderBuyAgain'
import { useCopyWithFeedback } from '../../composables/ui/useCopyWithFeedback'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useMaterialWebGroups } from '../../composables/ui/useMaterialWebGroups'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { useCurrentUserProfile } from '../../composables/user/useCurrentUserProfile'
import { ApiError } from '../../services/http'
import {
  cancelOrder,
  confirmOrderReceipt,
  fetchOrderDetail,
  isOrderAlreadyPaidError,
  payOrder,
  syncPayment
} from '../../features/commerce/api/order'
import { fetchMyOrderEvaluations } from '../../features/commerce/api/productEvaluation'
import { fetchOrderAfterSales } from '../../features/commerce/api/afterSale'
import {
  afterSaleTypesFor,
  isAfterSaleOpen,
  MAX_AFTER_SALE_REQUESTS_PER_ORDER,
  type AfterSale
} from '../../features/commerce/model/afterSale'
import {
  afterSaleRefundValue,
  afterSaleStatusLabel,
  afterSaleStatusTone,
  formatAfterSaleTime,
  refundValueLabel
} from '../../features/commerce/presentation/afterSale'
import type { MyEvaluation } from '../../features/commerce/model/evaluation'
import { compareAmounts, normalizeAmount } from '../../utils/amount'
import {
  formatOrderTime,
  hasOrderChargeAdjustment,
  orderAmountLabelKey,
  orderTotalPrice
} from '../../features/commerce/presentation/order'
import {
  canCancel,
  canConfirmReceipt,
  canPay,
  isCashPayable,
  isPointsPayable,
  type Order,
  type OrderEvent,
  type OrderLine,
  type OrderStatus
} from '../../features/commerce/model/order'

const AfterSaleRequestDialog = defineAsyncComponent(() => import('./AfterSaleRequestDialog.vue'))
const OrderLineEvaluationDialog = defineAsyncComponent(() => import('./OrderLineEvaluationDialog.vue'))

const props = defineProps<{
  open: boolean
  orderId: string | null
}>()

const emit = defineEmits<{
  close: []
  updated: []
}>()

const { t, locale } = useI18n()
useMaterialWebGroups(['outlined-button', 'radio', 'checkbox'], () => props.open)
const feedback = useFeedback()
const { copyText } = useCopyWithFeedback()
const buyAgain = useOrderBuyAgain()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined

const normalizedId = computed(() => (props.open && props.orderId ? String(props.orderId).trim() : ''))
const { sessionKey, isAuthenticated } = useAuthSession()
const identity = computed(() => JSON.stringify([sessionKey.value, normalizedId.value]))
const reads = useRequestScope(identity)
const writes = useRequestScope(identity)
const evaluationReads = useRequestScope(identity)
const afterSaleReads = useRequestScope(identity)

const order = ref<Order | null>(null)
const events = ref<OrderEvent[]>([])
const pending = ref(false)
const busy = ref(false)
const reordering = ref(false)
const cancelling = ref(false)
const loadFailed = ref(false)
const onlinePaymentOpen = ref(false)
const syncing = ref(false)

const evaluationsByLine = ref<ReadonlyMap<string, MyEvaluation> | null>(null)
const evaluatingLine = ref<OrderLine | null>(null)
const evaluationMounted = ref(false)
const afterSales = ref<AfterSale[] | null>(null)
const requestingAfterSale = ref(false)
const afterSaleMounted = ref(false)

watch(requestingAfterSale, (open) => {
  if (open) afterSaleMounted.value = true
}, { flush: 'sync' })

watch(evaluatingLine, (line) => {
  if (line !== null) evaluationMounted.value = true
}, { flush: 'sync' })

const activeSubView = computed<'after-sale' | 'evaluation' | null>(() => {
  if (requestingAfterSale.value && order.value && requestableTypes.value.length > 0) return 'after-sale'
  if (evaluatingLine.value && order.value) return 'evaluation'
  return null
})

const headerTitle = computed(() => {
  if (activeSubView.value === 'after-sale') return t('pages.afterSales.request.title')
  if (activeSubView.value === 'evaluation') return t('pages.orders.evaluation.title')
  return t('pages.orders.detailTitle')
})

function backToDetail() {
  if (activeSubView.value === 'after-sale') requestingAfterSale.value = false
  else if (activeSubView.value === 'evaluation') evaluatingLine.value = null
}

function handleBackdropOrEscape() {
  if (activeSubView.value !== null) {
    backToDetail()
    return
  }
  emit('close')
}

async function load() {
  const targetId = normalizedId.value
  if (!targetId) return
  const request = reads.begin(true)
  evaluationReads.invalidate()
  afterSaleReads.invalidate()
  evaluationsByLine.value = null
  afterSales.value = null
  pending.value = true
  loadFailed.value = false
  try {
    const detail = await fetchOrderDetail(targetId, { apiBase, signal: request.signal })
    if (!request.current()) return
    order.value = detail.order
    events.value = detail.events
    if (detail.order.status === 'FULFILLED') void loadEvaluations(detail.order.id)
    if (detail.order.paidAt) void loadAfterSales(detail.order.id)
    else afterSales.value = []
  } catch (error) {
    if (error instanceof ApiError) error.silent = true
    if (!request.current()) return
    loadFailed.value = true
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

function handleError(error: unknown) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('pages.orders.operationFailed'))
  if (isOrderAlreadyPaidError(error)) {
    void load()
    emit('updated')
  }
}

async function dispatch(action: (signal: AbortSignal) => Promise<unknown>, successKey: string) {
  if (busy.value || !order.value) return
  const request = writes.begin()
  const orderNo = order.value.orderNo
  busy.value = true
  try {
    await action(request.signal)
    if (!request.current()) return
    feedback.success(t(successKey, { no: orderNo }))
    emit('updated')
    await load()
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) busy.value = false
    request.finish()
  }
}

function payWithPoints() {
  const current = order.value
  if (!current) return
  void dispatch(signal => payOrder(current.id, 'POINTS', { apiBase, signal }), 'pages.orders.paid')
}

function confirmReceipt() {
  const current = order.value
  if (!current) return
  void dispatch(signal => confirmOrderReceipt(current.id, { apiBase, signal }), 'pages.orders.receiptConfirmed')
}

async function payWithCash(channel: OnlinePaymentChannel) {
  const current = order.value
  if (!current || busy.value) return
  const request = writes.begin()
  busy.value = true
  try {
    const result = await payOrder(current.id, 'CASH', { apiBase, signal: request.signal, channel })
    if (!request.current()) return
    if (result.payment) {
      submitPaymentForm(result.payment)
      return
    }
    emit('updated')
    await load()
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) busy.value = false
    request.finish()
  }
}

const { profile, revalidate: revalidateProfile } = useCurrentUserProfile()
const balanceAmount = computed(() => normalizeAmount(profile.value?.balance ?? null))

function balanceSufficient(): boolean {
  const current = order.value
  const balance = balanceAmount.value
  if (!current || balance === null) return false
  return (compareAmounts(balance, current.totalAmount) ?? -1) >= 0
}

function payWithBalance() {
  const current = order.value
  if (!current) return
  void dispatch(signal => payOrder(current.id, 'BALANCE', { apiBase, signal }), 'pages.orders.paid')
}

async function syncPaymentStatus() {
  if (syncing.value || !order.value) return
  const request = writes.begin()
  syncing.value = true
  try {
    await syncPayment(order.value.id, { apiBase, signal: request.signal })
    if (!request.current()) return
    emit('updated')
    await load()
    if (request.current()) feedback.success(t('pages.orders.synced'))
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) syncing.value = false
    request.finish()
  }
}

async function confirmCancel() {
  const current = order.value
  if (!current) return
  const request = writes.begin()
  await dispatch(signal => cancelOrder(current.id, { apiBase, signal }), 'pages.orders.cancelled')
  if (request.current()) cancelling.value = false
  request.finish()
}

async function reorderCurrentOrder() {
  const current = order.value
  if (!current || busy.value || reordering.value) return
  const request = writes.begin()
  busy.value = true
  reordering.value = true
  try {
    const result = await buyAgain.reorder(current, request.signal)
    if (!request.current()) return
    buyAgain.notifyResult(result)
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) {
      busy.value = false
      reordering.value = false
    }
    request.finish()
  }
}

async function loadEvaluations(id: string) {
  const request = evaluationReads.begin(true)
  try {
    const list = await fetchMyOrderEvaluations(id, { apiBase, signal: request.signal })
    if (!request.current()) return
    evaluationsByLine.value = new Map(list.map(evaluation => [evaluation.orderLineId, evaluation]))
  } catch {
    // 取不到就不画评价格；全局错误钩子已提示，订单本身照常可看
  } finally { request.finish() }
}

function onEvaluationSubmitted(evaluation: MyEvaluation) {
  evaluationsByLine.value = new Map([...(evaluationsByLine.value ?? []), [evaluation.orderLineId, evaluation]])
  evaluatingLine.value = null
}

async function loadAfterSales(id: string) {
  const request = afterSaleReads.begin(true)
  try {
    const result = await fetchOrderAfterSales(id, { apiBase, signal: request.signal })
    if (request.current()) afterSales.value = result
  } catch {
    // 取不到就不画售后区；全局错误钩子已提示，订单本身照常可看
  } finally { request.finish() }
}

const openAfterSale = computed(() => afterSales.value?.find(item => isAfterSaleOpen(item.status)) ?? null)
const shownAfterSale = computed(() => openAfterSale.value ?? afterSales.value?.[0] ?? null)
const requestableTypes = computed(() => (order.value ? afterSaleTypesFor(order.value) : []))
const remainingRequests = computed(() => MAX_AFTER_SALE_REQUESTS_PER_ORDER - (afterSales.value?.length ?? 0))
const afterSaleAllowedNow = computed(() =>
  afterSales.value !== null && requestableTypes.value.length > 0 && openAfterSale.value === null)
const canRequestAfterSale = computed(() => afterSaleAllowedNow.value && remainingRequests.value > 0)
const afterSaleLimitReached = computed(() => afterSaleAllowedNow.value && remainingRequests.value <= 0)

function onAfterSaleSubmitted(afterSale: AfterSale) {
  requestingAfterSale.value = false
  emit('updated')
  void navigateTo(`/account/after-sales/${afterSale.id}`)
}

function onAfterSaleStale() {
  requestingAfterSale.value = false
  emit('updated')
  void load()
}

function statusLabel(value: OrderStatus): string {
  return t(`pages.orders.status.${value.toLowerCase()}`)
}

const STATUS_ICONS: Record<OrderStatus, string> = {
  PENDING_PAYMENT: 'i-lucide-wallet',
  PAID: 'i-lucide-circle-check',
  SHIPPED: 'i-lucide-truck',
  FULFILLED: 'i-lucide-badge-check',
  CANCELLED: 'i-lucide-circle-x',
  REFUNDED: 'i-lucide-undo-2'
}

const statusIcon = computed(() => STATUS_ICONS[order.value?.status ?? 'PENDING_PAYMENT'])
const closedOrder = computed(() => order.value?.status === 'CANCELLED' || order.value?.status === 'REFUNDED')

type ProgressStep = 'placed' | 'paymentConfirmed' | 'shipped' | 'completed' | 'refundCompleted'
const PROGRESS_STEPS: readonly ProgressStep[] = ['placed', 'paymentConfirmed', 'shipped', 'completed']

const progressSteps = computed<readonly ProgressStep[]>(() => {
  const current = order.value
  if (current?.status !== 'REFUNDED') return PROGRESS_STEPS
  return current.shipment?.shippedAt
    ? ['placed', 'paymentConfirmed', 'shipped', 'refundCompleted']
    : ['placed', 'paymentConfirmed', 'refundCompleted']
})

const progress = computed(() => {
  const current = order.value
  if (!current) return 0
  if (current.status === 'FULFILLED' || current.status === 'REFUNDED') return progressSteps.value.length - 1
  if (current.status === 'SHIPPED') return 2
  return current.paidAt ? 1 : 0
})

const priceAlternatives = computed(() => order.value && isCashPayable(order.value) && isPointsPayable(order.value))
const hasChargeAdjustment = computed(() => (order.value ? hasOrderChargeAdjustment(order.value) : false))
const totalItemQuantity = computed(() => order.value?.lines.reduce((sum, line) => sum + line.quantity, 0) ?? 0)
const hasHeaderActions = computed(() => Boolean(order.value))

async function copyOrderNo() {
  if (!order.value) return
  const request = writes.begin()
  try {
    await copyText(order.value.orderNo, {
      successMessage: t('pages.orders.copied'),
      errorMessage: t('pages.orders.copyFailed'),
      isCurrent: () => request.current()
    })
  } finally { request.finish() }
}

function contactShop() {
  const current = order.value
  if (!current?.merchantId) return
  const query = new URLSearchParams({ shop: current.merchantId, order: current.id })
  emit('close')
  void navigateTo(`/messages?${query}`)
}

watch(identity, () => {
  order.value = null
  events.value = []
  evaluationsByLine.value = null
  evaluatingLine.value = null
  afterSales.value = null
  requestingAfterSale.value = false
  onlinePaymentOpen.value = false
  pending.value = busy.value = reordering.value = cancelling.value = syncing.value = loadFailed.value = false
}, { flush: 'sync' })

watch(normalizedId, (id) => {
  if (id) {
    void load()
    void revalidateProfile()
  }
})

watch(sessionKey, () => {
  if (isAuthenticated.value && normalizedId.value) void load()
})

onMounted(() => {
  if (normalizedId.value) {
    void load()
    void revalidateProfile()
  }
})
</script>

<template>
  <ModalDialog
    :open="Boolean(normalizedId)"
    :title="t('pages.orders.detailTitle')"
    max-width="38rem"
    :header="false"
    :footer="false"
    flush
    class="ef-order-detail-modal"
    @close="handleBackdropOrEscape"
  >
    <div
      data-testid="order-detail-page"
      class="flex max-h-[min(88dvh,46rem)] flex-col overflow-hidden bg-white text-[var(--md-sys-color-on-surface)] dark:bg-slate-900"
    >
      <header class="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 sm:px-5 dark:border-slate-800">
        <div class="flex min-w-0 items-center gap-1.5">
          <IconButton
            v-if="activeSubView !== null"
            data-testid="order-detail-subview-back"
            :label="t('pages.orders.detailTitle')"
            variant="standard"
            icon="i-lucide-arrow-left"
            @click="backToDetail"
          />
          <h2 class="truncate pl-1 text-base font-bold text-[var(--md-sys-color-on-surface)]">
            {{ headerTitle }}
          </h2>
        </div>
        <IconButton
          data-testid="order-detail-close"
          :label="t('common.close')"
          variant="standard"
          icon="i-lucide-x"
          @click="emit('close')"
        />
      </header>

      <div class="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
        <div v-if="loadFailed" class="p-6">
          <LoadErrorState
            data-testid="order-detail-error"
            :message="t('pages.orders.loadFailed')"
            :pending="pending || undefined"
            retry-test-id="order-detail-retry"
            @retry="load"
          />
        </div>

        <div v-else-if="!order" data-testid="order-detail-skeleton" class="space-y-4 p-5" aria-hidden="true">
          <div class="ef-shimmer h-24 w-full rounded-2xl" />
          <div class="ef-shimmer h-28 w-full rounded-2xl" />
          <div class="grid gap-4 sm:grid-cols-2">
            <div class="ef-shimmer h-28 rounded-2xl" />
            <div class="ef-shimmer h-28 rounded-2xl" />
          </div>
        </div>

        <template v-else>
          <!-- 同弹窗内平滑切换：申请售后子视图 -->
          <AfterSaleRequestDialog
            v-if="afterSaleMounted && requestableTypes.length"
            embedded
            :open="requestingAfterSale"
            :order="order"
            :types="requestableTypes"
            :remaining="remainingRequests"
            class="ef-modal-subview"
            @close="requestingAfterSale = false"
            @submitted="onAfterSaleSubmitted"
            @stale="onAfterSaleStale"
          />

          <!-- 同弹窗内平滑切换：评价商品子视图 -->
          <OrderLineEvaluationDialog
            v-if="evaluationMounted"
            embedded
            :order-id="order.id"
            :line="evaluatingLine"
            class="ef-modal-subview"
            @close="evaluatingLine = null"
            @submitted="onEvaluationSubmitted"
          />

          <!-- 订单详情主视图 -->
          <div v-show="activeSubView === null" class="ef-modal-mainview">
            <!-- 状态头部 + 连通式进度条 -->
            <section class="px-5 py-4">
              <div class="flex flex-wrap items-center justify-between gap-3.5 sm:flex-nowrap">
                <div class="flex min-w-0 flex-1 items-start gap-3.5">
                  <div
                    class="grid size-11 shrink-0 place-items-center rounded-2xl"
                    :class="closedOrder ? 'bg-[var(--ef-content-card-surface)] text-[var(--md-sys-color-on-surface-variant)]' : 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'"
                  >
                    <UIcon :name="statusIcon" class="size-5" />
                  </div>
                  <div class="min-w-0">
                    <h1 data-testid="order-detail-status" class="text-lg font-bold tracking-tight text-[var(--md-sys-color-on-surface)]">
                      {{ statusLabel(order.status) }}
                    </h1>
                    <p class="mt-0.5 text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)] sm:text-sm">
                      {{ t(`pages.orders.statusHint.${order.status.toLowerCase()}`) }}
                    </p>
                    <p v-if="order.cancelReason" class="mt-1 break-words text-xs text-[var(--md-sys-color-on-surface-variant)]">
                      {{ t('pages.orders.cancelReason', { reason: order.cancelReason }) }}
                    </p>
                  </div>
                </div>

                <div v-if="hasHeaderActions" class="flex shrink-0 flex-wrap items-center gap-2">
                  <md-outlined-button
                    v-if="order.merchantId"
                    data-testid="order-detail-contact-shop"
                    :disabled="busy || undefined"
                    @click="contactShop"
                  >
                    <UIcon slot="icon" name="i-lucide-headset" class="size-4" />
                    {{ t('shopContact.contactShop') }}
                  </md-outlined-button>

                  <md-outlined-button
                    data-testid="order-detail-buy-again"
                    :disabled="busy || reordering || undefined"
                    @click="reorderCurrentOrder"
                  >
                    {{ reordering ? t('pages.orders.buyingAgain') : t('pages.orders.buyAgain') }}
                  </md-outlined-button>

                  <md-filled-tonal-button
                    v-if="canConfirmReceipt(order)"
                    data-testid="order-detail-confirm-receipt"
                    :disabled="busy || undefined"
                    @click="confirmReceipt"
                  >
                    {{ t('pages.orders.confirmReceipt') }}
                  </md-filled-tonal-button>

                  <template v-if="canPay(order) || canCancel(order)">
                    <md-text-button
                      v-if="order.status === 'PENDING_PAYMENT'"
                      data-testid="order-detail-sync"
                      :disabled="syncing || busy || undefined"
                      @click="syncPaymentStatus"
                    >
                      {{ syncing ? t('pages.orders.syncing') : t('pages.orders.sync') }}
                    </md-text-button>
                    <md-text-button
                      v-if="canCancel(order)"
                      data-testid="order-detail-cancel"
                      :disabled="busy || undefined"
                      @click="cancelling = true"
                    >
                      {{ t('pages.orders.cancel') }}
                    </md-text-button>
                    <md-filled-tonal-button
                      v-if="canPay(order) && isPointsPayable(order)"
                      data-testid="order-detail-pay"
                      :disabled="busy || undefined"
                      @click="payWithPoints"
                    >
                      {{ t('pages.orders.payWithPoints') }}
                    </md-filled-tonal-button>
                    <template v-if="canPay(order) && isCashPayable(order)">
                      <md-filled-tonal-button
                        data-testid="order-detail-pay-balance"
                        :disabled="busy || !balanceSufficient() || undefined"
                        @click="payWithBalance"
                      >
                        {{ t('pages.orders.payWithBalance') }}
                      </md-filled-tonal-button>
                      <md-text-button
                        data-testid="order-detail-pay-cash"
                        :disabled="busy || undefined"
                        @click="onlinePaymentOpen = true"
                      >
                        {{ t('pages.orders.payWithCash') }}
                      </md-text-button>
                      <span
                        v-if="!balanceSufficient()"
                        data-testid="order-detail-balance-hint"
                        class="self-center text-xs text-[var(--md-sys-color-on-surface-variant)]"
                      >
                        {{ t('pages.orders.balanceInsufficient', { amount: balanceAmount ?? '-' }) }}
                      </span>
                    </template>
                    <span
                      v-else-if="canPay(order) && !isPointsPayable(order)"
                      data-testid="order-detail-mixed"
                      class="self-center text-xs text-[var(--md-sys-color-on-surface-variant)]"
                    >
                      {{ t('pages.orders.mixedPayment') }}
                    </span>
                  </template>

                  <div
                    v-if="!shownAfterSale && (canRequestAfterSale || afterSaleLimitReached)"
                    data-testid="order-detail-after-sale"
                    class="flex flex-wrap items-center gap-2"
                  >
                    <md-filled-tonal-button
                      v-if="canRequestAfterSale"
                      data-testid="order-detail-request-after-sale"
                      @click="requestingAfterSale = true"
                    >
                      {{ t('pages.orders.afterSale.apply') }}
                    </md-filled-tonal-button>
                    <p
                      v-if="afterSaleLimitReached"
                      data-testid="order-detail-after-sale-limit"
                      class="text-xs text-[var(--md-sys-color-on-surface-variant)]"
                    >
                      {{ t('pages.orders.afterSale.limitReached', { max: MAX_AFTER_SALE_REQUESTS_PER_ORDER }) }}
                    </p>
                  </div>
                </div>
              </div>

              <!-- 连通式水平进度条：节点之间以进度线串联，清晰表达当前所处阶段 -->
              <ol
                v-if="order.status !== 'CANCELLED'"
                data-testid="order-detail-progress"
                class="mt-4 flex items-center justify-between rounded-2xl bg-[var(--ef-content-card-surface)]/55 px-3.5 py-2.5"
                :aria-label="t('pages.orders.progress')"
              >
                <template v-for="(step, index) in progressSteps" :key="step">
                  <li
                    class="flex shrink-0 items-center gap-1.5 text-xs"
                    :class="index <= progress ? 'font-semibold text-[var(--md-sys-color-primary)]' : 'text-[var(--md-sys-color-on-surface-variant)]'"
                    :aria-current="index === progress ? 'step' : undefined"
                  >
                    <span
                      class="grid size-5 shrink-0 place-items-center rounded-full text-[11px]"
                      :class="index <= progress ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]' : 'bg-slate-200/80 text-[var(--md-sys-color-on-surface-variant)] dark:bg-slate-800'"
                    >
                      <UIcon v-if="index <= progress" name="i-lucide-check" class="size-3" /><span v-else>{{ index + 1 }}</span>
                    </span>
                    <span>{{ t(`pages.orders.${step}`) }}</span>
                  </li>
                  <div
                    v-if="index < progressSteps.length - 1"
                    class="mx-2 h-0.5 min-w-3 flex-1 rounded-full"
                    :class="index < progress ? 'bg-[var(--md-sys-color-primary)]/55' : 'bg-slate-200 dark:bg-slate-700/80'"
                    aria-hidden="true"
                  />
                </template>
              </ol>

              <div
                v-if="shownAfterSale"
                data-testid="order-detail-after-sale"
                class="mt-3 space-y-2"
              >
                <div class="flex flex-wrap items-center justify-between gap-2.5">
                  <NuxtLink
                    :to="`/account/after-sales/${shownAfterSale.id}`"
                    data-testid="order-detail-after-sale-card"
                    class="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-[var(--ef-content-card-surface)] px-3.5 py-2.5 text-xs no-underline transition hover:brightness-98 sm:text-sm dark:hover:brightness-110"
                  >
                    <span class="font-medium text-[var(--md-sys-color-on-surface)]">{{ t(`pages.afterSales.type.${shownAfterSale.type.toLowerCase()}`) }}</span>
                    <span
                      data-testid="order-detail-after-sale-status"
                      class="rounded-full px-2 py-0.5 text-xs font-semibold"
                      :class="afterSaleStatusTone(shownAfterSale.status)"
                    >
                      {{ afterSaleStatusLabel(shownAfterSale.status, 'buyer', t) }}
                    </span>
                    <span class="font-semibold tabular-nums text-[var(--md-sys-color-on-surface)]">{{ refundValueLabel(afterSaleRefundValue(shownAfterSale), t) }}</span>
                    <time class="text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]" :datetime="shownAfterSale.createdAt">{{ formatAfterSaleTime(shownAfterSale.createdAt, locale) }}</time>
                    <span class="ml-auto inline-flex items-center gap-0.5 text-xs font-semibold text-[var(--md-sys-color-primary)]">
                      {{ t('pages.orders.afterSale.view') }}<UIcon name="i-lucide-chevron-right" class="size-3.5" />
                    </span>
                  </NuxtLink>
                  <md-filled-tonal-button
                    v-if="canRequestAfterSale"
                    data-testid="order-detail-request-after-sale"
                    @click="requestingAfterSale = true"
                  >
                    {{ t('pages.orders.afterSale.apply') }}
                  </md-filled-tonal-button>
                </div>
                <p v-if="afterSaleLimitReached" data-testid="order-detail-after-sale-limit" class="px-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t('pages.orders.afterSale.limitReached', { max: MAX_AFTER_SALE_REQUESTS_PER_ORDER }) }}
                </p>
              </div>
            </section>

            <!-- 履约黄金位：最新订单/物流追踪快照 + 历史进度轴 + 收货地址 -->
            <OrderTimeline :order="order" :events="events" />

            <!-- 店铺与商品清单（包邮无满减时自带单行两端对齐实付栏） -->
            <div class="border-t border-slate-100 dark:border-slate-800">
              <OrderItems :order="order" embedded>
                <template v-if="order.status === 'FULFILLED' && evaluationsByLine" #line-actions="{ line }">
                  <OrderLineEvaluation
                    :line-id="line.id"
                    :evaluation="evaluationsByLine.get(line.id) ?? null"
                    :evaluable="line.productId !== null"
                    @evaluate="evaluatingLine = line"
                  />
                </template>
                <template v-if="!hasChargeAdjustment && priceAlternatives" #amount-note>
                  <p class="mt-1.5 text-right text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                    {{ t('pages.orders.priceOptionsHint') }}
                  </p>
                </template>
              </OrderItems>
            </div>

            <!-- 含运费或满减差额时：左栏「订单信息」+ 右栏「价格明细与实付款」等高双栏并排，彻底填平左侧留白 -->
            <div
              v-if="hasChargeAdjustment"
              class="grid border-t border-slate-100 bg-[var(--ef-content-card-surface)]/25 dark:border-slate-800 sm:grid-cols-2 sm:divide-x sm:divide-slate-100 dark:sm:divide-slate-800"
            >
              <section class="px-5 py-4" aria-labelledby="order-info-heading">
                <h2 id="order-info-heading" class="sr-only">
                  {{ t('pages.orders.orderInfo') }}
                </h2>
                <dl class="space-y-2 text-xs">
                  <div class="flex items-center justify-between gap-3">
                    <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">
                      {{ t('pages.orders.numberLabel') }}
                    </dt>
                    <dd class="flex min-w-0 items-center gap-1 text-[var(--md-sys-color-on-surface)]">
                      <span class="min-w-0 truncate font-mono">{{ order.orderNo }}</span>
                      <IconButton
                        size="compact"
                        variant="standard"
                        icon="i-lucide-copy"
                        :label="t('pages.orders.copyNumber')"
                        data-testid="order-detail-copy"
                        @click="copyOrderNo"
                      />
                    </dd>
                  </div>
                  <div class="flex items-center justify-between gap-3">
                    <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">
                      {{ t('pages.orders.createdAt') }}
                    </dt>
                    <dd class="tabular-nums text-[var(--md-sys-color-on-surface)]">
                      <time data-testid="order-detail-created-at" :datetime="order.createdAt">{{ formatOrderTime(order.createdAt, locale) }}</time>
                    </dd>
                  </div>
                  <div v-if="order.paidAt" class="flex items-center justify-between gap-3">
                    <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">
                      {{ t('pages.orders.paidAt') }}
                    </dt>
                    <dd class="tabular-nums text-[var(--md-sys-color-on-surface)]">
                      <time :datetime="order.paidAt">{{ formatOrderTime(order.paidAt, locale) }}</time>
                    </dd>
                  </div>
                  <div v-if="order.paymentMethod" class="flex items-center justify-between gap-3">
                    <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">
                      {{ t('pages.orders.paymentMethod') }}
                    </dt>
                    <dd data-testid="order-detail-payment-method" class="text-[var(--md-sys-color-on-surface)]">
                      {{ t(`pages.orders.paymentMethodValue.${order.paymentMethod.toLowerCase()}`) }}
                    </dd>
                  </div>
                  <div v-if="order.cancelledAt" class="flex items-center justify-between gap-3">
                    <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">
                      {{ t('pages.orders.cancelledAt') }}
                    </dt>
                    <dd class="tabular-nums text-[var(--md-sys-color-on-surface)]">
                      <time :datetime="order.cancelledAt">{{ formatOrderTime(order.cancelledAt, locale) }}</time>
                    </dd>
                  </div>
                </dl>
              </section>

              <section class="flex flex-col justify-between border-t border-slate-100 px-5 py-4 dark:border-slate-800 sm:border-t-0">
                <OrderAmountSummary :order="order" class="text-xs" />
                <div class="mt-3 flex flex-wrap items-baseline justify-between gap-2 border-t border-slate-200/60 pt-2.5 dark:border-slate-700/60">
                  <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                    {{ totalItemQuantity > 1 ? t('pages.orders.itemCount', { count: totalItemQuantity }) : '' }}
                  </span>
                  <div class="ml-auto flex items-baseline gap-1.5">
                    <span class="text-xs font-medium text-[var(--md-sys-color-on-surface)]">{{ t(orderAmountLabelKey(order)) }}</span>
                    <strong data-testid="order-detail-total" class="text-lg font-bold tabular-nums text-[var(--md-sys-color-primary)] sm:text-xl">
                      <OrderPrice v-bind="orderTotalPrice(order)" />
                    </strong>
                  </div>
                </div>
                <p v-if="priceAlternatives" class="mt-1.5 text-right text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t('pages.orders.priceOptionsHint') }}
                </p>
              </section>
            </div>

            <!-- 包邮无差额时：底部紧凑双列订单基础信息 -->
            <section
              v-else
              class="border-t border-slate-100 bg-[var(--ef-content-card-surface)]/25 px-5 py-3.5 dark:border-slate-800"
              aria-labelledby="order-info-heading"
            >
              <h2 id="order-info-heading" class="sr-only">
                {{ t('pages.orders.orderInfo') }}
              </h2>
              <dl class="grid gap-x-8 gap-y-2 text-xs sm:grid-cols-2">
                <div class="flex items-center justify-between gap-3">
                  <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">
                    {{ t('pages.orders.numberLabel') }}
                  </dt>
                  <dd class="flex min-w-0 items-center gap-1 text-[var(--md-sys-color-on-surface)]">
                    <span class="min-w-0 truncate font-mono">{{ order.orderNo }}</span>
                    <IconButton
                      size="compact"
                      variant="standard"
                      icon="i-lucide-copy"
                      :label="t('pages.orders.copyNumber')"
                      data-testid="order-detail-copy"
                      @click="copyOrderNo"
                    />
                  </dd>
                </div>
                <div v-if="order.paymentMethod" class="flex items-center justify-between gap-3">
                  <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">
                    {{ t('pages.orders.paymentMethod') }}
                  </dt>
                  <dd data-testid="order-detail-payment-method" class="text-[var(--md-sys-color-on-surface)]">
                    {{ t(`pages.orders.paymentMethodValue.${order.paymentMethod.toLowerCase()}`) }}
                  </dd>
                </div>
                <div class="flex items-center justify-between gap-3">
                  <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">
                    {{ t('pages.orders.createdAt') }}
                  </dt>
                  <dd class="tabular-nums text-[var(--md-sys-color-on-surface)]">
                    <time data-testid="order-detail-created-at" :datetime="order.createdAt">{{ formatOrderTime(order.createdAt, locale) }}</time>
                  </dd>
                </div>
                <div v-if="order.paidAt" class="flex items-center justify-between gap-3">
                  <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">
                    {{ t('pages.orders.paidAt') }}
                  </dt>
                  <dd class="tabular-nums text-[var(--md-sys-color-on-surface)]">
                    <time :datetime="order.paidAt">{{ formatOrderTime(order.paidAt, locale) }}</time>
                  </dd>
                </div>
                <div v-if="order.cancelledAt" class="flex items-center justify-between gap-3">
                  <dt class="shrink-0 text-[var(--md-sys-color-on-surface-variant)]">
                    {{ t('pages.orders.cancelledAt') }}
                  </dt>
                  <dd class="tabular-nums text-[var(--md-sys-color-on-surface)]">
                    <time :datetime="order.cancelledAt">{{ formatOrderTime(order.cancelledAt, locale) }}</time>
                  </dd>
                </div>
              </dl>
            </section>
          </div>
        </template>
      </div>
    </div>
  </ModalDialog>

  <ModalDialog
    :open="cancelling"
    icon="i-lucide-circle-alert"
    :title="t('pages.orders.cancelTitle')"
    max-width="24rem"
    data-testid="order-detail-cancel-dialog"
    @close="cancelling = false"
  >
    <p class="m-0 text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
      {{ t('pages.orders.cancelHint', { no: order?.orderNo ?? '' }) }}
    </p>
    <template #actions>
      <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="cancelling = false">
        {{ t('common.cancel') }}
      </button>
      <button
        type="button"
        data-testid="order-detail-cancel-confirm"
        :disabled="busy"
        class="ui-dialog-btn ui-dialog-btn--danger"
        @click="confirmCancel"
      >
        {{ t('pages.orders.cancel') }}
      </button>
    </template>
  </ModalDialog>

  <PaymentChannelDialog
    :open="onlinePaymentOpen"
    :busy="busy"
    @close="onlinePaymentOpen = false"
    @confirm="payWithCash"
  />
</template>

<style scoped>
.ef-modal-subview,
.ef-modal-mainview {
  animation: ef-pane-fade 160ms cubic-bezier(0.2, 0, 0, 1);
}

@keyframes ef-pane-fade {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .ef-modal-subview,
  .ef-modal-mainview {
    animation: none;
  }
}
</style>
