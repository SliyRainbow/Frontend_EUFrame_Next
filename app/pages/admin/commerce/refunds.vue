<script setup lang="ts">
/**
 * 退款结果核对及未结清收款的退回管理。
 *
 * 结果不明时先核实通道流水，禁止直接重复退款；已确认失败或完成的记录按对应流程处理。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRoute, useRouter, useRuntimeConfig } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import LoadErrorState from '../../../components/ui/LoadErrorState.vue'
import ModalDialog from '../../../components/ui/ModalDialog.vue'
import AdminListToolbar, { type AdminToolbarTab } from '../../../components/admin/AdminListToolbar.vue'
import DataTable, { type AdminTableColumn } from '../../../components/admin/DataTable.vue'
import PaginationBar from '../../../components/shared/PaginationBar.vue'
import AdminCopyableText from '../../../components/admin/commerce/AdminCopyableText.vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { useSeo } from '../../../composables/ui/useSeo'
import { ApiError } from '../../../services/http'
import {
  fetchAdminRefunds,
  resolveRefund,
  returnUnappliedPayment
} from '../../../features/commerce/api/refundAdmin'
import { fetchRefundsDue } from '../../../features/commerce/api/orderAdmin'
import { REFUND_RESOLUTION_NOTE_MAX_LENGTH, type Refund } from '../../../features/commerce/model/afterSale'
import { refundConclusions, type RefundConclusion } from '../../../features/commerce/model/afterSaleAdmin'
import type { CashPayment } from '../../../features/commerce/model/orderAdmin'
import { formatOrderTime } from '../../../features/commerce/presentation/order'
import { formatMoneyAmount } from '../../../utils/amount'
import { routeParamId } from '../../../utils/id'

definePageMeta({ layout: 'admin', middleware: ['admin', 'administrator'] })

const PAGE = 'admin.refunds'
const PAGE_SIZE = 20

const TABS = ['unknown', 'failed', 'due'] as const
type Tab = typeof TABS[number]

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
useSeo({ title: () => t(`${PAGE}.title`), robots: 'noindex,nofollow' })

function tabFromQuery(): Tab {
  const value = routeParamId(route.query.tab as string | string[] | undefined)
  return (TABS as readonly string[]).includes(value) ? value as Tab : 'unknown'
}

const tab = ref<Tab>(tabFromQuery())
const refundRows = ref<Refund[]>([])
const dueRows = ref<CashPayment[]>([])
const page = ref(1)
const totalPages = ref(0)
const totalElements = ref(0)
const pending = ref(false)
const loadFailed = ref(false)
const busy = ref(false)

/** 记核对结论：哪一笔、记成什么、依据。结论不预选——误点一下就会把没退的钱记成已退。 */
const resolving = ref<Refund | null>(null)
const conclusion = ref<RefundConclusion | null>(null)
const resolutionNote = ref('')

/** 手动退回一笔没能入账的现金。 */
const returning = ref<CashPayment | null>(null)
const { sessionKey } = useAuthSession()
const reads = useRequestScope(() => JSON.stringify([sessionKey.value, tab.value]))
const writes = useRequestScope(() => JSON.stringify([sessionKey.value, resolving.value?.id, returning.value?.payNo]))
watch(sessionKey, () => {
  refundRows.value = []
  dueRows.value = []
  resolving.value = returning.value = null
  conclusion.value = null
  resolutionNote.value = ''
  page.value = 1
  totalPages.value = totalElements.value = 0
  pending.value = loadFailed.value = busy.value = false
}, { flush: 'sync' })

const tabs = computed<AdminToolbarTab[]>(() => TABS.map((key) => ({ key, label: t(`${PAGE}.tabs.${key}`) })))

const refundColumns = computed<AdminTableColumn[]>(() => [
  { key: 'refund', label: t(`${PAGE}.columns.refund`) },
  { key: 'order', label: t(`${PAGE}.columns.order`), width: '13rem' },
  { key: 'payment', label: t(`${PAGE}.columns.payment`), width: '16rem' },
  { key: 'reason', label: t(`${PAGE}.columns.reason`), width: '14rem' },
  { key: 'createdAt', label: t(`${PAGE}.columns.createdAt`), width: '9.5rem' },
  { key: 'actions', label: t(`${PAGE}.columns.actions`), width: '10rem', align: 'right' }
])

