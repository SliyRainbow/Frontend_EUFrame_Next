<script setup lang="ts">
import { submitPaymentForm } from '../../../features/commerce/api/payment-submit'
import PaymentChannelDialog from '../../../components/commerce/PaymentChannelDialog.vue'
import type { OnlinePaymentChannel } from '../../../features/commerce/api/payment-channels'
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
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, navigateTo, useI18n, useRuntimeConfig } from '#imports'
import MerchantAvatar from '../../../components/commerce/MerchantAvatar.vue'
import ContentPassOrderCard from '../../../components/commerce/ContentPassOrderCard.vue'
import OrderLineThumbnail from '../../../components/commerce/OrderLineThumbnail.vue'
import { fetchAccountOrders, type AccountOrder } from '../../../features/account/api/account-orders'
import EmptyState from '../../../components/ui/EmptyState.vue'
import PaginationBar from '../../../components/shared/PaginationBar.vue'
import ModalDialog from '../../../components/ui/ModalDialog.vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { useSeo } from '../../../composables/ui/useSeo'
import { useCurrentUserProfile } from '../../../composables/user/useCurrentUserProfile'
import { ApiError } from '../../../services/http'
import { cancelOrder, isOrderAlreadyPaidError, payOrder } from '../../../features/commerce/api/order'
import { compareAmounts, isZeroAmount, normalizeAmount } from '../../../utils/amount'
import { canCancel, canPay, isCashPayable, isPointsPayable, type Order, type OrderStatus } from '../../../features/commerce/model/order'

definePageMeta({ middleware: 'auth' })

const { t } = useI18n()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
useSeo({ title: () => t('pages.orders.title'), robots: 'noindex,nofollow' })

const STATUS_FILTERS: OrderStatus[] = ['PENDING_PAYMENT', 'PAID', 'SHIPPED', 'FULFILLED', 'CANCELLED', 'REFUNDED']
/** 已经结束、不会再往下走的单（取消了、退款了）：徽标用中性色。 */
const CLOSED_STATUSES: ReadonlySet<OrderStatus> = new Set(['CANCELLED', 'REFUNDED'])
const PAGE_SIZE = 20

const status = ref<OrderStatus | null>(null)
const orders = ref<AccountOrder[]>([])
const page = ref(1)
const totalPages = ref(0)
const totalElements = ref(0)
const pending = ref(false)
const loaded = ref(false)
const loadFailed = ref(false)
/** 正在处置的订单 id：只禁用那一张卡片的按钮。 */
const busyId = ref<string | null>(null)
const cancelling = ref<Order | null>(null)

const { sessionKey, isAuthenticated } = useAuthSession()
const identity = computed(() => JSON.stringify([sessionKey.value, status.value, page.value]))
const reads = useRequestScope(identity)
const writes = useRequestScope(sessionKey)
watch(identity, () => {
  orders.value = []
  totalPages.value = totalElements.value = 0
  pending.value = loaded.value = loadFailed.value = false
}, { flush: 'sync' })
watch(sessionKey, () => {
  page.value = 1
  busyId.value = null
  cancelling.value = null
}, { flush: 'sync' })
watch(sessionKey, () => { if (isAuthenticated.value) void load() })

