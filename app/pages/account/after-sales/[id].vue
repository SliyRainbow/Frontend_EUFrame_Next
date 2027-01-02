<script setup lang="ts">
import LoadErrorState from '../../../components/ui/LoadErrorState.vue'
/**
 * 售后详情（买家）：现在走到哪一步、在等谁、期限是什么时候；钱退多少、怎么退；
 * 要寄回的话寄到哪、寄出后填运单号；店主或平台怎么答复的；每一步谁做的；发起过的退款到了哪一步。
 *
 * 按钮该不该亮只看 model 的判定函数（buyerCanWithdraw / buyerCanEscalate / buyerCanShipReturn），
 * 后端仍是最终裁判：动作被 409 拒掉说明页面过时了，重拉一次，按钮跟着变。
 */
import { computed, defineAsyncComponent, onMounted, ref, watch } from 'vue'
import { definePageMeta, navigateTo, useI18n, useRoute, useRuntimeConfig } from '#imports'
import AfterSaleRefundList from '../../../components/commerce/AfterSaleRefundList.vue'
import AfterSaleTimeline from '../../../components/commerce/AfterSaleTimeline.vue'
import TrackingLink from '../../../components/commerce/TrackingLink.vue'
import ModalDialog from '../../../components/ui/ModalDialog.vue'
import { useCopyWithFeedback } from '../../../composables/ui/useCopyWithFeedback'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useMaterialWebGroups } from '../../../composables/ui/useMaterialWebGroups'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { useSeo } from '../../../composables/ui/useSeo'
import { ApiError } from '../../../services/http'
import {
  escalateAfterSale,
  fetchMyAfterSale,
  isAfterSaleConflict,
  shipAfterSaleReturn,
  withdrawAfterSale
} from '../../../features/commerce/api/afterSale'
import {
  AFTER_SALE_TEXT_MAX_LENGTH,
  buyerCanEscalate,
  buyerCanShipReturn,
  buyerCanWithdraw,
  MAX_AFTER_SALE_REQUESTS_PER_ORDER,
  RETURN_CARRIER_MAX_LENGTH,
  RETURN_TRACKING_NO_MAX_LENGTH,
  type AfterSaleDetail,
  type AfterSaleStatus
} from '../../../features/commerce/model/afterSale'
import {
  afterSaleDeadlineHint,
  afterSaleRefundValue,
  afterSaleStatusHint,
  afterSaleStatusLabel,
  formatAfterSaleTime,
  refundExplanation,
  refundValueLabel,
  resolutionAuthor
} from '../../../features/commerce/presentation/afterSale'
import { routeParamId } from '../../../utils/id'
import { textOf } from '../../../utils/controlValue'

definePageMeta({ middleware: 'auth' })

const AfterSaleEvidenceUploader = defineAsyncComponent(() => import('../../../components/commerce/AfterSaleEvidenceUploader.vue'))

const { t, locale } = useI18n()
useMaterialWebGroups(['outlined-button'])
const route = useRoute()
const feedback = useFeedback()
const { copyText } = useCopyWithFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
useSeo({ title: () => t('pages.afterSales.detailTitle'), robots: 'noindex,nofollow' })

