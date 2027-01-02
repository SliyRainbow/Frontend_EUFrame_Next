<script setup lang="ts">
import LoadErrorState from '../../../components/ui/LoadErrorState.vue'
/**
 * 商户平台 · 售后详情：买家要什么、为什么、要退多少；这一步的期限；买家寄回的物流与寄往的地址；
 * 每一步谁做的、发起过的退款到了哪一步。操作：同意、拒绝（必填原因）、确认收到退货。
 *
 * 每个操作都先弹确认框说清后果：同意仅退款会当场原路退钱、同意退货会把退货地址给买家、
 * 拒绝之后买家可以申请平台介入、确认收到退货会立即退款——这些都撤不回来。
 *
 * 按钮该不该亮只看 model（merchantCanAnswer / merchantCanReceiveReturn），店铺能不能履约看
 * 工作台的 canFulfilOrders：被暂停的店照样要答复售后，关闭的店只能看。同意退货退款时店铺还没设
 * 退货地址，后端回 409 return_address_missing——就地说明并给去店铺设置的链接。
 */
import { computed, defineAsyncComponent, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRoute, useRuntimeConfig } from '#imports'
import AfterSaleRefundList from '../../../components/commerce/AfterSaleRefundList.vue'
import AfterSaleTimeline from '../../../components/commerce/AfterSaleTimeline.vue'
import TrackingLink from '../../../components/commerce/TrackingLink.vue'
import MerchantSuspendedNotice from '../../../components/merchant/MerchantSuspendedNotice.vue'
import ModalDialog from '../../../components/ui/ModalDialog.vue'
import { useMerchantAfterSaleSummary } from '../../../composables/commerce/useMerchantAfterSaleSummary'
import { useMerchantWorkspace } from '../../../composables/commerce/useMerchantWorkspace'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useSeo } from '../../../composables/ui/useSeo'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { ApiError } from '../../../services/http'
import { isAfterSaleConflict } from '../../../features/commerce/api/afterSale'
import {
  approveAfterSale,
  fetchMerchantAfterSale,
  isReturnAddressMissingError,
  receiveAfterSaleReturn,
  rejectAfterSale
} from '../../../features/commerce/api/merchantAfterSale'
import {
  AFTER_SALE_MAX_EVIDENCE_IMAGES,
  AFTER_SALE_TEXT_MAX_LENGTH,
  merchantCanAnswer,
  merchantCanReceiveReturn,
  type AfterSaleDetail
} from '../../../features/commerce/model/afterSale'
import {
  afterSaleDeadlineHint,
  afterSaleRefundValue,
  afterSaleStatusHint,
  afterSaleStatusLabel,
  afterSaleStatusTone,
  formatAfterSaleTime,
  refundRouteLabel,
  refundValueLabel,
  resolutionAuthor
} from '../../../features/commerce/presentation/afterSale'
import { routeParamId } from '../../../utils/id'

definePageMeta({ layout: 'merchant', middleware: ['merchant'] })

const AfterSaleEvidenceUploader = defineAsyncComponent(() => import('../../../components/commerce/AfterSaleEvidenceUploader.vue'))

const { t, locale } = useI18n()
const route = useRoute()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
const merchant = useMerchantWorkspace()
const summary = useMerchantAfterSaleSummary()

const afterSaleId = computed(() => routeParamId(route.params.id))
const { sessionKey, isAuthenticated } = useAuthSession()
const identity = computed(() => JSON.stringify([sessionKey.value, afterSaleId.value]))
const reads = useRequestScope(identity)
const writes = useRequestScope(identity)
const detail = ref<AfterSaleDetail | null>(null)
const loaded = ref(false)
const loading = ref(false)
const failed = ref(false)
const busy = ref(false)
const dialog = ref<'approve' | 'reject' | 'receive' | null>(null)
const rejectNote = ref('')
const rejectEvidenceIds = ref<string[]>([])
const rejectUploading = ref(false)
/** 同意退货退款时店铺还没设退货地址：就地说明并给去设置的链接，直到店主离开这一页。 */
const addressMissing = ref(false)

const afterSale = computed(() => detail.value?.afterSale ?? null)