const dueColumns = computed<AdminTableColumn[]>(() => [
  { key: 'payNo', label: t(`${PAGE}.due.columns.payNo`) },
  { key: 'order', label: t(`${PAGE}.due.columns.order`), width: '9rem' },
  { key: 'amount', label: t(`${PAGE}.due.columns.amount`), width: '8rem', align: 'right' },
  { key: 'channelTradeNo', label: t(`${PAGE}.due.columns.channelTradeNo`), width: '16rem' },
  { key: 'paidAt', label: t(`${PAGE}.due.columns.paidAt`), width: '9.5rem' },
  { key: 'actions', label: t(`${PAGE}.due.columns.actions`), width: '7rem', align: 'right' }
])

const conclusions = computed<RefundConclusion[]>(() => (resolving.value ? refundConclusions(resolving.value) : []))
const resolutionValid = computed(() => {
  const length = resolutionNote.value.trim().length
  return conclusion.value !== null && conclusions.value.includes(conclusion.value)
    && length > 0 && length <= REFUND_RESOLUTION_NOTE_MAX_LENGTH
})

function handleError(error: unknown) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}

function fetchPage(pageNumber: number, signal: AbortSignal) {
  return tab.value === 'due'
    ? fetchRefundsDue({ page: pageNumber, size: PAGE_SIZE }, { apiBase, signal })
    : fetchAdminRefunds({ status: tab.value === 'unknown' ? 'UNKNOWN' : 'FAILED', page: pageNumber, size: PAGE_SIZE }, { apiBase, signal })
}

async function load(nextPage = page.value) {
  const current = tab.value
  const request = reads.begin(true)
  pending.value = true
  loadFailed.value = false
  try {
    let target = nextPage
    let result = await fetchPage(target, request.signal)
    if (!request.current()) return
    // 处置完一笔它就离开了这一栏，最后一页可能空了：退回新的最后一页
    if (result.content.length === 0 && result.totalPages > 0 && target > result.totalPages) {
      target = result.totalPages
      result = await fetchPage(target, request.signal)
    }
    // 加载途中换了栏就丢掉这份结果
    if (!request.current()) return
    if (current === 'due') dueRows.value = result.content as CashPayment[]
    else refundRows.value = result.content as Refund[]
    page.value = target
    totalPages.value = result.totalPages
    totalElements.value = result.totalElements
  } catch (error) {
    if (!request.current()) return
    loadFailed.value = true
    handleError(error)
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

function switchTab(next: string) {
  const value = next as Tab
  if (value === tab.value) return
  tab.value = value
  refundRows.value = []
  dueRows.value = []
  totalPages.value = 0
  totalElements.value = 0
  void router.replace({ query: { ...route.query, tab: value === 'unknown' ? undefined : value } })
  void load(1)
}

function money(amount: string | null): string {
  return t('admin.commerce.money', { amount: formatMoneyAmount(amount) })
}

function refundValue(refund: Refund): string {
  return refund.points !== null ? t('admin.commerce.points', { points: refund.points }) : money(refund.amount)
}

function time(iso: string | null): string {
  return formatOrderTime(iso, locale.value)
}

/** 没退成的「已退」专指已在通道后台手工退掉，与结果不明的「已退回」措辞不同。 */
function conclusionLabel(option: RefundConclusion): string {
  if (option === 'refunded' && resolving.value?.status === 'FAILED') return t(`${PAGE}.resolve.options.refundedManually`)
  return t(`${PAGE}.resolve.options.${option}`)
}

/** 选了结论之后会发生什么：售后退款与退回未入账的现金，后续各走各的路。 */
const conclusionConsequence = computed(() => {
  const target = resolving.value
  if (!target || !conclusion.value) return ''
  const source = target.afterSaleId ? 'afterSale' : 'unapplied'
  return t(`${PAGE}.resolve.consequence.${conclusion.value}.${source}`)
})

function openResolve(row: Refund) {
  resolving.value = row
  conclusion.value = null
  resolutionNote.value = ''
}

async function confirmResolve() {
  const target = resolving.value
  const chosen = conclusion.value
  if (!target || !chosen || !resolutionValid.value || busy.value) return
  const request = writes.begin()
  busy.value = true
  try {
    await resolveRefund(target.id, { refunded: chosen === 'refunded', note: resolutionNote.value.trim() }, { apiBase, signal: request.signal })
    if (!request.current()) return
    feedback.success(t(`${PAGE}.resolve.done.${chosen}.${target.afterSaleId ? 'afterSale' : 'unapplied'}`, { refundNo: target.refundNo }))
    resolving.value = null
    busy.value = false
    await load()
  } catch (error) {
    // 409 superseded（这笔钱后来又发起过退款）等：后端的说明直接提示，对话框留着
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) busy.value = false
    request.finish()
  }
}

async function confirmReturn() {
  const target = returning.value
  if (!target || busy.value) return
  const request = writes.begin()
  busy.value = true
  try {
    const refund = await returnUnappliedPayment(target.payNo, { apiBase, signal: request.signal })
    if (!request.current()) return
    // 现金退款当场就可能有结论：退成了、没退成（钱没动），或结果不明（要去核对）
    switch (refund.status) {
      case 'SUCCEEDED':
        feedback.success(t(`${PAGE}.due.returned.succeeded`, { amount: money(refund.amount) }))
        break
      case 'FAILED':
        feedback.warning(t(`${PAGE}.due.returned.failed`, { reason: refund.failureReason ?? t('admin.commerce.none') }))
        break
      case 'UNKNOWN':
        feedback.warning(t(`${PAGE}.due.returned.unknown`))
        break
      default:
        feedback.info(t(`${PAGE}.due.returned.processing`))
    }
    returning.value = null
    busy.value = false
    await load()
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) busy.value = false
    request.finish()
  }
}

