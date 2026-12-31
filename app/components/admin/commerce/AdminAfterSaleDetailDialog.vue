<script setup lang="ts">
import LoadErrorState from '../../ui/LoadErrorState.vue'
/**
 * 展示售后、退款记录并执行平台裁定。
 *
 * 状态变更前确认操作，完成后刷新详情并通知列表。退款结果不明时先核对通道记录，不提供重复退款入口。
 */
import { computed, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import ModalDialog from '../../ui/ModalDialog.vue'
import TrackingLink from '../../commerce/TrackingLink.vue'
import AdminCommerceStatus from './AdminCommerceStatus.vue'
import AdminCommerceTimeline from './AdminCommerceTimeline.vue'
import AdminCopyableText from './AdminCopyableText.vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { ApiError } from '../../../services/http'
import {
  denyAfterSale,
  fetchAdminAfterSale,
  retryAfterSaleRefund,
  upholdAfterSale
} from '../../../features/commerce/api/afterSaleAdmin'
import {
  AFTER_SALE_TEXT_MAX_LENGTH,
  platformCanDecide,
  type AfterSale,
  type AfterSaleDetail,
  type Refund
} from '../../../features/commerce/model/afterSale'
import {
  closingNote,
  hasReturnInfo,
  merchantRejectionNote,
  refundRetryState
} from '../../../features/commerce/model/afterSaleAdmin'
import { formatOrderTime } from '../../../features/commerce/presentation/order'
import { useMoneyFormatter } from '../../../composables/commerce/useMoneyFormatter'

const props = defineProps<{
  /** 要看的售后；null 即关闭。 */
  afterSaleId: string | null
}>()

const emit = defineEmits<{
  close: []
  /** 裁定或重新发起退款成功：带上后端返回的售后，页面据此重拉列表。 */
  changed: [afterSale: AfterSale]
}>()

const PAGE = 'admin.afterSales'

const { t, locale } = useI18n()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
const { sessionKey, isAuthenticated, isAdministrator } = useAuthSession()
const identity = computed(() => JSON.stringify([sessionKey.value, props.afterSaleId]))
const reads = useRequestScope(identity)
const writes = useRequestScope(identity)

type Step = 'view' | 'uphold' | 'deny' | 'retry'

const detail = ref<AfterSaleDetail | null>(null)
const loading = ref(false)
const busy = ref(false)
const step = ref<Step>('view')
const note = ref('')

const afterSale = computed(() => detail.value?.afterSale ?? null)
const canDecide = computed(() => afterSale.value !== null && platformCanDecide(afterSale.value))
const retryState = computed(() => (detail.value ? refundRetryState(detail.value.afterSale, detail.value.refunds) : null))
const rejection = computed(() => (detail.value ? merchantRejectionNote(detail.value) : null))
const closing = computed(() => (detail.value ? closingNote(detail.value) : null))
const showsReturn = computed(() => afterSale.value !== null && hasReturnInfo(afterSale.value))
/** 最近一笔退款（新的在前）：重新发起前要说清上一笔为什么没退成。 */
const latestRefund = computed<Refund | null>(() => detail.value?.refunds[0] ?? null)

const title = computed(() => (afterSale.value
  ? t(`${PAGE}.detail.title`, { orderNo: afterSale.value.orderNo })
  : t(`${PAGE}.detail.loadingTitle`)))

const noteValid = computed(() => {
  const length = note.value.trim().length
  if (step.value === 'deny') return length > 0 && length <= AFTER_SALE_TEXT_MAX_LENGTH
  return length <= AFTER_SALE_TEXT_MAX_LENGTH
})

watch(identity, () => {
  detail.value = null
  loading.value = busy.value = false
  step.value = 'view'
  note.value = ''
  if (props.afterSaleId && isAuthenticated.value && isAdministrator.value) void load(props.afterSaleId)
}, { flush: 'sync', immediate: true })

function handleError(error: unknown) {
  // 弹层里就地提示，置 silent 阻止全局 http-errors 插件再弹一次
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}

async function load(id: string) {
  const request = reads.begin(true)
  loading.value = true
  try {
    const result = await fetchAdminAfterSale(id, { apiBase, signal: request.signal })
    // 加载途中换了一张（或关掉了）就丢掉这份结果
    if (request.current()) detail.value = result
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) loading.value = false
    request.finish()
  }
}

