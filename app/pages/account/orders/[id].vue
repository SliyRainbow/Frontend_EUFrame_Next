<script setup lang="ts">
import { submitPaymentForm } from '../../../features/commerce/api/payment-submit'
import PaymentChannelDialog from '../../../components/commerce/PaymentChannelDialog.vue'
import type { OnlinePaymentChannel } from '../../../features/commerce/api/payment-channels'
import LoadErrorState from '../../../components/ui/LoadErrorState.vue'
/**
 * 订单详情：行快照 + 状态迁移时间线 + 待支付时的支付/取消操作 + 完成后逐行评价 + 售后入口与进度。
 *
 * 行是成交快照——商品事后改价、改名、删除都不影响这里，
 * 所以页面只展示快照，不给商品链接（商品可能已不存在）。
 *
 * 售后：付过款的单才去取这张单的售后。有进行中的（或最近一次的）就摆一张售后卡片；能不能申请看
 * model 的 afterSaleTypesFor，再加上「没有进行中的、次数没用完」——这两条要看售后列表，取到之前不给按钮。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, navigateTo, useI18n, useRoute, useRuntimeConfig } from '#imports'
import AfterSaleRequestDialog from '../../../components/commerce/AfterSaleRequestDialog.vue'
import OrderItems from '../../../components/commerce/OrderItems.vue'
import OrderLineEvaluation from '../../../components/commerce/OrderLineEvaluation.vue'
import TrackingLink from '../../../components/commerce/TrackingLink.vue'
import OrderLineEvaluationDialog from '../../../components/commerce/OrderLineEvaluationDialog.vue'
import OrderTimeline from '../../../components/commerce/OrderTimeline.vue'
import ModalDialog from '../../../components/ui/ModalDialog.vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { useSeo } from '../../../composables/ui/useSeo'
import { useCurrentUserProfile } from '../../../composables/user/useCurrentUserProfile'
import { ApiError } from '../../../services/http'
import {
  cancelOrder,
  confirmOrderReceipt,
  fetchOrderDetail,
  isOrderAlreadyPaidError,
  payOrder,
  syncPayment
} from '../../../features/commerce/api/order'
import { fetchMyOrderEvaluations } from '../../../features/commerce/api/product-evaluation'
import { fetchOrderAfterSales } from '../../../features/commerce/api/after-sale'
import {
  afterSaleTypesFor,
  isAfterSaleOpen,
  MAX_AFTER_SALE_REQUESTS_PER_ORDER,
  type AfterSale
} from '../../../features/commerce/model/after-sale'
import {
  afterSaleRefundValue,
  afterSaleStatusLabel,
  afterSaleStatusTone,
  formatAfterSaleTime,
  refundValueLabel
} from '../../../features/commerce/presentation/after-sale'
import type { MyEvaluation } from '../../../features/commerce/model/evaluation'
import { compareAmounts, normalizeAmount } from '../../../utils/amount'
import { formatOrderTime } from '../../../features/commerce/presentation/order'
import {
  canCancel,
  canConfirmReceipt,
  canPay,
  formatShippingAddress,
  isCashPayable,
  isPointsPayable,
  type Order,
  type OrderEvent,
  type OrderLine,
  type OrderStatus
} from '../../../features/commerce/model/order'
import { routeParamId } from '../../../utils/id'

definePageMeta({ middleware: 'auth' })

const { t, locale } = useI18n()
const route = useRoute()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
useSeo({ title: () => t('pages.orders.detailTitle'), robots: 'noindex,nofollow' })

const orderId = computed(() => routeParamId(route.params.id))
const { sessionKey, isAuthenticated } = useAuthSession()
const identity = computed(() => JSON.stringify([sessionKey.value, orderId.value]))
const reads = useRequestScope(identity)
const writes = useRequestScope(identity)
const evaluationReads = useRequestScope(identity)
const afterSaleReads = useRequestScope(identity)
const order = ref<Order | null>(null)
const events = ref<OrderEvent[]>([])
const pending = ref(false)
const busy = ref(false)
const cancelling = ref(false)
const loadFailed = ref(false)

async function load() {
  const request = reads.begin(true)
  evaluationReads.invalidate()
  afterSaleReads.invalidate()
  evaluationsByLine.value = null
  afterSales.value = null
  pending.value = true
  loadFailed.value = false
  try {
    const detail = await fetchOrderDetail(orderId.value, { apiBase, signal: request.signal })
    if (!request.current()) return
    order.value = detail.order
    events.value = detail.events
    if (detail.order.status === 'FULFILLED') void loadEvaluations(detail.order.id)
    // 没付过款的单不会有售后，省一次请求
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
  // 页面已 toast 展示，置 silent 阻止全局 http-errors 插件再弹一次
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('pages.orders.operationFailed'))
  // 后端刚核实到买家在早先打开的支付页付过款、已把单结清：重拉，别停在过时的「待支付」上
  if (isOrderAlreadyPaidError(error)) void load()
}

/** 处置后重拉：状态、时间线与总额都以服务端为准。 */
async function dispatch(action: (signal: AbortSignal) => Promise<unknown>, successKey: string) {
  if (busy.value || !order.value) return
  const request = writes.begin()
  const orderNo = order.value.orderNo
  busy.value = true
  try {
    await action(request.signal)
    if (!request.current()) return
    feedback.success(t(successKey, { no: orderNo }))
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

/** 确认收货：订单的终点。超过确认期限时后端的定时任务会代为确认。 */
function confirmReceipt() {
  const current = order.value
  if (!current) return
  void dispatch(signal => confirmOrderReceipt(current.id, { apiBase, signal }), 'pages.orders.receiptConfirmed')
}

/** Submits the signed provider form after the buyer selects an online channel. */
const onlinePaymentOpen = ref(false)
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
    // 现金支付应当返回签名表单（已付清的单走 409，见 handleError）；万一没有，重拉对齐而不是让按钮没了下文
    await load()
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) busy.value = false
    request.finish()
  }
}

