<script setup lang="ts">
import { submitPaymentForm } from '../../../features/commerce/api/paymentSubmit'
import PaymentChannelDialog from '../../../components/commerce/PaymentChannelDialog.vue'
import type { OnlinePaymentChannel } from '../../../features/commerce/api/paymentChannels'
import LoadErrorState from '../../../components/ui/LoadErrorState.vue'
/**
 * 我的订单：买家的订单列表。
 *
 * AccountShell 由父路由 /account 提供，本页只渲染右侧主区。
 *
 * 状态筛选与分页在服务端完成，计数与列表使用相同的买家、状态条件。
 *
 * 支付/取消的可用性判定只在 model/order.ts 的 canPay/canCancel/isPointsPayable 一处。
 */
import { computed, defineAsyncComponent, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRoute, useRouter, useRuntimeConfig } from '#imports'
import MerchantAvatar from '../../../components/commerce/MerchantAvatar.vue'
import ContentPassOrderCard from '../../../components/commerce/ContentPassOrderCard.vue'
import OrderLineThumbnail from '../../../components/commerce/OrderLineThumbnail.vue'
import OrderPrice from '../../../components/commerce/OrderPrice.vue'
import { fetchAccountOrders, type AccountOrder } from '../../../features/commerce/api/accountOrders'
import EmptyState from '../../../components/ui/EmptyState.vue'
import SearchField from '../../../components/ui/SearchField.vue'
import PaginationBar from '../../../components/shared/PaginationBar.vue'
import ModalDialog from '../../../components/ui/ModalDialog.vue'
import { useOrderBuyAgain } from '../../../composables/commerce/useOrderBuyAgain'
import { useDebouncedTimer } from '../../../composables/ui/useDebouncedTimer'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { useSeo } from '../../../composables/ui/useSeo'
import { useCurrentUserProfile } from '../../../composables/user/useCurrentUserProfile'
import { ApiError } from '../../../services/http'
import { cancelOrder, isOrderAlreadyPaidError, payOrder, syncPaymentGroup } from '../../../features/commerce/api/order'
import { compareAmounts, normalizeAmount } from '../../../utils/amount'
import { formatBusinessTimestamp } from '../../../utils/dateTime'
import {
  canCancel,
  canPay,
  isCashPayable,
  isPointsPayable,
  normalizeOrderSearchKeyword,
  ORDER_SEARCH_MAX_KEYWORD_LENGTH,
  type Order,
  type OrderStatus
} from '../../../features/commerce/model/order'
import { orderAmountLabelKey, orderTotalPrice } from '../../../features/commerce/presentation/order'

const OrderDetailDialog = defineAsyncComponent(() => import('../../../components/commerce/OrderDetailDialog.vue'))

definePageMeta({ middleware: 'auth' })

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const feedback = useFeedback()
const buyAgain = useOrderBuyAgain()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
useSeo({ title: () => t('pages.orders.title'), robots: 'noindex,nofollow' })

const STATUS_FILTERS: OrderStatus[] = ['PENDING_PAYMENT', 'PAID', 'SHIPPED', 'FULFILLED', 'CANCELLED', 'REFUNDED']
/** 已经结束、不会再往下走的单（取消了、退款了）：徽标用中性色。 */
const CLOSED_STATUSES: ReadonlySet<OrderStatus> = new Set(['CANCELLED', 'REFUNDED'])
const PAGE_SIZE = 20
const SEARCH_DEBOUNCE_MS = 300

const status = ref<OrderStatus | null>(null)
const keywordInput = ref('')
const keyword = ref('')
const { schedule: scheduleSearch, cancel: cancelScheduledSearch } = useDebouncedTimer(SEARCH_DEBOUNCE_MS)
const orders = ref<AccountOrder[]>([])
const page = ref(1)
const totalPages = ref(0)
const totalElements = ref(0)
const pending = ref(false)
const loaded = ref(false)
const loadFailed = ref(false)
/** 正在处置的订单 id：只禁用那一张卡片的按钮。 */
const busyId = ref<string | null>(null)
const reorderingId = ref<string | null>(null)
const cancelling = ref<Order | null>(null)
const activeOrderId = ref<string | null>(null)
const orderDetailMounted = ref(false)