async function load() {
  const request = reads.begin(true)
  pending.value = true
  loadFailed.value = false
  try {
    const result = await fetchAccountOrders({ page: page.value, size: PAGE_SIZE, status: status.value }, { apiBase, signal: request.signal })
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

function statusLabel(value: OrderStatus): string {
  return t(`pages.orders.status.${value.toLowerCase()}`)
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '—'
  const ts = Date.parse(iso)
  if (!Number.isFinite(ts)) return iso
  const d = new Date(ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** 行摘要：前两个商品名 + 共 N 件，卡片一眼能认出是哪单。 */
function linesSummary(order: Order): string {
  const names = order.lines.slice(0, 2).map((line) => line.productTitle).join('、')
  const count = order.lines.reduce((total, line) => total + line.quantity, 0)
  return t('pages.orders.linesSummary', { names, count })
}

function totalLabel(order: Order): string {
  const parts: string[] = []
  if (order.totalPoints > 0) parts.push(t('pages.market.card.points', { points: order.totalPoints }))
  if (!isZeroAmount(order.totalAmount)) {
    parts.push(t('pages.market.card.money', { amount: order.totalAmount }))
  }
  return parts.join(' + ') || t('pages.market.card.money', { amount: order.totalAmount })
}

onMounted(() => {
  void load()
  // 余额提示用最新值：进页时后台 revalidate 一次（缓存先渲染，不阻塞）
  void revalidateProfile()
})
</script>

<template>
  <div data-testid="orders-page">
    <h1 class="text-lg font-bold text-[var(--md-sys-color-on-surface)]">{{ t('pages.orders.title') }}</h1>

    <div class="mt-3 flex flex-wrap gap-2">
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

    <LoadErrorState v-if="loadFailed" :message="t('pages.orders.loadFailed')" retry-test-id="orders-retry" @retry="load" />
    <div v-else-if="!loaded" data-testid="orders-skeleton" class="mt-4 space-y-3" aria-hidden="true">
      <div v-for="index in 3" :key="index" class="ef-shimmer h-28 w-full rounded-[var(--md-sys-shape-large)]" />
    </div>

    <EmptyState v-else-if="loaded && !orders.length" :message="t('pages.orders.empty')" />

    <section v-else class="mt-4 space-y-3">
      <template v-for="item in orders" :key="item.id">
        <ContentPassOrderCard v-if="item.kind === 'CONTENT_PASS'" :order="item.pass" />
        <article
          v-else
          :data-testid="`orders-card-${item.order.id}`"
          class="rounded-[var(--md-sys-shape-large)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface)] p-4"
        >
          <header class="flex flex-wrap items-center gap-2 text-sm">
            <span class="font-medium text-[var(--md-sys-color-on-surface)]">
              {{ t('pages.orders.orderNo', { no: item.order.orderNo }) }}
            </span>
            <span class="inline-flex items-center gap-1.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              <MerchantAvatar :src="item.order.merchantAvatarUrl" :name="item.order.merchantName" size="xs" />
              {{ item.order.merchantName ?? t('pages.orders.merchant', { id: item.order.merchantId }) }}
            </span>
            <span
              :data-testid="`orders-status-${item.order.id}`"
              :class="[
                'ml-auto inline-flex rounded-full px-2 py-0.5 text-xs font-semibold',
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

          <div class="mt-3 flex items-center gap-3">
            <div v-if="item.order.lines.length" class="flex shrink-0 items-center gap-1.5">
              <OrderLineThumbnail
                v-for="line in item.order.lines.slice(0, 3)"
                :key="line.id"
                :src="line.imageUrl"
                :alt="line.productTitle"
                size="sm"
                fallback-icon="i-lucide-package"
              />
            </div>
            <p class="min-w-0 line-clamp-2 text-sm text-[var(--md-sys-color-on-surface-variant)]">
              {{ linesSummary(item.order) }}
            </p>
          </div>

          <footer class="mt-3 flex flex-wrap items-center gap-3 text-sm">
            <span class="font-medium text-[var(--md-sys-color-on-surface)]">{{ totalLabel(item.order) }}</span>
            <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ formatDateTime(item.order.createdAt) }}</span>
            <div class="ml-auto flex flex-wrap gap-1">
              <md-text-button
                :data-testid="`orders-detail-${item.order.id}`"
                @click="navigateTo(`/account/orders/${item.order.id}`)"
              >
                {{ t('pages.orders.detail') }}
              </md-text-button>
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
          </footer>
        </article>
      </template>
    </section>

    <PaginationBar
      v-if="totalPages > 1"
      class="mt-4"
      :current="page"
      :total-pages="totalPages"
      :total-elements="totalElements"
      :disabled="pending"
      @change="changePage"
    />

    <ModalDialog
      :open="cancelling !== null"
      :title="t('pages.orders.cancelTitle')"
      data-testid="orders-cancel-dialog"
      @close="cancelling = null"
    >
      <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('pages.orders.cancelHint', { no: cancelling?.orderNo ?? '' }) }}
      </p>
      <template #actions>
        <md-text-button @click="cancelling = null">{{ t('common.cancel') }}</md-text-button>
        <md-filled-button
          data-testid="orders-cancel-confirm"
          :disabled="busyId !== null || undefined"
          @click="confirmCancel"
        >
          {{ t('pages.orders.cancel') }}
        </md-filled-button>
      </template>
    </ModalDialog>
    <PaymentChannelDialog
      :open="onlinePaymentOrder !== null" :busy="busyId !== null"
      @close="onlinePaymentOrder = null" @confirm="confirmOnlinePayment" />
  </div>
</template>