/** Load a current-account snapshot; failed reads retain an explicit retry action. */
async function load() {
  const request = reads.begin(true)
  loading.value = true
  failed.value = false
  try {
    const result = await fetchMerchantAfterSale(afterSaleId.value, { apiBase, signal: request.signal })
    if (!request.current()) return
    detail.value = result
    loaded.value = true
  } catch (error) {
    if (request.current()) failed.value = true
    else if (error instanceof ApiError) error.silent = true
  } finally {
    if (request.current()) loading.value = false
    request.finish()
  }
}

/** 做一步，然后整单重拉（状态、期限、时间线、退款记录都以服务端为准），侧栏的待办角标跟着刷新。 */
async function act(action: (signal: AbortSignal) => Promise<unknown>, doneKey: string, onDone?: () => void) {
  if (busy.value || !detail.value) return
  const request = writes.begin()
  busy.value = true
  try {
    await action(request.signal)
    if (!request.current()) return
    feedback.success(t(doneKey))
    dialog.value = null
    addressMissing.value = false
    onDone?.()
    await load()
    if (request.current()) void summary.refresh()
  } catch (error) {
    if (!request.current()) {
      if (error instanceof ApiError) error.silent = true
      return
    }
    if (isReturnAddressMissingError(error)) {
      // 就地说明并给链接，不再弹一条后端原话的 toast
      if (error instanceof ApiError) error.silent = true
      dialog.value = null
      addressMissing.value = true
    } else if (isAfterSaleConflict(error)) {
      // 买家撤回了、平台已介入、已经逾期视为同意……页面过时了：重拉，按钮跟着变
      dialog.value = null
      void load()
      void summary.refresh()
    }
  } finally {
    if (request.current()) busy.value = false
    request.finish()
  }
}

function confirmApprove() {
  void act(signal => approveAfterSale(afterSaleId.value, { apiBase, signal }), 'merchant.afterSales.approve.done')
}

const rejectReady = computed(() => {
  const length = rejectNote.value.trim().length
  return length > 0 && length <= AFTER_SALE_TEXT_MAX_LENGTH && !rejectUploading.value
})

function confirmReject() {
  if (!rejectReady.value) return
  const note = rejectNote.value.trim()
  const evidenceIds = rejectEvidenceIds.value
  void act(
    signal => evidenceIds.length > 0
      ? rejectAfterSale(afterSaleId.value, note, evidenceIds, { apiBase, signal })
      : rejectAfterSale(afterSaleId.value, note, { apiBase, signal }),
    'merchant.afterSales.reject.done',
    () => {
      rejectNote.value = ''
      rejectEvidenceIds.value = []
    }
  )
}

function confirmReceive() {
  void act(signal => receiveAfterSaleReturn(afterSaleId.value, { apiBase, signal }), 'merchant.afterSales.receive.done')
}

/** 「¥79.80（退回买家的余额）」：确认框里说清楚退多少、退到哪。 */
const refundSummary = computed(() => {
  const sale = afterSale.value
  if (!sale) return ''
  return t('merchant.afterSales.refundSummary', {
    value: refundValueLabel(afterSaleRefundValue(sale), t),
    route: refundRouteLabel(sale.paymentMethod, 'merchant', t)
  })
})

const canAnswer = computed(() => afterSale.value !== null && merchant.canFulfilOrders.value && merchantCanAnswer(afterSale.value))
const canReceive = computed(() => afterSale.value !== null && merchant.canFulfilOrders.value && merchantCanReceiveReturn(afterSale.value))

const resolutionLabel = computed(() => {
  const actor = detail.value ? resolutionAuthor(detail.value) : null
  if (actor === 'MERCHANT') return t('pages.afterSales.resolution.merchant')
  if (actor === 'ADMIN') return t('pages.afterSales.resolution.admin')
  if (actor === 'SYSTEM') return t('pages.afterSales.resolution.system')
  return t('pages.afterSales.resolution.fallback')
})

/** 页面上已经单独摆出来的话（答复、寄回的运单号），时间线里不再重复。 */
const shownNotes = computed(() => {
  const sale = afterSale.value
  if (!sale) return []
  const tracking = sale.returnCarrier && sale.returnTrackingNo ? `${sale.returnCarrier} ${sale.returnTrackingNo}` : null
  return [sale.resolutionNote, tracking]
})

watch(identity, () => {
  detail.value = null
  loaded.value = loading.value = failed.value = busy.value = addressMissing.value = false
  dialog.value = null
  rejectNote.value = ''
  rejectEvidenceIds.value = []
  rejectUploading.value = false
}, { flush: 'sync' })
watch(identity, () => { if (isAuthenticated.value) void load() })
onMounted(() => { void load() })