const afterSaleId = computed(() => routeParamId(route.params.id))
const { sessionKey, isAuthenticated } = useAuthSession()
const identity = computed(() => JSON.stringify([sessionKey.value, afterSaleId.value]))
const reads = useRequestScope(identity)
const writes = useRequestScope(identity)
const detail = ref<AfterSaleDetail | null>(null)
const pending = ref(false)
const loadFailed = ref(false)
/** 正在提交的动作：撤回、申请介入、寄回共用一把锁，一次只做一件事。 */
const busy = ref(false)
/** 要二次确认的动作。 */
const confirming = ref<'withdraw' | 'escalate' | null>(null)
const rebuttalNote = ref('')
const escalateEvidenceIds = ref<string[]>([])
const escalateUploading = ref(false)
const shipForm = ref({ carrier: '', trackingNo: '' })
async function load() {
  const request = reads.begin(true)
  pending.value = true
  loadFailed.value = false
  try {
    const result = await fetchMyAfterSale(afterSaleId.value, { apiBase, signal: request.signal })
    if (!request.current()) return
    detail.value = result
  } catch (error) {
    // 页面自己画了重试块，不再弹全局提示
    if (error instanceof ApiError) error.silent = true
    if (!request.current()) return
    loadFailed.value = true
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

const afterSale = computed(() => detail.value?.afterSale ?? null)

function contactShop() {
  const current = afterSale.value
  if (!current?.merchantId || !current.orderId) return
  const query = new URLSearchParams({ shop: current.merchantId, order: current.orderId })
  void navigateTo(`/messages?${query}`)
}

/**
 * 做一步，然后整单重拉：状态、期限、时间线、退款记录都以服务端为准。
 * 失败时后端的说法由全局错误钩子提示；409 说明页面过时了，同样重拉。
 */
async function act(action: (signal: AbortSignal) => Promise<unknown>, doneKey: string, onDone?: () => void) {
  if (busy.value || !detail.value) return
  const request = writes.begin()
  busy.value = true
  try {
    await action(request.signal)
    if (!request.current()) return
    feedback.success(t(doneKey))
    confirming.value = null
    onDone?.()
    await load()
  } catch (error) {
    if (request.current() && isAfterSaleConflict(error)) {
      confirming.value = null
      void load()
    }
  } finally {
    if (request.current()) busy.value = false
    request.finish()
  }
}

function confirmWithdraw() {
  void act(signal => withdrawAfterSale(afterSaleId.value, { apiBase, signal }), 'pages.afterSales.withdraw.done')
}

const rebuttalLength = computed(() => rebuttalNote.value.trim().length)
const escalateReady = computed(() =>
  rebuttalLength.value <= AFTER_SALE_TEXT_MAX_LENGTH && !escalateUploading.value)

function confirmEscalate() {
  if (!escalateReady.value) return
  const trimmedNote = rebuttalNote.value.trim()
  const evidenceIds = escalateEvidenceIds.value
  const hasPayload = Boolean(trimmedNote) || evidenceIds.length > 0
  void act(
    signal => hasPayload
      ? escalateAfterSale(
          afterSaleId.value,
          {
            ...(trimmedNote ? { rebuttalNote: trimmedNote } : {}),
            ...(evidenceIds.length ? { evidenceAssetIds: evidenceIds } : {})
          },
          { apiBase, signal }
        )
      : escalateAfterSale(afterSaleId.value, { apiBase, signal }),
    'pages.afterSales.escalate.done',
    () => {
      rebuttalNote.value = ''
      escalateEvidenceIds.value = []
    }
  )
}

const shipFormReady = computed(() =>
  Boolean(shipForm.value.carrier.trim()) && Boolean(shipForm.value.trackingNo.trim()))

function submitShipReturn() {
  if (!shipFormReady.value) return
  const input = { carrier: shipForm.value.carrier.trim(), trackingNo: shipForm.value.trackingNo.trim() }
  void act(signal => shipAfterSaleReturn(afterSaleId.value, input, { apiBase, signal }), 'pages.afterSales.shipReturn.done',
    () => { shipForm.value = { carrier: '', trackingNo: '' } })
}

/** 寄件时要抄的三样：收件人、电话、地址，一次复制。 */
async function copyReturnAddress() {
  const sale = afterSale.value
  if (!sale?.returnReceiverAddress) return
  const text = [sale.returnReceiverName, sale.returnReceiverPhone, sale.returnReceiverAddress].filter(Boolean).join(' ')
  const request = writes.begin()
  try {
    await copyText(text, {
      successMessage: t('pages.afterSales.returnAddress.copied'),
      errorMessage: t('pages.afterSales.returnAddress.copyFailed'),
      isCurrent: () => request.current()
    })
  } finally { request.finish() }
}

/** 每个状态一个图标。写成 Record<AfterSaleStatus, …>：将来加状态漏了这里编译就会红。 */
const STATUS_ICONS: Record<AfterSaleStatus, string> = {
  REQUESTED: 'i-lucide-hourglass',
  REJECTED: 'i-lucide-circle-x',
  ESCALATED: 'i-lucide-scale',
  AWAITING_RETURN: 'i-lucide-package',
  RETURN_SHIPPED: 'i-lucide-truck',
  REFUNDING: 'i-lucide-wallet',
  REFUNDED: 'i-lucide-badge-check',
  WITHDRAWN: 'i-lucide-undo-2',
  CLOSED: 'i-lucide-circle-slash'
}

/** 已经结束的售后（撤回、关闭）：图标用中性色。 */
const settled = computed(() => afterSale.value?.status === 'WITHDRAWN' || afterSale.value?.status === 'CLOSED')

/**
 * 这一步的期限说明。被拒后申请介入的期限已过、系统还没来得及关单时，不再说「可在某时前申请」，
 * 而是说期限已过——这时 buyerCanEscalate 已经不给按钮了，说明要与按钮对得上。
 */
const deadlineText = computed(() => {
  const sale = afterSale.value
  if (!sale) return null
  if (sale.status === 'REJECTED' && !buyerCanEscalate(sale)) return t('pages.afterSales.escalationExpired')
  return afterSaleDeadlineHint(sale, 'buyer', locale.value, t)
})

const resolutionLabel = computed(() => {
  const actor = detail.value ? resolutionAuthor(detail.value) : null
  if (actor === 'MERCHANT') return t('pages.afterSales.resolution.merchant')
  if (actor === 'ADMIN') return t('pages.afterSales.resolution.admin')
  if (actor === 'SYSTEM') return t('pages.afterSales.resolution.system')
  return t('pages.afterSales.resolution.fallback')
})

const refundValue = computed(() => (afterSale.value ? afterSaleRefundValue(afterSale.value) : null))

/** 页面上已经单独摆出来的话：答复与寄回的运单号。时间线里不再各写一遍。 */
const shownNotes = computed(() => {
  const sale = afterSale.value
  if (!sale) return []
  const tracking = sale.returnCarrier && sale.returnTrackingNo ? `${sale.returnCarrier} ${sale.returnTrackingNo}` : null
  return [sale.resolutionNote, tracking]
})

watch(identity, () => {
  detail.value = null
  pending.value = loadFailed.value = busy.value = false
  confirming.value = null
  rebuttalNote.value = ''
  escalateEvidenceIds.value = []
  escalateUploading.value = false
  shipForm.value = { carrier: '', trackingNo: '' }
}, { flush: 'sync' })
watch(identity, () => { if (isAuthenticated.value) void load() })
onMounted(() => { void load() })
</script>

<template>
  <div data-testid="after-sale-detail-page" class="space-y-4 pb-4">
    <nav v-if="!afterSale" :aria-label="t('pages.afterSales.detailTitle')" class="ef-account-panel flex items-center justify-between gap-3 px-4 py-2.5 sm:px-5">
      <md-text-button data-testid="after-sale-detail-back" @click="navigateTo('/account/after-sales')">
        <span class="inline-flex items-center gap-1.5"><UIcon name="i-lucide-arrow-left" class="size-4" />{{ t('pages.afterSales.back') }}</span>
      </md-text-button>
      <span class="text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.afterSales.detailTitle') }}</span>
    </nav>

    <LoadErrorState v-if="loadFailed" data-testid="after-sale-detail-error" :message="t('pages.afterSales.loadFailed')" :pending="pending || undefined" retry-test-id="after-sale-detail-retry" @retry="load" />

    <div v-if="!afterSale && !loadFailed" data-testid="after-sale-detail-skeleton" class="space-y-4" aria-hidden="true">
      <div class="ef-shimmer h-36 w-full rounded-[var(--md-sys-shape-extra-large)]" />
      <div class="ef-shimmer h-64 w-full rounded-[var(--md-sys-shape-extra-large)]" />
    </div>

    <template v-if="detail && afterSale">
      <!-- 卡片一：顶部返回栏 + 状态与操作 + 店主/平台答复 + 寄回物流 -->
      <header class="ef-account-panel overflow-hidden">
        <nav :aria-label="t('pages.afterSales.detailTitle')" class="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-2 sm:px-5 dark:border-slate-800">
          <md-text-button data-testid="after-sale-detail-back" @click="navigateTo('/account/after-sales')">
            <span class="inline-flex items-center gap-1.5"><UIcon name="i-lucide-arrow-left" class="size-4" />{{ t('pages.afterSales.back') }}</span>
          </md-text-button>
          <span class="text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">{{ t('pages.afterSales.detailTitle') }}</span>
        </nav>

        <div class="flex flex-wrap items-center justify-between gap-4 p-5 sm:px-6">
          <div class="flex min-w-0 items-start gap-3.5 sm:gap-4">
            <div
              class="grid size-11 shrink-0 place-items-center rounded-2xl sm:size-12"
              :class="settled ? 'bg-[var(--ef-content-card-surface)] text-[var(--md-sys-color-on-surface-variant)]' : 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'"
            >
              <UIcon :name="STATUS_ICONS[afterSale.status]" class="size-5 sm:size-6" />
            </div>
            <div class="min-w-0">
              <h1 data-testid="after-sale-detail-status" class="text-lg font-bold tracking-tight text-[var(--md-sys-color-on-surface)] sm:text-xl">
                {{ afterSaleStatusLabel(afterSale.status, 'buyer', t) }}
              </h1>
              <p class="mt-1 text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)] sm:text-sm sm:leading-6">
                {{ afterSaleStatusHint(afterSale.status, 'buyer', t) }}
              </p>
              <p v-if="deadlineText" data-testid="after-sale-detail-deadline" class="mt-1 text-xs leading-5 text-amber-700 sm:text-sm sm:leading-6 dark:text-amber-300">
                {{ deadlineText }}
              </p>
            </div>
          </div>

          <div v-if="(afterSale.merchantId && afterSale.orderId) || buyerCanEscalate(afterSale) || buyerCanWithdraw(afterSale)" class="flex flex-wrap items-center gap-2">
            <md-outlined-button
              v-if="afterSale.merchantId && afterSale.orderId"
              data-testid="after-sale-detail-contact-shop"
              :disabled="busy || undefined"
              @click="contactShop"
            >
              <UIcon slot="icon" name="i-lucide-headset" class="size-4" />
              {{ t('shopContact.contactShop') }}
            </md-outlined-button>
            <md-filled-tonal-button
              v-if="buyerCanEscalate(afterSale)"
              data-testid="after-sale-detail-escalate"
              :disabled="busy || undefined"
              @click="confirming = 'escalate'"
            >
              {{ t('pages.afterSales.escalate.action') }}
            </md-filled-tonal-button>
            <md-text-button
              v-if="buyerCanWithdraw(afterSale)"
              data-testid="after-sale-detail-withdraw"
              :disabled="busy || undefined"
              @click="confirming = 'withdraw'"
            >
              {{ t('pages.afterSales.withdraw.action') }}
            </md-text-button>
          </div>
        </div>

        <!-- 店主拒绝的原因、平台的裁定理由或系统关闭的说明：紧跟在状态下面 -->
        <section
          v-if="afterSale.resolutionNote"
          data-testid="after-sale-detail-resolution"
          class="border-t border-slate-100 bg-[var(--ef-content-card-surface)]/45 px-5 py-3.5 sm:px-6 dark:border-slate-800"
        >
          <h2 class="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">
            {{ resolutionLabel }}
          </h2>
          <p class="mt-1 whitespace-pre-line break-words text-sm leading-6 text-[var(--md-sys-color-on-surface)]">
            {{ afterSale.resolutionNote }}
          </p>
        </section>

        <!-- 要寄回：寄到哪（可一键复制）+ 寄出后填运单号 -->
        <section
          v-if="buyerCanShipReturn(afterSale)"
          data-testid="after-sale-detail-ship-return"
          class="space-y-4 border-t border-slate-100 px-5 py-4 sm:px-6 dark:border-slate-800"
        >
          <div v-if="afterSale.returnReceiverAddress" data-testid="after-sale-detail-return-address" class="space-y-2 rounded-2xl bg-[var(--ef-content-card-surface)] p-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                {{ t('pages.afterSales.returnAddress.title') }}
              </h2>
              <md-text-button data-testid="after-sale-detail-copy-address" @click="copyReturnAddress">
                <span class="inline-flex items-center gap-1.5"><UIcon name="i-lucide-copy" class="size-4" />{{ t('pages.afterSales.returnAddress.copy') }}</span>
              </md-text-button>
            </div>
            <dl class="space-y-1 text-xs sm:text-sm">
              <div class="flex flex-wrap gap-2">
                <dt class="text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t('pages.afterSales.returnAddress.receiver') }}
                </dt>
                <dd class="text-[var(--md-sys-color-on-surface)]">
                  {{ afterSale.returnReceiverName }}
                </dd>
              </div>
              <div class="flex flex-wrap gap-2">
                <dt class="text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t('pages.afterSales.returnAddress.phone') }}
                </dt>
                <dd class="tabular-nums text-[var(--md-sys-color-on-surface)]">
                  {{ afterSale.returnReceiverPhone }}
                </dd>
              </div>
              <div class="flex flex-wrap gap-2">
                <dt class="text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t('pages.afterSales.returnAddress.address') }}
                </dt>
                <dd class="min-w-0 break-words text-[var(--md-sys-color-on-surface)]">
                  {{ afterSale.returnReceiverAddress }}
                </dd>
              </div>
            </dl>
            <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('pages.afterSales.returnAddress.hint') }}
            </p>
          </div>

          <form class="space-y-3" @submit.prevent="submitShipReturn">
            <h2 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
              {{ t('pages.afterSales.shipReturn.title') }}
            </h2>
            <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('pages.afterSales.shipReturn.hint') }}
            </p>
            <div class="grid gap-3 sm:grid-cols-2">
              <md-outlined-text-field
                class="w-full"
                data-testid="after-sale-detail-return-carrier"
                :label="t('pages.afterSales.shipReturn.carrier')"
                :value="shipForm.carrier"
                :maxlength="RETURN_CARRIER_MAX_LENGTH"
                required
                @input="shipForm.carrier = textOf($event)"
              />
              <md-outlined-text-field
                class="w-full"
                data-testid="after-sale-detail-return-tracking-no"
                :label="t('pages.afterSales.shipReturn.trackingNo')"
                :value="shipForm.trackingNo"
                :maxlength="RETURN_TRACKING_NO_MAX_LENGTH"
                required
                @input="shipForm.trackingNo = textOf($event)"
              />
            </div>
            <md-filled-button
              data-testid="after-sale-detail-return-submit"
              type="submit"
              :disabled="!shipFormReady || busy || undefined"
            >
              {{ t('pages.afterSales.shipReturn.submit') }}
            </md-filled-button>
          </form>
        </section>

        <!-- 已经寄回：运单号与寄往的地址 -->
        <section
          v-if="afterSale.returnTrackingNo"
          data-testid="after-sale-detail-return-shipment"
          class="border-t border-slate-100 px-5 py-3.5 sm:px-6 dark:border-slate-800"
        >
          <h2 class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
            {{ t('pages.afterSales.returnShipment.title') }}
          </h2>
          <dl class="mt-2 space-y-1 text-xs sm:text-sm">
            <div class="flex flex-wrap gap-2">
              <dt class="text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('pages.afterSales.returnShipment.tracking') }}
              </dt>
              <dd class="text-[var(--md-sys-color-on-surface)]">
                <TrackingLink :carrier="afterSale.returnCarrier" :tracking-no="afterSale.returnTrackingNo" />
              </dd>
            </div>
            <div v-if="afterSale.returnShippedAt" class="flex flex-wrap gap-2">
              <dt class="text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('pages.afterSales.returnShipment.shippedAt') }}
              </dt>
              <dd class="tabular-nums text-[var(--md-sys-color-on-surface)]">
                <time :datetime="afterSale.returnShippedAt">{{ formatAfterSaleTime(afterSale.returnShippedAt, locale) }}</time>
              </dd>
            </div>
            <div v-if="afterSale.returnReceiverAddress" class="flex flex-wrap gap-2">
              <dt class="text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('pages.afterSales.returnAddress.address') }}
              </dt>
              <dd class="min-w-0 break-words text-[var(--md-sys-color-on-surface)]">
                {{ afterSale.returnReceiverName }} {{ afterSale.returnReceiverPhone }} · {{ afterSale.returnReceiverAddress }}
              </dd>
            </div>
          </dl>
        </section>
      </header>

      <!-- 卡片二：退款金额与记录 + 双栏紧凑申请信息与售后进度 -->
      <div class="ef-account-panel overflow-hidden">
        <section
          data-testid="after-sale-detail-refund"
          class="border-b border-slate-100 bg-[var(--ef-content-card-surface)]/45 px-5 py-4 sm:px-6 dark:border-slate-800"
          aria-labelledby="after-sale-refund-heading"
        >
          <div class="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <h2 id="after-sale-refund-heading" class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                {{ t('pages.afterSales.refund.title') }}
              </h2>
              <p v-if="refundValue" data-testid="after-sale-detail-refund-route" class="mt-0.5 text-xs text-[var(--md-sys-color-on-surface-variant)] sm:text-sm">
                {{ refundExplanation(afterSale.paymentMethod, refundValue, t) }}
              </p>
            </div>
            <p v-if="refundValue" data-testid="after-sale-detail-refund-value" class="text-xl font-bold tabular-nums text-[var(--md-sys-color-primary)] sm:text-2xl">
              {{ refundValueLabel(refundValue, t) }}
            </p>
          </div>
          <div v-if="detail.refunds.length" class="mt-3.5 border-t border-slate-100 pt-3.5 dark:border-slate-800">
            <h3 class="mb-2.5 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('pages.afterSales.refunds.title') }}
            </h3>
            <AfterSaleRefundList :refunds="detail.refunds" />
          </div>
        </section>

        <div class="grid sm:grid-cols-2 sm:divide-x sm:divide-slate-100 dark:sm:divide-slate-800">
          <section
            data-testid="after-sale-detail-info"
            class="p-5 sm:px-6"
            aria-labelledby="after-sale-info-heading"
          >
            <h2 id="after-sale-info-heading" class="text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
              {{ t('pages.afterSales.info.title') }}
            </h2>
            <dl class="mt-3.5 space-y-2.5 text-xs sm:text-sm">
              <div class="flex items-center justify-between gap-3">
                <dt class="shrink-0 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t('pages.afterSales.info.type') }}
                </dt>
                <dd data-testid="after-sale-detail-type" class="text-[var(--md-sys-color-on-surface)]">
                  {{ t(`pages.afterSales.type.${afterSale.type.toLowerCase()}`) }}
                </dd>
              </div>
              <div class="flex items-start justify-between gap-3">
                <dt class="shrink-0 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t('pages.afterSales.info.reason') }}
                </dt>
                <dd data-testid="after-sale-detail-reason" class="whitespace-pre-line break-words text-right text-[var(--md-sys-color-on-surface)]">
                  {{ afterSale.reason }}
                </dd>
              </div>
              <div class="flex items-center justify-between gap-3">
                <dt class="shrink-0 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t('pages.afterSales.info.createdAt') }}
                </dt>
                <dd class="tabular-nums text-[var(--md-sys-color-on-surface)]">
                  <time :datetime="afterSale.createdAt">{{ formatAfterSaleTime(afterSale.createdAt, locale) }}</time>
                </dd>
              </div>
              <div class="flex items-center justify-between gap-3">
                <dt class="shrink-0 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t('pages.afterSales.info.order') }}
                </dt>
                <dd class="min-w-0">
                  <NuxtLink
                    :to="`/account/orders/${afterSale.orderId}`"
                    data-testid="after-sale-detail-order"
                    class="inline-flex items-center gap-1 break-all font-mono text-xs font-medium text-[var(--md-sys-color-primary)] no-underline transition hover:opacity-80"
                  >
                    <span>{{ afterSale.orderNo }}</span>
                    <UIcon name="i-lucide-chevron-right" class="size-3.5 shrink-0" />
                  </NuxtLink>
                </dd>
              </div>
              <div class="flex items-center justify-between gap-3">
                <dt class="shrink-0 text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t('pages.afterSales.info.shop') }}
                </dt>
                <dd class="text-[var(--md-sys-color-on-surface)]">
                  {{ afterSale.merchantName ?? t('pages.afterSales.unknownShop') }}
                </dd>
              </div>
            </dl>
          </section>

          <AfterSaleTimeline
            :events="detail.timeline"
            perspective="buyer"
            :hidden-notes="shownNotes"
            embedded
            class="border-t border-slate-100 dark:border-slate-800 sm:border-t-0"
          />
        </div>
      </div>
    </template>

    <ModalDialog
      :open="confirming === 'withdraw'"
      icon="i-lucide-undo-2"
      :title="t('pages.afterSales.withdraw.title')"
      max-width="24rem"
      data-testid="after-sale-withdraw-dialog"
      @close="confirming = null"
    >
      <p class="m-0 text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('pages.afterSales.withdraw.hint', { max: MAX_AFTER_SALE_REQUESTS_PER_ORDER }) }}
      </p>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="confirming = null">
          {{ t('common.cancel') }}
        </button>
        <button type="button" data-testid="after-sale-withdraw-confirm" :disabled="busy" class="ui-dialog-btn ui-dialog-btn--danger" @click="confirmWithdraw">
          {{ t('pages.afterSales.withdraw.confirm') }}
        </button>
      </template>
    </ModalDialog>

    <ModalDialog
      :open="confirming === 'escalate'"
      icon="i-lucide-scale"
      :title="t('pages.afterSales.escalate.title')"
      max-width="34rem"
      data-testid="after-sale-escalate-dialog"
      @close="confirming = null"
    >
      <div class="ui-dialog-form">
        <p class="m-0 text-sm leading-relaxed text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('pages.afterSales.escalate.hint') }}
        </p>

        <div class="ui-dialog-field-group">
          <div class="flex items-center justify-between gap-2">
            <label class="ui-dialog-field-label" for="after-sale-escalate-note">{{ t('pages.afterSales.escalate.noteLabel') }}</label>
            <span
              data-testid="after-sale-escalate-note-count"
              class="text-xs tabular-nums"
              :class="rebuttalLength > AFTER_SALE_TEXT_MAX_LENGTH ? 'text-[var(--md-sys-color-error)]' : 'text-[var(--md-sys-color-on-surface-variant)]'"
            >
              {{ t('pages.afterSales.request.reasonCount', { count: rebuttalLength, max: AFTER_SALE_TEXT_MAX_LENGTH }) }}
            </span>
          </div>
          <div class="ui-dialog-field ui-dialog-field--textarea">
            <textarea
              id="after-sale-escalate-note"
              rows="3"
              data-testid="after-sale-escalate-note"
              :placeholder="t('pages.afterSales.escalate.notePlaceholder')"
              :value="rebuttalNote"
              :maxlength="AFTER_SALE_TEXT_MAX_LENGTH"
              class="ui-dialog-field__input"
              @input="rebuttalNote = textOf($event)"
            />
          </div>
        </div>

        <AfterSaleEvidenceUploader
          v-if="confirming === 'escalate'"
          v-model="escalateEvidenceIds"
          :disabled="busy"
          :label="t('pages.afterSales.escalate.evidenceLabel')"
          :hint="t('pages.afterSales.escalate.evidenceHint', { max: 6, maxMb: 15 })"
          test-id-prefix="after-sale-escalate-evidence"
          @uploading-change="escalateUploading = $event"
        />
      </div>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="confirming = null">
          {{ t('common.cancel') }}
        </button>
        <button type="button" data-testid="after-sale-escalate-confirm" :disabled="busy || !escalateReady" class="ui-dialog-btn ui-dialog-btn--primary" @click="confirmEscalate">
          {{ t('pages.afterSales.escalate.confirm') }}
        </button>
      </template>
    </ModalDialog>
  </div>
</template>