onMounted(() => { void load(1) })
</script>

<!-- Material Web components expose native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section data-testid="admin-refunds-page" class="space-y-4">
    <PageHeader icon="i-lucide-hand-coins" :title="t(`${PAGE}.title`)" :description="t(`${PAGE}.description`)" />

    <AdminListToolbar
      test-id="admin-refunds-toolbar"
      :tabs="tabs"
      :active-key="tab"
      :tabs-label="t(`${PAGE}.tabsLabel`)"
      :count-label="t(`${PAGE}.totalCount`, { count: totalElements })"
      :pending="pending"
      @update:active-key="switchTab"
      @refresh="load()"
    />

    <!-- 每一栏先说清这里的钱处于什么状态、能做什么、不能做什么 -->
    <div
      role="note"
      :data-testid="`admin-refunds-banner-${tab}`"
      :class="[
        'flex gap-3 rounded-[var(--md-sys-shape-large)] p-4 text-sm leading-6',
        tab === 'unknown'
          ? 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]'
          : tab === 'failed'
            ? 'bg-[var(--md-custom-color-warning-container)] text-[var(--md-custom-color-on-warning-container)]'
            : 'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface)]'
      ]"
    >
      <UIcon :name="tab === 'due' ? 'i-lucide-info' : 'i-lucide-triangle-alert'" class="mt-0.5 size-5 shrink-0" />
      <div class="space-y-1">
        <p class="font-semibold">{{ t(`${PAGE}.banner.${tab}.title`) }}</p>
        <p>{{ t(`${PAGE}.banner.${tab}.body`) }}</p>
      </div>
    </div>

    <LoadErrorState
      v-if="loadFailed && (tab === 'due' ? !dueRows.length : !refundRows.length)"
      compact
      :message="t('admin.common.operationFailed')"
      :pending="pending"
      @retry="load()"
    />

    <DataTable
      v-else-if="tab !== 'due'"
      :columns="refundColumns"
      :rows="refundRows"
      :loading="pending && !refundRows.length"
      :refreshing="pending && refundRows.length > 0"
      :empty-text="t(`${PAGE}.empty.${tab}`)"
      :row-key="row => row.id"
      data-testid="admin-refunds-table"
    >
      <template #cell-refund="{ row }">
        <div class="min-w-0 space-y-0.5">
          <p class="font-mono text-xs">{{ (row as Refund).refundNo }}</p>
          <p class="text-sm font-medium tabular-nums">
            {{ refundValue(row as Refund) }}
            <span class="text-xs font-normal text-[var(--md-sys-color-on-surface-variant)]">
              · {{ t(`admin.commerce.paymentMethod.${(row as Refund).method}`) }}
            </span>
          </p>
        </div>
      </template>

      <template #cell-order="{ row }">
        <div class="min-w-0 space-y-1 text-xs">
          <NuxtLink
            :to="`/admin/commerce/orders/${(row as Refund).orderId}`"
            :data-testid="`admin-refunds-order-${(row as Refund).id}`"
            class="admin-code-link"
          >{{ (row as Refund).orderNo }}<UIcon name="i-lucide-arrow-up-right" class="size-3 shrink-0 opacity-60" /></NuxtLink>
          <p v-if="(row as Refund).afterSaleId">
            <NuxtLink
              :to="`/admin/commerce/after-sales?id=${(row as Refund).afterSaleId}`"
              class="admin-action-link admin-action-link--sm -ml-2.5"
            >
              {{ t(`${PAGE}.afterSaleLink`) }}
              <UIcon name="i-lucide-chevron-right" class="size-3.5" />
            </NuxtLink>
          </p>
          <p v-else class="text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.unappliedSource`) }}</p>
        </div>
      </template>

      <template #cell-payment="{ row }">
        <div class="min-w-0 space-y-0.5 text-xs">
          <p class="text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('admin.commerce.payNo') }} <span class="font-mono text-[var(--md-sys-color-on-surface)]">{{ (row as Refund).payNo ?? t('admin.commerce.none') }}</span>
          </p>
          <p class="flex flex-wrap items-center gap-x-1 text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('admin.commerce.channelTradeNo') }}
            <AdminCopyableText
              :value="(row as Refund).channelTradeNo"
              :label="t('admin.commerce.channelTradeNo')"
              :test-id="`admin-refunds-trade-no-${(row as Refund).id}`"
            />
          </p>
        </div>
      </template>

      <template #cell-reason="{ row }">
        <p class="line-clamp-3 break-words text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ (row as Refund).failureReason ?? t('admin.commerce.none') }}
        </p>
      </template>

      <template #cell-createdAt="{ row }">
        <span class="text-xs">{{ time((row as Refund).createdAt) }}</span>
      </template>

      <template #cell-actions="{ row }">
        <div class="flex flex-col items-end gap-0.5">
          <md-text-button
            :data-testid="`admin-refunds-resolve-${(row as Refund).id}`"
            :disabled="busy || undefined"
            @click="openResolve(row as Refund)"
          >
            {{ t(`${PAGE}.resolve.action`) }}
          </md-text-button>
          <!-- 没退成的：售后退款到售后里重新发起，没能入账的现金到「待退回的款项」里重新退回 -->
          <template v-if="(row as Refund).status === 'FAILED'">
            <NuxtLink
              v-if="(row as Refund).afterSaleId"
              :to="`/admin/commerce/after-sales?id=${(row as Refund).afterSaleId}`"
              :data-testid="`admin-refunds-retry-link-${(row as Refund).id}`"
              class="admin-action-link admin-action-link--sm"
            >
              {{ t(`${PAGE}.retryInAfterSale`) }}
              <UIcon name="i-lucide-chevron-right" class="size-3.5" />
            </NuxtLink>
            <md-text-button
              v-else
              :data-testid="`admin-refunds-to-due-${(row as Refund).id}`"
              @click="switchTab('due')"
            >
              {{ t(`${PAGE}.retryInDue`) }}
            </md-text-button>
          </template>
        </div>
      </template>
    </DataTable>

    <DataTable
      v-else
      :columns="dueColumns"
      :rows="dueRows"
      :loading="pending && !dueRows.length"
      :refreshing="pending && dueRows.length > 0"
      :empty-text="t(`${PAGE}.empty.due`)"
      :row-key="row => row.payNo"
      data-testid="admin-refunds-due-table"
    >
      <template #cell-payNo="{ row }">
        <span class="font-mono text-xs">{{ (row as CashPayment).payNo }}</span>
      </template>

      <template #cell-order="{ row }">
        <NuxtLink
          :to="`/admin/commerce/orders/${(row as CashPayment).orderId}`"
          class="admin-code-link"
        >{{ (row as CashPayment).orderNo ?? t(`${PAGE}.due.orderLink`, { id: (row as CashPayment).orderId }) }}<UIcon name="i-lucide-arrow-up-right" class="size-3 shrink-0 opacity-60" /></NuxtLink>
      </template>

      <template #cell-amount="{ row }">
        <span class="text-sm tabular-nums">{{ money((row as CashPayment).amount) }}</span>
      </template>

      <template #cell-channelTradeNo="{ row }">
        <AdminCopyableText
          :value="(row as CashPayment).channelTradeNo"
          :label="t('admin.commerce.channelTradeNo')"
          :test-id="`admin-refunds-due-trade-no-${(row as CashPayment).payNo}`"
        />
      </template>

      <template #cell-paidAt="{ row }">
        <span class="text-xs">{{ time((row as CashPayment).paidAt) }}</span>
      </template>

      <template #cell-actions="{ row }">
        <md-text-button
          :data-testid="`admin-refunds-return-${(row as CashPayment).payNo}`"
          :disabled="busy || undefined"
          @click="returning = row as CashPayment"
        >
          {{ t(`${PAGE}.due.return`) }}
        </md-text-button>
      </template>
    </DataTable>

    <PaginationBar
      v-if="totalPages > 1"
      :current="page"
      :total-pages="totalPages"
      :total-elements="totalElements"
      :disabled="pending"
      @change="load($event)"
    />

    <!-- 记下核对结论：先去通道后台按流水号查，再在这里落结论 -->
    <ModalDialog
      :open="resolving !== null"
      max-width="36rem"
      icon="i-lucide-file-search"
      :title="t(`${PAGE}.resolve.title`)"
      data-testid="admin-refunds-resolve-dialog"
      @close="resolving = null"
    >
      <div v-if="resolving" class="space-y-4 text-sm">
        <div
          data-testid="admin-refunds-resolve-warning"
          class="space-y-2 rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-error-container)] p-3 leading-6 text-[var(--md-sys-color-on-error-container)]"
        >
          <p class="font-semibold">{{ t(`${PAGE}.resolve.warningTitle`) }}</p>
          <p>{{ t(`${PAGE}.resolve.warning`) }}</p>
          <p class="flex flex-wrap items-center gap-x-1">
            {{ t('admin.commerce.channelTradeNo') }}
            <AdminCopyableText
              :value="resolving.channelTradeNo"
              :label="t('admin.commerce.channelTradeNo')"
              test-id="admin-refunds-resolve-trade-no"
            />
          </p>
        </div>

        <dl class="grid gap-x-4 gap-y-1.5 sm:grid-cols-[6rem_minmax(0,1fr)]">
          <dt class="text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.resolve.refundNo`) }}</dt>
          <dd class="font-mono text-xs">{{ resolving.refundNo }}</dd>
          <dt class="text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.resolve.order`) }}</dt>
          <dd class="font-mono text-xs">{{ resolving.orderNo }}</dd>
          <dt class="text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.resolve.value`) }}</dt>
          <dd class="tabular-nums">{{ refundValue(resolving) }}</dd>
          <dt class="text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.commerce.payNo') }}</dt>
          <dd class="font-mono text-xs">{{ resolving.payNo ?? t('admin.commerce.none') }}</dd>
          <dt class="text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.resolve.reason`) }}</dt>
          <dd class="break-words">{{ resolving.failureReason ?? t('admin.commerce.none') }}</dd>
        </dl>

        <div role="radiogroup" :aria-label="t(`${PAGE}.resolve.conclusion`)" class="space-y-1.5">
          <p class="font-medium">{{ t(`${PAGE}.resolve.conclusion`) }}</p>
          <label
            v-for="option in conclusions"
            :key="option"
            :data-testid="`admin-refunds-conclusion-${option}`"
            :class="[
              'flex cursor-pointer items-center gap-3 rounded-[var(--md-sys-shape-medium)] border px-3 py-2',
              conclusion === option
                ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-surface-container)]'
                : 'border-[var(--md-sys-color-outline-variant)]'
            ]"
          >
            <md-radio
              name="admin-refund-conclusion"
              :value="option"
              :checked="conclusion === option || undefined"
              @change="conclusion = option"
            />
            <span>{{ conclusionLabel(option) }}</span>
          </label>
          <p
            v-if="conclusionConsequence"
            data-testid="admin-refunds-resolve-consequence"
            class="text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]"
          >
            {{ conclusionConsequence }}
          </p>
        </div>

        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t(`${PAGE}.resolve.note`) }}</span>
          <label class="ui-dialog-field ui-dialog-field--textarea">
            <textarea
              v-model="resolutionNote"
              data-testid="admin-refunds-resolve-note"
              rows="3"
              required
              :maxlength="REFUND_RESOLUTION_NOTE_MAX_LENGTH"
              :placeholder="t(`${PAGE}.resolve.note`)"
              class="ui-dialog-field__input"
            />
          </label>
          <p class="ui-dialog-field__hint m-0">{{ t(`${PAGE}.resolve.noteHint`, { max: REFUND_RESOLUTION_NOTE_MAX_LENGTH }) }}</p>
        </div>
      </div>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="resolving = null">{{ t('common.cancel') }}</button>
        <button
          type="button"
          data-testid="admin-refunds-resolve-confirm"
          :disabled="!resolutionValid || busy"
          class="ui-dialog-btn ui-dialog-btn--primary"
          @click="confirmResolve"
        >
          {{ t(`${PAGE}.resolve.confirm`) }}
        </button>
      </template>
    </ModalDialog>

    <!-- 手动退回：二次确认，写明系统会自动退、手动只在自动失败且核对清楚之后用 -->
    <ModalDialog
      :open="returning !== null"
      max-width="34rem"
      icon="i-lucide-undo-2"
      :title="t(`${PAGE}.due.returnTitle`)"
      data-testid="admin-refunds-return-dialog"
      @close="returning = null"
    >
      <div v-if="returning" class="space-y-4 text-sm">
        <p
          data-testid="admin-refunds-return-warning"
          class="rounded-[var(--md-sys-shape-medium)] bg-[var(--md-custom-color-warning-container)] p-3 leading-6 text-[var(--md-custom-color-on-warning-container)]"
        >
          {{ t(`${PAGE}.due.returnWarning`) }}
        </p>
        <dl class="grid gap-x-4 gap-y-1.5 sm:grid-cols-[6rem_minmax(0,1fr)]">
          <dt class="text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.commerce.payNo') }}</dt>
          <dd class="font-mono text-xs">{{ returning.payNo }}</dd>
          <dt class="text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.due.columns.amount`) }}</dt>
          <dd class="tabular-nums">{{ money(returning.amount) }}</dd>
          <dt class="text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.commerce.channelTradeNo') }}</dt>
          <dd>
            <AdminCopyableText :value="returning.channelTradeNo" :label="t('admin.commerce.channelTradeNo')" />
          </dd>
          <dt class="text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.due.columns.paidAt`) }}</dt>
          <dd>{{ time(returning.paidAt) }}</dd>
        </dl>
      </div>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="returning = null">{{ t('common.cancel') }}</button>
        <button
          type="button"
          data-testid="admin-refunds-return-confirm"
          :disabled="busy"
          class="ui-dialog-btn ui-dialog-btn--primary"
          @click="confirmReturn"
        >
          {{ t(`${PAGE}.due.returnConfirm`) }}
        </button>
      </template>
    </ModalDialog>
  </section>
</template>