const hasActiveFilters = computed(() => status.value !== null || keyword.value.length > 0)

function readQueryOrderId(): string | null {
  const raw = Array.isArray(route.query?.orderId) ? route.query.orderId[0] : route.query?.orderId
  const trimmed = typeof raw === 'string' ? raw.trim() : ''
  return trimmed || null
}

function readQueryPaymentGroupId(): string | null {
  const rawValue = route.query?.paymentGroupId ?? route.query?.groupId
  const raw = Array.isArray(rawValue) ? rawValue[0] : rawValue
  const trimmed = typeof raw === 'string' ? raw.trim() : ''
  return trimmed || null
}

function clearPaymentGroupQuery() {
  if (route.query?.paymentGroupId === undefined && route.query?.groupId === undefined) return
  const nextQuery = { ...route.query }
  delete nextQuery.paymentGroupId
  delete nextQuery.groupId
  void router?.replace({ query: nextQuery })
}

function openOrderDetail(orderId: string | number) {
  const id = String(orderId)
  activeOrderId.value = id
  if (readQueryOrderId() !== id) {
    void router?.replace({ query: { ...route.query, orderId: id } })
  }
}

function closeOrderDetail() {
  activeOrderId.value = null
  if (route.query?.orderId !== undefined) {
    const nextQuery = { ...route.query }
    delete nextQuery.orderId
    void router?.replace({ query: nextQuery })
  }
}

watch(() => route.query?.orderId, () => {
  activeOrderId.value = readQueryOrderId()
}, { immediate: true })

watch(activeOrderId, (orderId) => {
  if (orderId !== null) orderDetailMounted.value = true
}, { immediate: true, flush: 'sync' })

const { sessionKey, isAuthenticated } = useAuthSession()
const identity = computed(() => JSON.stringify([sessionKey.value, status.value, keyword.value, page.value]))
const reads = useRequestScope(identity)
const writes = useRequestScope(sessionKey)
watch(identity, () => {
  orders.value = []
  totalPages.value = totalElements.value = 0
  pending.value = loaded.value = loadFailed.value = false
}, { flush: 'sync' })
watch(sessionKey, () => {
  cancelScheduledSearch()
  keywordInput.value = ''
  keyword.value = ''
  page.value = 1
  busyId.value = null
  reorderingId.value = null
  cancelling.value = null
  activeOrderId.value = null
}, { flush: 'sync' })
watch(sessionKey, () => { if (isAuthenticated.value) void load() })

async function load() {
  const request = reads.begin(true)
  pending.value = true
  loadFailed.value = false
  try {
    const result = await fetchAccountOrders(
      { page: page.value, size: PAGE_SIZE, status: status.value, ...(keyword.value ? { keyword: keyword.value } : {}) },
      { apiBase, signal: request.signal }
    )
    if (!request.current()) return
    orders.value = result.content
    totalPages.value = result.totalPages
    totalElements.value = result.totalElements
    loaded.value = true
  } catch (error) {
    if (error instanceof ApiError) error.silent = true
    if (request.current()) loadFailed.value = true
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

function applyKeyword(raw: string) {
  const next = normalizeOrderSearchKeyword(raw) ?? ''
  if (keyword.value === next) return
  keyword.value = next
  page.value = 1
  void load()
}

function onKeywordInput(value: string) {
  const clamped = value.slice(0, ORDER_SEARCH_MAX_KEYWORD_LENGTH)
  keywordInput.value = clamped
  scheduleSearch(() => {
    applyKeyword(clamped)
  })
}

function onKeywordSubmit(value: string) {
  cancelScheduledSearch()
  const clamped = value.slice(0, ORDER_SEARCH_MAX_KEYWORD_LENGTH)
  keywordInput.value = clamped
  applyKeyword(clamped)
}

function resetFilters() {
  cancelScheduledSearch()
  keywordInput.value = ''
  const changed = status.value !== null || keyword.value.length > 0 || page.value !== 1
  status.value = null
  keyword.value = ''
  page.value = 1
  if (changed) void load()
}

function switchStatus(next: OrderStatus | null) {
  if (status.value === next) return
  status.value = next
  page.value = 1
  void load()
}

function changePage(next: number) {
  page.value = next
  void load()
}

function handleError(error: unknown) {
  // 页面已 toast 展示，置 silent 阻止全局 http-errors 插件再弹一次
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('pages.orders.operationFailed'))
  // 后端刚核实到买家在早先打开的支付页付过款、已把单结清：重拉，别让它停在过时的「待支付」上
  if (isOrderAlreadyPaidError(error)) void load()
}

/** 处置后订单状态已变，重拉而不是本地改：总额/状态/事件都以服务端为准。 */
async function dispatch(order: Order, action: (signal: AbortSignal) => Promise<unknown>, successKey: string) {
  if (busyId.value) return
  const request = writes.begin()
  busyId.value = order.id
  try {
    await action(request.signal)
    if (!request.current()) return
    feedback.success(t(successKey, { no: order.orderNo }))
    await load()
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) busyId.value = null
    request.finish()
  }
}