function enter(next: Exclude<Step, 'view'>) {
  step.value = next
  note.value = ''
}

function back() {
  step.value = 'view'
  note.value = ''
}

function close() {
  reads.invalidate()
  writes.invalidate()
  emit('close')
}

const money = useMoneyFormatter()

/** 整单要退回的：余额或现金付的单是钱，积分付的单是积分。 */
function afterSaleValue(sale: AfterSale): string {
  return sale.refundAmount !== null ? money(sale.refundAmount) : t('admin.commerce.points', { points: sale.refundPoints })
}

function refundValue(refund: Refund): string {
  return refund.points !== null ? t('admin.commerce.points', { points: refund.points }) : money(refund.amount)
}

function time(iso: string | null): string {
  return formatOrderTime(iso, locale.value)
}

/** 支持买家之后会发生什么，取决于售后类型——这句话就是确认这一步的理由。 */
const upholdConsequence = computed(() => {
  const sale = afterSale.value
  if (!sale) return ''
  return sale.type === 'REFUND_ONLY'
    ? t(`${PAGE}.uphold.refundOnly`, { value: afterSaleValue(sale), method: t(`admin.commerce.paymentMethod.${sale.paymentMethod}`) })
    : t(`${PAGE}.uphold.returnAndRefund`, { value: afterSaleValue(sale) })
})

/** 动作成功后的公共收尾：提示、通知页面、回到详情并重新取一遍（退款当场有没有结论就看得到）。 */
async function settle(result: AfterSale, message: string) {
  feedback.success(message)
  emit('changed', result)
  step.value = 'view'
  note.value = ''
  if (props.afterSaleId) await load(props.afterSaleId)
}

async function run(action: (id: string, signal: AbortSignal) => Promise<AfterSale>, message: (result: AfterSale) => string) {
  const id = afterSale.value?.id
  if (!id || busy.value || !noteValid.value) return
  const request = writes.begin()
  busy.value = true
  try {
    const result = await action(id, request.signal)
    if (!request.current()) return
    await settle(result, message(result))
  } catch (error) {
    // 失败时留在确认这一步，管理员可以改了再试，或者返回
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) busy.value = false
    request.finish()
  }
}

function confirm() {
  switch (step.value) {
    case 'uphold':
      return run(
        (id, signal) => upholdAfterSale(id, note.value.trim() || null, { apiBase, signal }),
        result => t(`${PAGE}.upheld.${upheldOutcome(result)}`))
    case 'deny':
      return run((id, signal) => denyAfterSale(id, note.value.trim(), { apiBase, signal }), () => t(`${PAGE}.denied`))
    case 'retry':
      return run(
        (id, signal) => retryAfterSaleRefund(id, { apiBase, signal }),
        result => (result.status === 'REFUNDED' ? t(`${PAGE}.retried.refunded`) : t(`${PAGE}.retried.pending`)))
    default:
      return undefined
  }
}

/** 支持买家后售后走到哪一步：钱当场退完、等买家寄回，或退款已发起（现金要等通道答复）。 */
function upheldOutcome(result: AfterSale): 'refunded' | 'awaitingReturn' | 'refunding' {
  if (result.status === 'REFUNDED') return 'refunded'
  if (result.status === 'AWAITING_RETURN') return 'awaitingReturn'
  return 'refunding'
}

const confirmLabel = computed(() => (step.value === 'view' ? '' : t(`${PAGE}.${step.value}.confirm`)))
</script>