useSeo({ title: () => t('merchant.afterSales.detailTitle'), robots: 'noindex,nofollow' })
</script>

<template>
  <section data-testid="merchant-after-sale-detail-page" class="space-y-5">
    <LoadErrorState v-if="failed" :message="t('common.loadFailed')" :pending="loading" retry-test-id="merchant-after-sale-detail-retry" @retry="load" />
    <div v-else-if="!loaded || !detail || !afterSale" data-testid="merchant-after-sale-detail-skeleton" class="space-y-4" aria-hidden="true">
      <div class="ef-shimmer h-24 w-full rounded-[var(--md-sys-shape-large)]" />
      <div class="ef-shimmer h-48 w-full rounded-[var(--md-sys-shape-large)]" />
    </div>

    <template v-else>
      <header class="flex flex-wrap items-center justify-between gap-4 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-low)] p-4 sm:p-5">
        <div class="min-w-0 space-y-1.5">
          <div class="flex flex-wrap items-center gap-2">
            <h1 class="text-lg font-bold text-[var(--md-sys-color-on-surface)]">
              {{ t('merchant.afterSales.detailTitle') }}
            </h1>
            <span
              data-testid="merchant-after-sale-status"
              class="rounded-full px-2.5 py-0.5 text-xs font-semibold"
              :class="afterSaleStatusTone(afterSale.status)"
            >
              {{ afterSaleStatusLabel(afterSale.status, 'merchant', t) }}
            </span>
            <span class="rounded-full bg-[var(--md-sys-color-surface-container-high)] px-2.5 py-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ t(`pages.afterSales.type.${afterSale.type.toLowerCase()}`) }}
            </span>
          </div>
          <NuxtLink
            :to="`/merchant/orders?orderId=${encodeURIComponent(afterSale.orderId)}`"
            data-testid="merchant-after-sale-order"
            class="inline-flex items-center gap-1 text-xs font-medium text-[var(--md-sys-color-primary)] hover:underline sm:text-sm"
          >
            <span>{{ t('merchant.afterSales.orderLabel') }} <span class="font-mono tabular-nums">{{ afterSale.orderNo }}</span></span>
            <UIcon name="i-lucide-chevron-right" class="size-3.5 shrink-0" />
          </NuxtLink>
        </div>

        <NuxtLink
          to="/merchant/after-sales"
          data-testid="merchant-after-sale-back"
          class="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] px-3.5 text-xs leading-none font-medium text-[var(--md-sys-color-on-surface)] transition-colors hover:text-[var(--md-sys-color-primary)]"
        >
          <UIcon name="i-lucide-arrow-left" class="size-3.5 shrink-0" />
          <span>{{ t('merchant.afterSales.back') }}</span>
        </NuxtLink>
      </header>

      <MerchantSuspendedNotice />

      <!-- 这一步在等谁、期限，以及店主能做的事 -->
      <div class="space-y-3 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-lowest)] p-4 sm:p-5">
        <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface)]">
          {{ afterSaleStatusHint(afterSale.status, 'merchant', t) }}
        </p>
        <p
          v-if="afterSaleDeadlineHint(afterSale, 'merchant', locale, t)"
          data-testid="merchant-after-sale-deadline"
          class="text-sm font-medium text-[var(--md-custom-color-warning)]"
        >
          {{ afterSaleDeadlineHint(afterSale, 'merchant', locale, t) }}
        </p>
        <div v-if="canAnswer || canReceive" class="flex flex-wrap gap-2 pt-1">
          <template v-if="canAnswer">
            <md-filled-button data-testid="merchant-after-sale-approve" :disabled="busy || undefined" @click="dialog = 'approve'">
              {{ t('merchant.afterSales.approve.action') }}
            </md-filled-button>
            <md-outlined-button data-testid="merchant-after-sale-reject" :disabled="busy || undefined" @click="dialog = 'reject'">
              {{ t('merchant.afterSales.reject.action') }}
            </md-outlined-button>
          </template>
          <md-filled-button v-if="canReceive" data-testid="merchant-after-sale-receive" :disabled="busy || undefined" @click="dialog = 'receive'">
            {{ t('merchant.afterSales.receive.action') }}
          </md-filled-button>
        </div>
      </div>

      <div
        v-if="addressMissing"
        role="alert"
        data-testid="merchant-after-sale-address-missing"
        class="flex flex-wrap items-center justify-between gap-3 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-error-container)] px-4 py-3 text-sm text-[var(--md-sys-color-on-error-container)]"
      >
        <p class="min-w-0 flex-1 leading-relaxed">
          {{ t('merchant.afterSales.addressMissing') }}
        </p>
        <NuxtLink
          to="/merchant/settings#return-address"
          data-testid="merchant-after-sale-go-settings"
          class="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-[var(--md-sys-color-surface-container-lowest)]/90 px-3.5 text-xs leading-none font-semibold text-[var(--md-sys-color-on-error-container)] transition-colors hover:bg-[var(--md-sys-color-surface-container-lowest)]"
        >
          {{ t('merchant.afterSales.goToSettings') }}
          <UIcon name="i-lucide-chevron-right" class="size-3.5 shrink-0" />
        </NuxtLink>
      </div>

      <div v-if="afterSale.resolutionNote" data-testid="merchant-after-sale-resolution" class="space-y-1 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-lowest)] p-4 sm:p-5">
        <h2 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
          {{ resolutionLabel }}
        </h2>
        <p class="whitespace-pre-line break-words text-sm text-[var(--md-sys-color-on-surface)]">
          {{ afterSale.resolutionNote }}
        </p>
      </div>

      <div class="grid items-start gap-4 lg:grid-cols-2">
        <!-- 买家要什么、为什么 -->
        <div data-testid="merchant-after-sale-request" class="space-y-2 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-lowest)] p-4 sm:p-5">
          <h2 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
            {{ t('merchant.afterSales.buyerReason') }}
          </h2>
          <p data-testid="merchant-after-sale-reason" class="whitespace-pre-line break-words text-sm text-[var(--md-sys-color-on-surface)]">
            {{ afterSale.reason }}
          </p>
          <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            <time :datetime="afterSale.createdAt">{{ formatAfterSaleTime(afterSale.createdAt, locale) }}</time>
          </p>
        </div>

        <!-- 要退多少、退到哪 -->
        <div data-testid="merchant-after-sale-refund" class="space-y-2 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-lowest)] p-4 sm:p-5">
          <h2 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
            {{ t('merchant.afterSales.refundTitle') }}
          </h2>
          <p data-testid="merchant-after-sale-refund-value" class="text-xl font-bold tabular-nums text-[var(--md-sys-color-primary)]">
            {{ refundValueLabel(afterSaleRefundValue(afterSale), t) }}
          </p>
          <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ refundRouteLabel(afterSale.paymentMethod, 'merchant', t) }}
          </p>
          <div v-if="detail.refunds.length" class="border-t border-[var(--md-sys-color-outline-variant)] pt-3">
            <h3 class="mb-2 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('pages.afterSales.refunds.title') }}
            </h3>
            <AfterSaleRefundList :refunds="detail.refunds" />
          </div>
        </div>
      </div>

      <!-- 退货：寄往哪（同意那一刻的地址快照）、买家寄回的物流 -->
      <div
        v-if="afterSale.returnReceiverAddress || afterSale.returnTrackingNo"
        data-testid="merchant-after-sale-return"
        class="grid gap-4 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-lowest)] p-4 text-sm sm:grid-cols-2 sm:p-5"
      >
        <div v-if="afterSale.returnReceiverAddress" class="space-y-1">
          <h2 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
            {{ t('merchant.afterSales.returnTo.title') }}
          </h2>
          <p class="text-[var(--md-sys-color-on-surface)]">
            {{ afterSale.returnReceiverName }} {{ afterSale.returnReceiverPhone }}
          </p>
          <p class="break-words text-[var(--md-sys-color-on-surface)]">
            {{ afterSale.returnReceiverAddress }}
          </p>
          <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('merchant.afterSales.returnTo.hint') }}
          </p>
        </div>
        <div v-if="afterSale.returnTrackingNo" data-testid="merchant-after-sale-return-shipment" class="space-y-1">
          <h2 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
            {{ t('merchant.afterSales.returnShipment.title') }}
          </h2>
          <p class="text-[var(--md-sys-color-on-surface)]">
            <TrackingLink :carrier="afterSale.returnCarrier" :tracking-no="afterSale.returnTrackingNo" />
          </p>
          <p v-if="afterSale.returnShippedAt" class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('merchant.afterSales.returnShipment.shippedAt') }}
            <time :datetime="afterSale.returnShippedAt">{{ formatAfterSaleTime(afterSale.returnShippedAt, locale) }}</time>
          </p>
        </div>
      </div>

      <AfterSaleTimeline :events="detail.timeline" perspective="merchant" :hidden-notes="shownNotes" />
    </template>

    <ModalDialog
      :open="dialog === 'approve'"
      icon="i-lucide-circle-check"
      :title="t('merchant.afterSales.approve.title')"
      data-testid="merchant-after-sale-approve-dialog"
      @close="dialog = null"
    >
      <p class="ui-dialog-lead">
        {{ afterSale?.type === 'RETURN_AND_REFUND'
          ? t('merchant.afterSales.approve.returnAndRefund')
          : t('merchant.afterSales.approve.refundOnly', { refund: refundSummary }) }}
      </p>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="dialog = null">
          {{ t('common.cancel') }}
        </button>
        <button type="button" data-testid="merchant-after-sale-approve-confirm" :disabled="busy" class="ui-dialog-btn ui-dialog-btn--primary" @click="confirmApprove">
          {{ t('merchant.afterSales.approve.confirm') }}
        </button>
      </template>
    </ModalDialog>

    <ModalDialog
      :open="dialog === 'reject'"
      icon="i-lucide-circle-x"
      :title="t('merchant.afterSales.reject.title')"
      max-width="34rem"
      data-testid="merchant-after-sale-reject-dialog"
      @close="dialog = null"
    >
      <div class="ui-dialog-form">
        <p class="ui-dialog-lead">
          {{ t('merchant.afterSales.reject.hint') }}
        </p>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('merchant.afterSales.reject.note') }}</span>
          <label class="ui-dialog-field ui-dialog-field--textarea">
            <textarea
              v-model="rejectNote"
              rows="4"
              required
              data-testid="merchant-after-sale-reject-note"
              :placeholder="t('merchant.afterSales.reject.placeholder')"
              :maxlength="AFTER_SALE_TEXT_MAX_LENGTH"
              class="ui-dialog-field__input"
              :aria-label="t('merchant.afterSales.reject.note')"
            />
          </label>
          <p class="ui-dialog-field__hint m-0 text-right tabular-nums">
            {{ t('pages.afterSales.request.reasonCount', { count: rejectNote.trim().length, max: AFTER_SALE_TEXT_MAX_LENGTH }) }}
          </p>
        </div>

        <AfterSaleEvidenceUploader
          v-if="dialog === 'reject'"
          v-model="rejectEvidenceIds"
          :disabled="busy"
          :max="AFTER_SALE_MAX_EVIDENCE_IMAGES"
          :label="t('merchant.afterSales.reject.evidenceLabel')"
          :hint="t('merchant.afterSales.reject.evidenceHint', { max: AFTER_SALE_MAX_EVIDENCE_IMAGES, maxMb: 15 })"
          test-id-prefix="merchant-after-sale-reject-evidence"
          @uploading-change="rejectUploading = $event"
        />
      </div>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="dialog = null">
          {{ t('common.cancel') }}
        </button>
        <button type="button" data-testid="merchant-after-sale-reject-confirm" :disabled="!rejectReady || busy" class="ui-dialog-btn ui-dialog-btn--danger" @click="confirmReject">
          {{ t('merchant.afterSales.reject.confirm') }}
        </button>
      </template>
    </ModalDialog>

    <ModalDialog
      :open="dialog === 'receive'"
      icon="i-lucide-package-check"
      :title="t('merchant.afterSales.receive.title')"
      data-testid="merchant-after-sale-receive-dialog"
      @close="dialog = null"
    >
      <p class="ui-dialog-lead">
        {{ t('merchant.afterSales.receive.hint', { refund: refundSummary }) }}
      </p>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="dialog = null">
          {{ t('common.cancel') }}
        </button>
        <button type="button" data-testid="merchant-after-sale-receive-confirm" :disabled="busy" class="ui-dialog-btn ui-dialog-btn--primary" @click="confirmReceive">
          {{ t('merchant.afterSales.receive.confirm') }}
        </button>
      </template>
    </ModalDialog>
  </section>
</template>