function payWithPoints(order: Order) {
  void dispatch(order, signal => payOrder(order.id, 'POINTS', { apiBase, signal }), 'pages.orders.paid')
}

/** Submits the signed provider form after the buyer selects an online channel. */
const onlinePaymentOrder = ref<Order | null>(null)
async function confirmOnlinePayment(channel: OnlinePaymentChannel) {
  const target = onlinePaymentOrder.value
  if (!target) return
  await payWithCash(target, channel)
}
async function payWithCash(order: Order, channel: OnlinePaymentChannel) {
  if (busyId.value) return
  const request = writes.begin()
  busyId.value = order.id
  try {
    const result = await payOrder(order.id, 'CASH', { apiBase, signal: request.signal, channel })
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
    if (request.current()) busyId.value = null
    request.finish()
  }
}

/**
 * 余额只做客户端提示（按钮亮不亮）；扣款判定在后端——余额是易变状态，
 * 前端看到的可能是几分钟前的快照。
 */
const { profile, revalidate: revalidateProfile } = useCurrentUserProfile()
const balanceAmount = computed(() => normalizeAmount(profile.value?.balance ?? null))

function balanceSufficientFor(order: Order): boolean {
  const balance = balanceAmount.value
  if (balance === null) return false
  return (compareAmounts(balance, order.totalAmount) ?? -1) >= 0
}

/** 余额支付：即时扣钱包余额并结算，不跳转。 */
function payWithBalance(order: Order) {
  void dispatch(order, signal => payOrder(order.id, 'BALANCE', { apiBase, signal }), 'pages.orders.paid')
}

async function confirmCancel() {
  const target = cancelling.value
  if (!target) return
  const request = writes.begin()
  await dispatch(target, signal => cancelOrder(target.id, { apiBase, signal }), 'pages.orders.cancelled')
  if (request.current() && cancelling.value === target) cancelling.value = null
  request.finish()
}

/** 商城订单再次购买：逐行将有效 SKU 加入购物车，执行中禁用按钮防重复提交。 */
async function reorderShopOrder(order: Order) {
  if (busyId.value !== null) return
  const request = writes.begin()
  busyId.value = order.id
  reorderingId.value = order.id
  try {
    const result = await buyAgain.reorder(order, request.signal)
    if (!request.current()) return
    buyAgain.notifyResult(result)
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) {
      busyId.value = null
      reorderingId.value = null
    }
    request.finish()
  }
}

function statusLabel(value: OrderStatus): string {
  return t(`pages.orders.status.${value.toLowerCase()}`)
}

/** 订单总件数：汇总各明细行数量，供底栏金额区一眼核对。 */
function orderItemCount(order: Order): number {
  return order.lines.reduce((total, line) => total + line.quantity, 0)
}