<!-- Material Web components expose native named slots. -->
<template>
  <ModalDialog
    :open="afterSaleId !== null"
    :title="title"
    icon="i-lucide-scale"
    max-width="48rem"
    data-testid="admin-after-sale-detail"
    @close="close"
  >
    <div v-if="!afterSale" class="grid min-h-40 place-items-center text-sm text-[var(--md-sys-color-on-surface-variant)]">
      <md-circular-progress v-if="loading" indeterminate :aria-label="t('admin.common.loading')" />
      <LoadErrorState v-else data-testid="admin-after-sale-load-failed" compact :pending="loading" :message="t(`${PAGE}.detail.loadFailed`)" :retryable="Boolean(props.afterSaleId)" retry-test-id="admin-after-sale-load-retry" @retry="props.afterSaleId && load(props.afterSaleId)" />
    </div>

    <!-- 确认这一步：说清会发生什么，驳回还要写理由；摘要只留裁定要看的几样 -->
    <div v-else-if="step !== 'view'" class="space-y-4 text-sm" :data-testid="`admin-after-sale-step-${step}`">
      <dl class="grid gap-x-4 gap-y-2 rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container)] p-3 sm:grid-cols-[6rem_minmax(0,1fr)]">
        <dt class="text-[var(--md-sys-color-on-surface-variant)]">
          {{ t(`${PAGE}.fields.order`) }}
        </dt>
        <dd>{{ afterSale.orderNo }} · {{ t(`admin.commerce.afterSaleType.${afterSale.type}`) }} · {{ afterSaleValue(afterSale) }}</dd>
        <template v-if="step !== 'retry'">
          <dt class="text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${PAGE}.fields.reason`) }}
          </dt>
          <dd class="whitespace-pre-line break-words">
            {{ afterSale.reason }}
          </dd>
          <template v-if="rejection">
            <dt class="text-[var(--md-sys-color-on-surface-variant)]">
              {{ t(`${PAGE}.fields.rejection`) }}
            </dt>
            <dd class="whitespace-pre-line break-words">
              {{ rejection }}
            </dd>
          </template>
        </template>
        <template v-else-if="latestRefund">
          <dt class="text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${PAGE}.fields.lastFailure`) }}
          </dt>
          <dd class="break-words">
            {{ latestRefund.failureReason || t('admin.commerce.none') }}
          </dd>
        </template>
      </dl>

      <p
        :class="[
          'rounded-[var(--md-sys-shape-medium)] p-3 leading-6',
          step === 'deny'
            ? 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]'
            : 'bg-[var(--md-custom-color-warning-container)] text-[var(--md-custom-color-on-warning-container)]'
        ]"
        data-testid="admin-after-sale-consequence"
      >
        <template v-if="step === 'uphold'">
          {{ upholdConsequence }}
        </template>
        <template v-else-if="step === 'deny'">
          {{ t(`${PAGE}.deny.hint`) }}
        </template>
        <template v-else>
          {{ t(`${PAGE}.retry.hint`) }}
        </template>
      </p>

      <div v-if="step !== 'retry'" class="ui-dialog-field-group">
        <span class="ui-dialog-field-label">{{ t(`${PAGE}.${step}.note`) }}</span>
        <label class="ui-dialog-field ui-dialog-field--textarea">
          <textarea
            v-model="note"
            data-testid="admin-after-sale-note"
            rows="4"
            :required="step === 'deny' || undefined"
            :maxlength="AFTER_SALE_TEXT_MAX_LENGTH"
            :placeholder="t(`${PAGE}.${step}.note`)"
            class="ui-dialog-field__input"
            :aria-label="t(`${PAGE}.${step}.note`)"
          />
        </label>
        <p class="ui-dialog-field__hint m-0">
          {{ t(`${PAGE}.${step}.noteHint`) }}
        </p>
      </div>
    </div>

    <div v-else class="space-y-5 text-sm" data-testid="admin-after-sale-view">
      <!-- 概要：是哪张单、哪家店、要退多少、走到哪一步 -->
      <section class="space-y-3">
        <div class="flex flex-wrap items-center gap-2">
          <AdminCommerceStatus kind="afterSale" :status="afterSale.status" />
          <span class="rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2 py-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`admin.commerce.afterSaleType.${afterSale.type}`) }}
          </span>
        </div>
        <p
          v-if="canDecide"
          data-testid="admin-after-sale-escalated-hint"
          class="rounded-[var(--md-sys-shape-medium)] bg-[var(--md-custom-color-warning-container)] p-3 leading-6 text-[var(--md-custom-color-on-warning-container)]"
        >
          {{ t(`${PAGE}.detail.escalatedHint`) }}
        </p>
        <dl class="grid gap-x-4 gap-y-2 sm:grid-cols-[6rem_minmax(0,1fr)]">
          <dt class="text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${PAGE}.fields.order`) }}
          </dt>
          <dd>
            <NuxtLink
              :to="`/admin/commerce/orders/${afterSale.orderId}`"
              data-testid="admin-after-sale-order-link"
              class="admin-code-link"
            >{{ afterSale.orderNo }}<UIcon name="i-lucide-arrow-up-right" class="size-3 shrink-0 opacity-60" /></NuxtLink>
          </dd>
          <dt class="text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${PAGE}.fields.buyer`) }}
          </dt>
          <dd>
            <NuxtLink
              :to="`/admin/users/${afterSale.buyerUserId}`"
              data-testid="admin-after-sale-buyer-link"
              class="admin-entity-chip"
            ><UIcon name="i-lucide-user-round" class="size-3.5 shrink-0 opacity-75" />{{ t('admin.commerce.userId', { id: afterSale.buyerUserId }) }}</NuxtLink>
          </dd>
          <dt class="text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${PAGE}.fields.merchant`) }}
          </dt>
          <dd>{{ afterSale.merchantName ?? t('admin.commerce.unknownMerchant', { id: afterSale.merchantId }) }}</dd>
          <dt class="text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${PAGE}.fields.value`) }}
          </dt>
          <dd class="tabular-nums">
            {{ afterSaleValue(afterSale) }}
            <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ t(`${PAGE}.fields.refundTo`, { method: t(`admin.commerce.paymentMethod.${afterSale.paymentMethod}`) }) }}
            </span>
          </dd>
          <dt class="text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${PAGE}.fields.createdAt`) }}
          </dt>
          <dd>{{ time(afterSale.createdAt) }}</dd>
          <template v-if="afterSale.dueAt">
            <dt class="text-[var(--md-sys-color-on-surface-variant)]">
              {{ t(`${PAGE}.fields.dueAt`) }}
            </dt>
            <dd>{{ time(afterSale.dueAt) }}</dd>
          </template>
          <template v-if="afterSale.closedAt">
            <dt class="text-[var(--md-sys-color-on-surface-variant)]">
              {{ t(`${PAGE}.fields.closedAt`) }}
            </dt>
            <dd>{{ time(afterSale.closedAt) }}</dd>
          </template>
        </dl>
      </section>

      <!-- 双方说了什么：买家的申请原因、店主的拒绝理由、关闭时的说明 -->
      <section class="space-y-3">
        <div>
          <h3 class="mb-1 font-medium text-[var(--md-sys-color-on-surface)]">
            {{ t(`${PAGE}.fields.reason`) }}
          </h3>
          <p data-testid="admin-after-sale-reason" class="whitespace-pre-line break-words rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container)] p-3 leading-6">
            {{ afterSale.reason }}
          </p>
        </div>
        <div v-if="rejection">
          <h3 class="mb-1 font-medium text-[var(--md-sys-color-on-surface)]">
            {{ t(`${PAGE}.fields.rejection`) }}
          </h3>
          <p data-testid="admin-after-sale-rejection" class="whitespace-pre-line break-words rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container)] p-3 leading-6">
            {{ rejection }}
          </p>
        </div>
        <div v-if="closing">
          <h3 class="mb-1 font-medium text-[var(--md-sys-color-on-surface)]">
            {{ closing.actor === 'ADMIN' ? t(`${PAGE}.fields.denial`) : t(`${PAGE}.fields.closing`) }}
          </h3>
          <p data-testid="admin-after-sale-closing" class="whitespace-pre-line break-words rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container)] p-3 leading-6">
            {{ closing.note }}
          </p>
        </div>
      </section>

      <!-- 退货：寄给谁（同意时店铺退货地址的快照）、买家登记的物流 -->
      <section v-if="showsReturn" class="space-y-2" data-testid="admin-after-sale-return">
        <h3 class="font-medium text-[var(--md-sys-color-on-surface)]">
          {{ t(`${PAGE}.return.title`) }}
        </h3>
        <dl class="grid gap-x-4 gap-y-2 sm:grid-cols-[6rem_minmax(0,1fr)]">
          <template v-if="afterSale.returnReceiverName">
            <dt class="text-[var(--md-sys-color-on-surface-variant)]">
              {{ t(`${PAGE}.return.receiver`) }}
            </dt>
            <dd>{{ afterSale.returnReceiverName }} {{ afterSale.returnReceiverPhone ?? '' }}</dd>
            <dt class="text-[var(--md-sys-color-on-surface-variant)]">
              {{ t(`${PAGE}.return.address`) }}
            </dt>
            <dd class="break-words">
              {{ afterSale.returnReceiverAddress ?? t('admin.commerce.none') }}
            </dd>
          </template>
          <dt class="text-[var(--md-sys-color-on-surface-variant)]">
            {{ t(`${PAGE}.return.tracking`) }}
          </dt>
          <dd>
            <template v-if="afterSale.returnCarrier">
              <TrackingLink :carrier="afterSale.returnCarrier" :tracking-no="afterSale.returnTrackingNo" />
              <span v-if="afterSale.returnShippedAt" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                · {{ t(`${PAGE}.return.shippedAt`, { time: time(afterSale.returnShippedAt) }) }}
              </span>
            </template>
            <span v-else class="text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.return.notShipped`) }}</span>
          </dd>
        </dl>
      </section>

      <!-- 退款：每一笔的结果；结果不明的不给重退，指去核对台 -->
      <section class="space-y-2" data-testid="admin-after-sale-refunds">
        <h3 class="font-medium text-[var(--md-sys-color-on-surface)]">
          {{ t(`${PAGE}.refunds.title`) }}
        </h3>
        <p
          v-if="retryState === 'unknown'"
          data-testid="admin-after-sale-refund-unknown"
          class="flex flex-wrap items-center justify-between gap-2 rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-error-container)] p-3 leading-6 text-[var(--md-sys-color-on-error-container)]"
        >
          <span>{{ t(`${PAGE}.refunds.unknownHint`) }}</span>
          <NuxtLink
            to="/admin/commerce/refunds"
            class="inline-flex items-center gap-1 rounded-full bg-[var(--md-sys-color-on-error-container)]/12 px-3 py-1 text-xs font-semibold text-[var(--md-sys-color-on-error-container)] no-underline transition-colors hover:bg-[var(--md-sys-color-on-error-container)]/20"
          >
            {{ t(`${PAGE}.refunds.openDesk`) }}
            <UIcon name="i-lucide-arrow-right" class="size-3.5" />
          </NuxtLink>
        </p>
        <p
          v-else-if="retryState === 'processing'"
          data-testid="admin-after-sale-refund-processing"
          class="rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container)] p-3 leading-6"
        >
          {{ t(`${PAGE}.refunds.processingHint`) }}
        </p>
        <p
          v-else-if="retryState === 'retry'"
          data-testid="admin-after-sale-refund-failed"
          class="rounded-[var(--md-sys-shape-medium)] bg-[var(--md-custom-color-warning-container)] p-3 leading-6 text-[var(--md-custom-color-on-warning-container)]"
        >
          {{ t(`${PAGE}.refunds.failedHint`) }}
        </p>
        <ul v-if="detail?.refunds.length" class="space-y-2">
          <li
            v-for="refund in detail.refunds"
            :key="refund.id"
            :data-testid="`admin-after-sale-refund-${refund.id}`"
            class="space-y-1 rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container)] p-3"
          >
            <div class="flex flex-wrap items-center gap-2">
              <AdminCommerceStatus kind="refund" :status="refund.status" />
              <span class="font-medium tabular-nums">{{ refundValue(refund) }}</span>
              <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ t(`admin.commerce.paymentMethod.${refund.method}`) }} · {{ refund.refundNo }}
              </span>
            </div>
            <p v-if="refund.failureReason" class="break-words text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ t(`${PAGE}.refunds.failureReason`, { reason: refund.failureReason }) }}
            </p>
            <p v-if="refund.payNo" class="flex flex-wrap items-center gap-x-3 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              <span>{{ t('admin.commerce.payNo') }} {{ refund.payNo }}</span>
              <span class="inline-flex items-center gap-1">
                {{ t('admin.commerce.channelTradeNo') }}
                <AdminCopyableText :value="refund.channelTradeNo" :label="t('admin.commerce.channelTradeNo')" />
              </span>
            </p>
            <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ t(`${PAGE}.refunds.startedAt`, { time: time(refund.createdAt) }) }}
              <template v-if="refund.finishedAt">
                · {{ t(`${PAGE}.refunds.finishedAt`, { time: time(refund.finishedAt) }) }}
              </template>
            </p>
          </li>
        </ul>
        <p v-else class="text-[var(--md-sys-color-on-surface-variant)]">
          {{ t(`${PAGE}.refunds.empty`) }}
        </p>
      </section>

      <section class="space-y-2">
        <h3 class="font-medium text-[var(--md-sys-color-on-surface)]">
          {{ t(`${PAGE}.timeline`) }}
        </h3>
        <AdminCommerceTimeline kind="afterSale" :events="detail?.timeline ?? []" test-id="admin-after-sale-timeline" />
      </section>
    </div>

    <template #actions>
      <template v-if="afterSale && step !== 'view'">
        <button type="button" data-testid="admin-after-sale-back" :disabled="busy" class="ui-dialog-btn ui-dialog-btn--text" @click="back">
          {{ t(`${PAGE}.back`) }}
        </button>
        <button
          type="button"
          data-testid="admin-after-sale-confirm"
          :class="['ui-dialog-btn', step === 'deny' ? 'ui-dialog-btn--danger' : 'ui-dialog-btn--primary']"
          :disabled="busy || !noteValid"
          @click="confirm"
        >
          {{ confirmLabel }}
        </button>
      </template>
      <template v-else>
        <button type="button" data-testid="admin-after-sale-close" class="ui-dialog-btn ui-dialog-btn--text" @click="close">
          {{ t(`${PAGE}.close`) }}
        </button>
        <template v-if="canDecide">
          <button type="button" data-testid="admin-after-sale-deny" :disabled="busy" class="ui-dialog-btn ui-dialog-btn--danger" @click="enter('deny')">
            {{ t(`${PAGE}.deny.action`) }}
          </button>
          <button type="button" data-testid="admin-after-sale-uphold" :disabled="busy" class="ui-dialog-btn ui-dialog-btn--primary" @click="enter('uphold')">
            {{ t(`${PAGE}.uphold.action`) }}
          </button>
        </template>
        <button
          v-if="retryState === 'retry'"
          type="button"
          data-testid="admin-after-sale-retry"
          :disabled="busy"
          class="ui-dialog-btn ui-dialog-btn--primary"
          @click="enter('retry')"
        >
          {{ t(`${PAGE}.retry.action`) }}
        </button>
      </template>
    </template>
  </ModalDialog>
</template>