/** 余额只做客户端提示（按钮亮不亮）；扣款判定在后端。 */
const { profile, revalidate: revalidateProfile } = useCurrentUserProfile()
const balanceAmount = computed(() => normalizeAmount(profile.value?.balance ?? null))

function balanceSufficient(): boolean {
  const current = order.value
  const balance = balanceAmount.value
  if (!current || balance === null) return false
  return (compareAmounts(balance, current.totalAmount) ?? -1) >= 0
}

/** 余额支付：即时扣钱包余额并结算，不跳转。 */
function payWithBalance() {
  const current = order.value
  if (!current) return
  void dispatch(signal => payOrder(current.id, 'BALANCE', { apiBase, signal }), 'pages.orders.paid')
}

/**
 * 主动刷新支付状态。现金单支付回来状态可能滞后（异步通知没到或比回跳慢），
 * 给用户一个主动确认入口，而不是只能干等或反复刷新整页。
 */
const syncing = ref(false)
async function syncPaymentStatus() {
  if (syncing.value || !order.value) return
  const request = writes.begin()
  syncing.value = true
  try {
    await syncPayment(order.value.id, { apiBase, signal: request.signal })
    if (!request.current()) return
    // 状态变了会有新的事件留痕，整单重拉而不是只换 order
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

// ---------------------------------------------------------------------------
// 评价：订单完成后逐行评，一行一次
// ---------------------------------------------------------------------------

/** 按订单行 id 索引的我的评价；取到之前不画评价格，免得「评价」按钮先闪一下再变「已评价」。 */
const evaluationsByLine = ref<ReadonlyMap<string, MyEvaluation> | null>(null)
const evaluatingLine = ref<OrderLine | null>(null)

async function loadEvaluations(id: string) {
  const request = evaluationReads.begin(true)
  try {
    const list = await fetchMyOrderEvaluations(id, { apiBase, signal: request.signal })
    if (!request.current()) return
    evaluationsByLine.value = new Map(list.map((evaluation) => [evaluation.orderLineId, evaluation]))
  } catch {
    // 取不到就不画评价格；全局错误钩子已提示，订单本身照常可看
  } finally { request.finish() }
}

function onEvaluationSubmitted(evaluation: MyEvaluation) {
  evaluationsByLine.value = new Map([...(evaluationsByLine.value ?? []), [evaluation.orderLineId, evaluation]])
  evaluatingLine.value = null
}

// ---------------------------------------------------------------------------
// 售后：这张单的售后进度，以及能不能再申请
// ---------------------------------------------------------------------------

/** 这张单的全部售后（新的在前）；取到之前是 null，不画申请按钮，免得「申请售后」先闪一下再消失。 */
const afterSales = ref<AfterSale[] | null>(null)
const requestingAfterSale = ref(false)

async function loadAfterSales(id: string) {
  const request = afterSaleReads.begin(true)
  try {
    const result = await fetchOrderAfterSales(id, { apiBase, signal: request.signal })
    if (request.current()) afterSales.value = result
  } catch {
    // 取不到就不画售后区；全局错误钩子已提示，订单本身照常可看
  } finally { request.finish() }
}

const openAfterSale = computed(() => afterSales.value?.find((item) => isAfterSaleOpen(item.status)) ?? null)
/** 卡片上摆哪一张：进行中的优先，否则最近一次。 */
const shownAfterSale = computed(() => openAfterSale.value ?? afterSales.value?.[0] ?? null)
/** 订单状态允许的类型（规则在 model）；是否已有进行中的、次数是否用完另看售后列表。 */
const requestableTypes = computed(() => (order.value ? afterSaleTypesFor(order.value) : []))
const remainingRequests = computed(() => MAX_AFTER_SALE_REQUESTS_PER_ORDER - (afterSales.value?.length ?? 0))
const afterSaleAllowedNow = computed(() =>
  afterSales.value !== null && requestableTypes.value.length > 0 && openAfterSale.value === null)
const canRequestAfterSale = computed(() => afterSaleAllowedNow.value && remainingRequests.value > 0)
const afterSaleLimitReached = computed(() => afterSaleAllowedNow.value && remainingRequests.value <= 0)

function onAfterSaleSubmitted(afterSale: AfterSale) {
  requestingAfterSale.value = false
  void navigateTo(`/account/after-sales/${afterSale.id}`)
}

/** 后端说页面过时了（已有进行中的、次数用完、过了期限）：关掉对话框，订单与售后都重拉。 */
function onAfterSaleStale() {
  requestingAfterSale.value = false
  void load()
}

function statusLabel(value: OrderStatus): string {
  return t(`pages.orders.status.${value.toLowerCase()}`)
}

/** 每个状态一个图标。写成 Record<OrderStatus, …> 后，将来加状态漏了这里编译就会红。 */
const STATUS_ICONS: Record<OrderStatus, string> = {
  PENDING_PAYMENT: 'i-lucide-wallet',
  PAID: 'i-lucide-circle-check',
  SHIPPED: 'i-lucide-truck',
  FULFILLED: 'i-lucide-badge-check',
  CANCELLED: 'i-lucide-circle-x',
  REFUNDED: 'i-lucide-undo-2'
}

const statusIcon = computed(() => STATUS_ICONS[order.value?.status ?? 'PENDING_PAYMENT'])
/** 已经结束、不会再往下走的单（取消了、退款了）：图标换成中性色。 */
const closedOrder = computed(() => order.value?.status === 'CANCELLED' || order.value?.status === 'REFUNDED')

type ProgressStep = 'placed' | 'paymentConfirmed' | 'shipped' | 'completed' | 'refundCompleted'
/** 进度条的步骤。商户只卖实物，每张订单都要走「已发货」这一段。 */
const PROGRESS_STEPS: readonly ProgressStep[] = ['placed', 'paymentConfirmed', 'shipped', 'completed']

/**
 * 退款了的单：终点换成「退款完成」，走过的几步照实画——发过货才有「已发货」，
 * 没发货就退了款的单不画一个没走过的「已发货」夹在两个勾中间。
 */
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
const quantity = computed(() => order.value?.lines.reduce((total, line) => total + line.quantity, 0) ?? 0)
const priceAlternatives = computed(() => order.value && isCashPayable(order.value) && isPointsPayable(order.value))

async function copyOrderNo() {
  if (!order.value) return
  const request = writes.begin()
  try {
    await navigator.clipboard.writeText(order.value.orderNo)
    if (!request.current()) return
    feedback.success(t('pages.orders.copied'))
  } catch {
    if (request.current()) feedback.error(t('pages.orders.copyFailed'))
  } finally { request.finish() }
}

watch(identity, () => {
  order.value = null
  events.value = []
  evaluationsByLine.value = null
  evaluatingLine.value = null
  afterSales.value = null
  requestingAfterSale.value = false
  pending.value = busy.value = cancelling.value = syncing.value = loadFailed.value = false
}, { flush: 'sync' })
watch(identity, () => { if (isAuthenticated.value) void load() })

onMounted(() => {
  void load()
  // 余额提示用最新值：进页时后台 revalidate 一次（缓存先渲染，不阻塞）
  void revalidateProfile()
})
</script>

<template>
  <div data-testid="order-detail-page" class="space-y-4 pb-4">
    <nav class="flex items-center justify-between gap-3">
      <md-text-button data-testid="order-detail-back" @click="navigateTo('/account/orders')">
        <span class="inline-flex items-center gap-1.5"><UIcon name="i-lucide-arrow-left" class="size-4" />{{ t('pages.orders.back') }}</span>
      </md-text-button>
      <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.orders.detailTitle') }}</span>
    </nav>

    <LoadErrorState v-if="loadFailed" data-testid="order-detail-error" :message="t('pages.orders.loadFailed')" :pending="pending || undefined" retry-test-id="order-detail-retry" @retry="load" />

    <div v-if="!order && !loadFailed" data-testid="order-detail-skeleton" class="space-y-4" aria-hidden="true">
      <div class="ef-shimmer h-44 w-full rounded-2xl" />
      <div class="ef-shimmer h-48 w-full rounded-2xl" />
      <div class="grid gap-4 sm:grid-cols-2"><div class="ef-shimmer h-44 rounded-2xl" /><div class="ef-shimmer h-44 rounded-2xl" /></div>
    </div>

    <template v-if="order">
      <header class="rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] p-5 sm:p-6">
        <div class="flex items-start gap-4">
          <div class="grid size-12 shrink-0 place-items-center rounded-2xl" :class="closedOrder ? 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)]' : 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'">
            <UIcon :name="statusIcon" class="size-6" />
          </div>
          <div class="min-w-0">
            <h1 data-testid="order-detail-status" class="text-xl font-bold tracking-tight text-[var(--md-sys-color-on-surface)]">{{ statusLabel(order.status) }}</h1>
            <p class="mt-1.5 text-sm leading-6 text-[var(--md-sys-color-on-surface-variant)]">{{ t(`pages.orders.statusHint.${order.status.toLowerCase()}`) }}</p>
            <p v-if="order.cancelReason" class="mt-2 break-words text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.orders.cancelReason', { reason: order.cancelReason }) }}</p>
          </div>
        </div>
        <ol v-if="order.status !== 'CANCELLED'" data-testid="order-detail-progress" class="mt-6 grid gap-2 border-t border-[var(--md-sys-color-outline-variant)] pt-4" :class="progressSteps.length === 3 ? 'grid-cols-3' : 'grid-cols-4'" :aria-label="t('pages.orders.progress')">
          <li v-for="(step, index) in progressSteps" :key="step" class="flex items-center gap-2 text-xs" :class="index <= progress ? 'text-[var(--md-sys-color-primary)]' : 'text-[var(--md-sys-color-on-surface-variant)]'" :aria-current="index === progress ? 'step' : undefined">
            <span class="grid size-5 shrink-0 place-items-center rounded-full" :class="index <= progress ? 'bg-[var(--md-sys-color-primary-container)]' : 'bg-[var(--md-sys-color-surface-container-high)]'">
              <UIcon v-if="index <= progress" name="i-lucide-check" class="size-3" /><span v-else>{{ index + 1 }}</span>
            </span>
            {{ t(`pages.orders.${step}`) }}
          </li>
        </ol>
        <!-- 确认收货单独成组：它与支付/取消不会同时出现（状态互斥），
             挤进同一个条件只会让那一行的 v-if 越写越长 -->
        <div v-if="canConfirmReceipt(order)" class="mt-5">
          <md-filled-tonal-button
            data-testid="order-detail-confirm-receipt"
            :disabled="busy || undefined"
            @click="confirmReceipt"
          >
            {{ t('pages.orders.confirmReceipt') }}
          </md-filled-tonal-button>
        </div>
        <div v-if="canPay(order) || canCancel(order)" class="mt-5 flex flex-wrap items-center gap-2">
          <!-- 现金单支付回来状态可能滞后：给用户一个主动确认入口 -->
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
            <!-- 余额优先（主按钮），现金跳易支付为次按钮 -->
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
        </div>
      </header>

      <!-- 售后：进行中的（或最近一次的）一张卡片 + 申请入口。取到这张单的售后之前什么都不画 -->
      <section
        v-if="shownAfterSale || canRequestAfterSale || afterSaleLimitReached"
        data-testid="order-detail-after-sale"
        class="rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface)] p-5"
        aria-labelledby="order-after-sale-heading"
      >
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 id="order-after-sale-heading" class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">{{ t('pages.orders.afterSale.title') }}</h2>
          <md-filled-tonal-button
            v-if="canRequestAfterSale"
            data-testid="order-detail-request-after-sale"
            @click="requestingAfterSale = true"
          >
            {{ t('pages.orders.afterSale.apply') }}
          </md-filled-tonal-button>
        </div>
        <NuxtLink
          v-if="shownAfterSale"
          :to="`/account/after-sales/${shownAfterSale.id}`"
          data-testid="order-detail-after-sale-card"
          class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-[var(--md-sys-color-surface-container-low)] px-4 py-3 text-sm transition hover:bg-[var(--md-sys-color-surface-container)]"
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
          <time class="text-xs text-[var(--md-sys-color-on-surface-variant)]" :datetime="shownAfterSale.createdAt">{{ formatAfterSaleTime(shownAfterSale.createdAt, locale) }}</time>
          <span class="ml-auto inline-flex items-center gap-1 text-xs font-medium text-[var(--md-sys-color-primary)]">
            {{ t('pages.orders.afterSale.view') }}<UIcon name="i-lucide-chevron-right" class="size-3.5" />
          </span>
        </NuxtLink>
        <p v-else-if="canRequestAfterSale" class="mt-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.orders.afterSale.applyHint') }}</p>
        <p v-if="afterSaleLimitReached" data-testid="order-detail-after-sale-limit" class="mt-3 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('pages.orders.afterSale.limitReached', { max: MAX_AFTER_SALE_REQUESTS_PER_ORDER }) }}
        </p>
      </section>

      <OrderItems :order="order">
        <template v-if="order.status === 'FULFILLED' && evaluationsByLine" #line-actions="{ line }">
          <OrderLineEvaluation
            :line-id="line.id"
            :evaluation="evaluationsByLine.get(line.id) ?? null"
            :evaluable="line.productId !== null"
            @evaluate="evaluatingLine = line"
          />
        </template>
      </OrderItems>
      <p v-if="priceAlternatives" class="px-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.orders.priceOptionsHint') }}</p>

      <!-- 收货与物流：每张订单都有，只有收货功能上线（V57）之前的老单缺这份快照 -->
      <section
        v-if="order.shipment"
        data-testid="order-detail-shipment"
        class="rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface)] p-5"
      >
        <h2 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">{{ t('pages.orders.shipment.title') }}</h2>
        <dl class="mt-3 space-y-2 text-sm">
          <div class="flex flex-wrap gap-2">
            <dt class="text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.orders.shipment.receiver') }}</dt>
            <dd class="text-[var(--md-sys-color-on-surface)]">
              {{ order.shipment.receiverName }} {{ order.shipment.receiverPhone }}
            </dd>
          </div>
          <div class="flex flex-wrap gap-2">
            <dt class="text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.orders.shipment.address') }}</dt>
            <dd class="min-w-0 break-words text-[var(--md-sys-color-on-surface)]">{{ formatShippingAddress(order.shipment) }}</dd>
          </div>
          <div v-if="order.shipment.trackingNo" class="flex flex-wrap gap-2">
            <dt class="text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.orders.shipment.tracking') }}</dt>
            <dd data-testid="order-detail-tracking" class="text-[var(--md-sys-color-on-surface)]">
              <TrackingLink :carrier="order.shipment.carrier" :tracking-no="order.shipment.trackingNo" />
            </dd>
          </div>
          <div v-if="order.shipment.merchantNote" class="flex flex-wrap gap-2">
            <dt class="text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.orders.shipment.note') }}</dt>
            <dd class="min-w-0 break-words text-[var(--md-sys-color-on-surface)]">{{ order.shipment.merchantNote }}</dd>
          </div>
          <p v-if="!order.shipment.shippedAt" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('pages.orders.shipment.notShipped') }}
          </p>
        </dl>
      </section>

      <div class="grid items-start gap-4 sm:grid-cols-2">
        <section class="rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface)] p-5" aria-labelledby="order-info-heading">
          <h2 id="order-info-heading" class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">{{ t('pages.orders.orderInfo') }}</h2>
          <dl class="mt-5 space-y-4 text-sm">
            <div>
              <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.orders.numberLabel') }}</dt>
              <dd class="mt-1 flex items-center gap-1 text-[var(--md-sys-color-on-surface)]">
                <span class="min-w-0 break-all font-mono text-xs">{{ order.orderNo }}</span>
                <md-icon-button class="shrink-0" :aria-label="t('pages.orders.copyNumber')" data-testid="order-detail-copy" @click="copyOrderNo"><UIcon name="i-lucide-copy" class="size-4" /></md-icon-button>
              </dd>
            </div>
            <div>
              <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.orders.createdAt') }}</dt>
              <dd class="mt-1 text-[var(--md-sys-color-on-surface)]"><time data-testid="order-detail-created-at" :datetime="order.createdAt">{{ formatOrderTime(order.createdAt, locale) }}</time></dd>
            </div>
            <div v-if="order.paidAt">
              <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.orders.paidAt') }}</dt>
              <dd class="mt-1 text-[var(--md-sys-color-on-surface)]"><time :datetime="order.paidAt">{{ formatOrderTime(order.paidAt, locale) }}</time></dd>
            </div>
            <div v-if="order.paymentMethod">
              <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.orders.paymentMethod') }}</dt>
              <dd data-testid="order-detail-payment-method" class="mt-1 text-[var(--md-sys-color-on-surface)]">{{ t(`pages.orders.paymentMethodValue.${order.paymentMethod.toLowerCase()}`) }}</dd>
            </div>
            <div v-if="order.cancelledAt">
              <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.orders.cancelledAt') }}</dt>
              <dd class="mt-1 text-[var(--md-sys-color-on-surface)]"><time :datetime="order.cancelledAt">{{ formatOrderTime(order.cancelledAt, locale) }}</time></dd>
            </div>
            <div class="flex items-center justify-between gap-3 border-t border-[var(--md-sys-color-outline-variant)] pt-3">
              <dt class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.orders.lineQuantity') }}</dt>
              <dd class="text-[var(--md-sys-color-on-surface)]">{{ t('pages.orders.itemCount', { count: quantity }) }}</dd>
            </div>
          </dl>
        </section>
        <OrderTimeline :events="events" />
      </div>
    </template>

    <OrderLineEvaluationDialog
      v-if="order"
      :order-id="order.id"
      :line="evaluatingLine"
      @close="evaluatingLine = null"
      @submitted="onEvaluationSubmitted"
    />

    <AfterSaleRequestDialog
      v-if="order && requestableTypes.length"
      :open="requestingAfterSale"
      :order="order"
      :types="requestableTypes"
      :remaining="remainingRequests"
      @close="requestingAfterSale = false"
      @submitted="onAfterSaleSubmitted"
      @stale="onAfterSaleStale"
    />

    <ModalDialog
      :open="cancelling"
      :title="t('pages.orders.cancelTitle')"
      data-testid="order-detail-cancel-dialog"
      @close="cancelling = false"
    >
      <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('pages.orders.cancelHint', { no: order?.orderNo ?? '' }) }}
      </p>
      <template #actions>
        <md-text-button @click="cancelling = false">{{ t('common.cancel') }}</md-text-button>
        <md-filled-button
          data-testid="order-detail-cancel-confirm"
          :disabled="busy || undefined"
          @click="confirmCancel"
        >
          {{ t('pages.orders.cancel') }}
        </md-filled-button>
      </template>
    </ModalDialog>
    <PaymentChannelDialog
      :open="onlinePaymentOpen" :busy="busy"
      @close="onlinePaymentOpen = false" @confirm="payWithCash" />
  </div>
</template>