/** 超出首屏预览行（3 行）时的剩余摘要。 */
function linesSummary(order: Order): string {
  const names = order.lines.slice(0, 2).map(line => line.productTitle).join('、')
  return t('pages.orders.linesSummary', { names, count: orderItemCount(order) })
}

async function syncReturnedPaymentGroup(groupId: string) {
  const request = writes.begin()
  try {
    const result = await syncPaymentGroup(groupId, { apiBase, signal: request.signal })
    if (!request.current()) return
    if (result.status === 'PAID') {
      feedback.success(t('pages.orders.paymentGroupSynced', { count: result.orders.length || result.orderIds.length }))
      clearPaymentGroupQuery()
    }
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    request.finish()
  }
  await load()
}

onMounted(() => {
  const groupId = readQueryPaymentGroupId()
  if (groupId) void syncReturnedPaymentGroup(groupId)
  else void load()
  // 余额提示用最新值：进页时后台 revalidate 一次（缓存先渲染，不阻塞）
  void revalidateProfile()
})
</script>

<template>
  <div data-testid="orders-page" class="space-y-4">
    <section class="ef-account-panel px-5 py-3.5">
      <h1 class="sr-only">
        {{ t('pages.orders.title') }}
      </h1>

      <div class="flex flex-col gap-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <md-filter-chip
              data-testid="orders-filter-all"
              :label="t('pages.orders.filterAll')"
              :selected="status === null || undefined"
              @click="switchStatus(null)"
            />
            <md-filter-chip
              v-for="filter in STATUS_FILTERS"
              :key="filter"
              :data-testid="`orders-filter-${filter.toLowerCase()}`"
              :label="statusLabel(filter)"
              :selected="status === filter || undefined"
              @click="switchStatus(filter)"
            />
          </div>
          <div class="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
            <SearchField
              :model-value="keywordInput"
              test-id="orders-search"
              :maxlength="ORDER_SEARCH_MAX_KEYWORD_LENGTH"
              :placeholder="t('pages.orders.searchPlaceholder')"
              :aria-label="t('pages.orders.searchLabel')"
              @update:model-value="onKeywordInput"
              @search="onKeywordSubmit"
            />
            <span
              v-if="loaded && totalElements > 0"
              class="shrink-0 rounded-full bg-[var(--ef-content-card-surface)] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[var(--md-sys-color-on-surface-variant)]"
            >
              {{ totalElements }}
            </span>
          </div>
        </div>
      </div>

      <div v-if="loadFailed" class="mt-3.5 border-t border-slate-100 pt-2 dark:border-slate-800">
        <LoadErrorState :pending="pending" :message="t('pages.orders.loadFailed')" retry-test-id="orders-retry" @retry="load" />
      </div>
      <div v-else-if="!loaded" data-testid="orders-skeleton" class="mt-4 space-y-3 pb-1.5" aria-hidden="true">
        <div v-for="index in 3" :key="index" class="ef-shimmer h-32 w-full rounded-[var(--md-sys-shape-large)]" />
      </div>
      <div v-else-if="loaded && !orders.length && hasActiveFilters" class="mt-3.5 border-t border-slate-100 pt-2 dark:border-slate-800">
        <EmptyState plain icon="i-lucide-search-x" data-testid="orders-empty-filtered" :message="t('pages.orders.emptyFiltered')">
          <template #actions>
            <md-outlined-button
              data-testid="orders-reset-filters"
              :disabled="pending || undefined"
              @click="resetFilters"
            >
              {{ t('pages.orders.resetFilters') }}
            </md-outlined-button>
          </template>
        </EmptyState>
      </div>
      <div v-else-if="loaded && !orders.length" class="mt-3.5 border-t border-slate-100 pt-2 dark:border-slate-800">
        <EmptyState plain icon="i-lucide-shopping-bag" :message="t('pages.orders.empty')" />
      </div>
    </section>

    <section v-if="loaded && !loadFailed && orders.length" class="space-y-4">
      <template v-for="item in orders" :key="item.id">
        <ContentPassOrderCard v-if="item.kind === 'CONTENT_PASS'" :order="item.pass" />
        <article
          v-else
          :data-testid="`orders-card-${item.order.id}`"
          class="ef-account-panel overflow-hidden"
        >
          <header class="flex flex-wrap items-center gap-2.5 border-b border-slate-100 px-5 py-3.5 text-sm dark:border-slate-800">
            <span class="inline-flex min-w-0 items-center gap-2 font-semibold text-[var(--md-sys-color-on-surface)]">
              <MerchantAvatar :src="item.order.merchantAvatarUrl" :name="item.order.merchantName" size="xs" />
              <span class="truncate">{{ item.order.merchantName ?? t('pages.orders.merchant', { id: item.order.merchantId }) }}</span>
            </span>
            <span class="hidden text-slate-300 dark:text-slate-700 sm:inline" aria-hidden="true">·</span>
            <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('pages.orders.orderNoLabel') }} <span class="font-mono tabular-nums">{{ item.order.orderNo }}</span>
            </span>
            <span
              :data-testid="`orders-status-${item.order.id}`"
              :class="[
                'ml-auto inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold',
                item.order.status === 'PENDING_PAYMENT'
                  ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                  : CLOSED_STATUSES.has(item.order.status)
                    ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
              ]"
            >
              {{ statusLabel(item.order.status) }}
            </span>
          </header>

          <div class="divide-y divide-slate-100/80 px-5 dark:divide-slate-800/80">
            <div
              v-for="line in item.order.lines.slice(0, 3)"
              :key="line.id"
              class="flex items-center gap-3.5 py-3.5"
            >
              <OrderLineThumbnail
                :src="line.imageUrl"
                :alt="line.productTitle"
                size="lg"
                fallback-icon="i-lucide-package"
              />
              <div class="min-w-0 flex-1">
                <p class="line-clamp-1 text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                  {{ line.productTitle }}
                </p>
                <p
                  v-if="line.skuName"
                  class="mt-1 inline-flex max-w-full items-center truncate rounded-md bg-[var(--ef-content-card-surface)] px-2 py-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]"
                >
                  {{ t('pages.orders.lineSku') }}：{{ line.skuName }}
                </p>
              </div>
              <div class="shrink-0 text-right tabular-nums">
                <OrderPrice
                  v-if="item.order.lines.length > 1"
                  :amount="line.unitPriceAmount"
                  :points="line.unitPricePoints"
                  class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]"
                />
                <p :class="item.order.lines.length > 1 ? 'mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]' : 'text-xs text-[var(--md-sys-color-on-surface-variant)]'">
                  × {{ line.quantity }}
                </p>
              </div>
            </div>
            <p
              v-if="item.order.lines.length > 3"
              class="py-2.5 text-xs text-[var(--md-sys-color-on-surface-variant)]"
            >
              {{ linesSummary(item.order) }}
            </p>
          </div>

          <footer class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-[var(--ef-content-card-surface)]/45 px-5 py-3 text-sm dark:border-slate-800">
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              <span class="tabular-nums">{{ formatBusinessTimestamp(item.order.createdAt, { preset: 'isoDateTime', invalidFallback: 'raw' }) }}</span>
              <template v-if="orderItemCount(item.order) > 1">
                <span>·</span>
                <span>{{ t('pages.orders.itemCount', { count: orderItemCount(item.order) }) }}</span>
              </template>
            </div>

            <div class="ml-auto flex flex-wrap items-center gap-2">
              <div class="mr-1 flex items-baseline gap-1.5">
                <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t(orderAmountLabelKey(item.order)) }}</span>
                <OrderPrice
                  v-bind="orderTotalPrice(item.order)"
                  class="text-base font-bold text-[var(--md-sys-color-primary)] sm:text-lg"
                />
              </div>
              <div class="flex flex-wrap items-center gap-1">
                <md-text-button
                  :data-testid="`orders-detail-${item.order.id}`"
                  @click="openOrderDetail(item.order.id)"
                >
                  {{ t('pages.orders.detail') }}
                </md-text-button>
                <md-outlined-button
                  :data-testid="`orders-buy-again-${item.order.id}`"
                  :disabled="busyId !== null || undefined"
                  @click="reorderShopOrder(item.order)"
                >
                  {{ reorderingId === item.order.id ? t('pages.orders.buyingAgain') : t('pages.orders.buyAgain') }}
                </md-outlined-button>
                <md-text-button
                  v-if="canCancel(item.order)"
                  :data-testid="`orders-cancel-${item.order.id}`"
                  :disabled="busyId !== null || undefined"
                  @click="cancelling = item.order"
                >
                  {{ t('pages.orders.cancel') }}
                </md-text-button>
                <!-- 纯积分单原地积分付；纯现金单余额优先（主按钮），现金跳易支付为次按钮；混合行说明原因 -->
                <md-filled-tonal-button
                  v-if="canPay(item.order) && isPointsPayable(item.order)"
                  :data-testid="`orders-pay-${item.order.id}`"
                  :disabled="busyId !== null || undefined"
                  @click="payWithPoints(item.order)"
                >
                  {{ t('pages.orders.payWithPoints') }}
                </md-filled-tonal-button>
                <template v-else-if="canPay(item.order) && isCashPayable(item.order)">
                  <md-filled-tonal-button
                    :data-testid="`orders-pay-balance-${item.order.id}`"
                    :disabled="busyId !== null || !balanceSufficientFor(item.order) || undefined"
                    @click="payWithBalance(item.order)"
                  >
                    {{ t('pages.orders.payWithBalance') }}
                  </md-filled-tonal-button>
                  <md-text-button
                    :data-testid="`orders-pay-cash-${item.order.id}`"
                    :disabled="busyId !== null || undefined"
                    @click="onlinePaymentOrder = item.order"
                  >
                    {{ t('pages.orders.payWithCash') }}
                  </md-text-button>
                  <span
                    v-if="!balanceSufficientFor(item.order)"
                    :data-testid="`orders-balance-hint-${item.order.id}`"
                    class="self-center text-xs text-[var(--md-sys-color-on-surface-variant)]"
                  >
                    {{ t('pages.orders.balanceInsufficient', { amount: balanceAmount ?? '-' }) }}
                  </span>
                </template>
                <span
                  v-else-if="canPay(item.order)"
                  :data-testid="`orders-mixed-${item.order.id}`"
                  class="self-center text-xs text-[var(--md-sys-color-on-surface-variant)]"
                >
                  {{ t('pages.orders.mixedPayment') }}
                </span>
              </div>
            </div>
          </footer>
        </article>
      </template>
    </section>

    <div v-if="totalPages > 1" class="ef-account-panel px-5 py-3.5">
      <PaginationBar
        embedded
        :current="page"
        :total-pages="totalPages"
        :total-elements="totalElements"
        :disabled="pending"
        @change="changePage"
      />
    </div>

    <ModalDialog
      :open="cancelling !== null"
      icon="i-lucide-circle-alert"
      :title="t('pages.orders.cancelTitle')"
      max-width="24rem"
      data-testid="orders-cancel-dialog"
      @close="cancelling = null"
    >
      <p class="m-0 text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('pages.orders.cancelHint', { no: cancelling?.orderNo ?? '' }) }}
      </p>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="cancelling = null">
          {{ t('common.cancel') }}
        </button>
        <button
          type="button"
          data-testid="orders-cancel-confirm"
          :disabled="busyId !== null"
          class="ui-dialog-btn ui-dialog-btn--danger"
          @click="confirmCancel"
        >
          {{ t('pages.orders.cancel') }}
        </button>
      </template>
    </ModalDialog>
    <PaymentChannelDialog
      :open="onlinePaymentOrder !== null" :busy="busyId !== null"
      @close="onlinePaymentOrder = null" @confirm="confirmOnlinePayment"
    />

    <OrderDetailDialog
      v-if="orderDetailMounted"
      :open="activeOrderId !== null"
      :order-id="activeOrderId"
      @close="closeOrderDetail"
      @updated="load"
    />
  </div>
</template>
