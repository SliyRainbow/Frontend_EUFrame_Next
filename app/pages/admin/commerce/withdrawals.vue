<script setup lang="ts">
/**
 * 平台提现认领与打款记录页面，状态和页码保存在 URL 中。
 *
 * 操作按提现状态及经办人权限展示，冲突后刷新列表；完整收款账户只由打款对话框持有。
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
import AdminWithdrawalPayoutDialog from '../../../components/admin/commerce/AdminWithdrawalPayoutDialog.vue'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { useSeo } from '../../../composables/ui/useSeo'
import { ApiError } from '../../../services/http'
import {
  fetchAdminWithdrawals,
  isWithdrawalStale,
  rejectWithdrawal
} from '../../../features/commerce/api/withdrawalAdmin'
import {
  WITHDRAWAL_REJECT_REASON_MAX_LENGTH,
  withdrawalAdminState,
  type AdminWithdrawal,
  type WithdrawalAdminState,
  type WithdrawalStatus
} from '../../../features/commerce/model/settlement'
import { formatOrderTime } from '../../../features/commerce/presentation/order'
import { formatMoneyAmount } from '../../../utils/amount'
import { routeParamId } from '../../../utils/id'

definePageMeta({ layout: 'admin', middleware: ['admin', 'administrator'] })

const PAGE = 'admin.withdrawals'
const PAGE_SIZE = 20

/** 排队中在最前（默认），其余按提现走的先后排。 */
const STATUSES: WithdrawalStatus[] = ['REQUESTED', 'PROCESSING', 'PAID', 'REJECTED', 'CANCELLED']
const DEFAULT_STATUS: WithdrawalStatus = 'REQUESTED'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const feedback = useFeedback()
const { currentUser, sessionKey } = useAuthSession()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
useSeo({ title: () => t(`${PAGE}.title`), robots: 'noindex,nofollow' })

function queryText(key: string): string {
  return routeParamId(route.query[key] as string | string[] | undefined)
}

function statusFromQuery(): WithdrawalStatus {
  const value = queryText('status').toUpperCase()
  return (STATUSES as string[]).includes(value) ? value as WithdrawalStatus : DEFAULT_STATUS
}

function pageFromQuery(): number {
  const value = queryText('page')
  return /^[1-9]\d{0,5}$/.test(value) ? Number(value) : 1
}

const status = ref<WithdrawalStatus>(statusFromQuery())
const rows = ref<AdminWithdrawal[]>([])
const page = ref(pageFromQuery())
const totalPages = ref(0)
const totalElements = ref(0)
const pending = ref(false)
const loadFailed = ref(false)
const busy = ref(false)

const currentAdminId = computed(() => currentUser.value?.id ?? null)

/** 打款弹窗打开的是哪一笔、从哪一步开始。完整账号不在这里，在弹窗自己的状态里。 */
const payingOut = ref<{ withdrawal: AdminWithdrawal, mode: 'start' | 'continue' } | null>(null)

/** 直接驳回一笔还在排队的提现（不必取账户）。 */
const rejecting = ref<AdminWithdrawal | null>(null)
const rejectReason = ref('')
const reads = useRequestScope(() => JSON.stringify([sessionKey.value, status.value]))
const writes = useRequestScope(() => JSON.stringify([sessionKey.value, rejecting.value?.id]))
watch(sessionKey, () => {
  rows.value = []
  payingOut.value = rejecting.value = null
  rejectReason.value = ''
  page.value = 1
  totalPages.value = totalElements.value = 0
  pending.value = loadFailed.value = busy.value = false
}, { flush: 'sync' })

const tabs = computed<AdminToolbarTab[]>(() => STATUSES.map((key) => ({
  key,
  label: t(`admin.commerce.withdrawalStatus.${key}`)
})))

/** 列随栏目变：排队中的还没有经办人与办结时间，办结的不再有操作——不摆一列列空格。 */
const columns = computed<AdminTableColumn[]>(() => {
  const current = status.value
  const list: AdminTableColumn[] = [
    { key: 'withdrawalNo', label: t(`${PAGE}.columns.withdrawalNo`), width: '12rem' },
    { key: 'merchant', label: t(`${PAGE}.columns.merchant`) },
    { key: 'amount', label: t(`${PAGE}.columns.amount`), width: '8rem', align: 'right' },
    { key: 'account', label: t(`${PAGE}.columns.account`), width: '13rem' },
    { key: 'requestedAt', label: t(`${PAGE}.columns.requestedAt`), width: '9.5rem' }
  ]
  if (current !== 'REQUESTED') list.push({ key: 'progress', label: t(`${PAGE}.columns.progress`), width: '11rem' })
  if (current !== 'REQUESTED' && current !== 'CANCELLED') {
    list.push({ key: 'handler', label: t(`${PAGE}.columns.handler`), width: '8rem' })
  }
  if (current === 'PAID') list.push({ key: 'outcome', label: t(`${PAGE}.columns.reference`), width: '13rem' })
  if (current === 'REJECTED') list.push({ key: 'outcome', label: t(`${PAGE}.columns.rejectReason`), width: '14rem' })
  if (current === 'REQUESTED' || current === 'PROCESSING') {
    list.push({ key: 'actions', label: t(`${PAGE}.columns.actions`), width: '13rem', align: 'right' })
  }
  return list
})

const rejectValid = computed(() => {
  const length = rejectReason.value.trim().length
  return length > 0 && length <= WITHDRAWAL_REJECT_REASON_MAX_LENGTH
})

function handleError(error: unknown) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}

/** 栏目与页码同步到地址栏；已经一致就不动。 */
function syncQuery() {
  const nextStatus = status.value === DEFAULT_STATUS ? undefined : status.value
  const nextPage = page.value > 1 ? String(page.value) : undefined
  if (queryText('status') === (nextStatus ?? '') && queryText('page') === (nextPage ?? '')) return
  void router.replace({ query: { ...route.query, status: nextStatus, page: nextPage } })
}

function fetchPage(target: WithdrawalStatus, pageNumber: number, signal: AbortSignal) {
  return fetchAdminWithdrawals({ status: target, page: pageNumber, size: PAGE_SIZE }, { apiBase, signal })
}

async function load(nextPage = page.value) {
  const current = status.value
  const request = reads.begin(true)
  pending.value = true
  loadFailed.value = false
  try {
    let target = nextPage
    let result = await fetchPage(current, target, request.signal)
    if (!request.current()) return
    // 处置完一笔它就离开了这一栏，最后一页可能空了：退回新的最后一页（整栏都空了就回第一页，地址栏跟着改）
    const lastPage = Math.max(1, result.totalPages)
    if (result.content.length === 0 && target > lastPage) {
      target = lastPage
      if (result.totalPages > 0) result = await fetchPage(current, target, request.signal)
    }
    // 加载途中换了栏就丢掉这份结果
    if (!request.current()) return
    rows.value = result.content
    page.value = target
    totalPages.value = result.totalPages
    totalElements.value = result.totalElements
    syncQuery()
  } catch (error) {
    if (!request.current()) return
    loadFailed.value = true
    handleError(error)
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

function switchStatus(next: string) {
  const value = next as WithdrawalStatus
  if (value === status.value) return
  status.value = value
  page.value = 1
  rows.value = []
  totalPages.value = 0
  totalElements.value = 0
  syncQuery()
  void load(1)
}

function asWithdrawal(row: unknown): AdminWithdrawal {
  return row as AdminWithdrawal
}

function stateOf(row: AdminWithdrawal): WithdrawalAdminState {
  return withdrawalAdminState(row, currentAdminId.value)
}

function openPayout(row: AdminWithdrawal) {
  const state = stateOf(row)
  if (state === 'start' || state === 'continue') payingOut.value = { withdrawal: row, mode: state }
}

function openReject(row: AdminWithdrawal) {
  rejecting.value = row
  rejectReason.value = ''
}

async function confirmReject() {
  const target = rejecting.value
  if (!target || !rejectValid.value || busy.value) return
  const request = writes.begin()
  busy.value = true
  try {
    const result = await rejectWithdrawal(target.id, rejectReason.value.trim(), { apiBase, signal: request.signal })
    if (!request.current()) return
    feedback.success(t(`${PAGE}.reject.done`, { withdrawalNo: result.withdrawalNo }))
    rejecting.value = null
    busy.value = false
    await load()
  } catch (error) {
    if (!request.current()) return
    handleError(error)
    // 店主刚撤回、别人先驳回或先认领了：这一笔已经不是排队中，关掉对话框、重拉
    if (isWithdrawalStale(error)) {
      rejecting.value = null
      busy.value = false
      void load()
    }
  } finally {
    if (request.current()) busy.value = false
    request.finish()
  }
}

function money(amount: string | null): string {
  return t('admin.commerce.money', { amount: formatMoneyAmount(amount) })
}

function time(iso: string | null): string {
  return formatOrderTime(iso, locale.value)
}

function merchantLabel(row: AdminWithdrawal): string {
  return row.merchantName ?? t('admin.commerce.unknownMerchant', { id: row.merchantId })
}

/** 经办人：认领或驳回它的管理员；是你自己的标出来，打款中那一栏一眼看得出哪些归你。 */
function handlerLabel(row: AdminWithdrawal): string {
  if (!row.handledBy) return t('admin.commerce.none')
  return row.handledBy === currentAdminId.value
    ? t(`${PAGE}.handlerSelf`, { id: row.handledBy })
    : t('admin.commerce.userId', { id: row.handledBy })
}

onMounted(() => { void load() })
</script>

<!-- Material Web components expose native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section data-testid="admin-withdrawals-page" class="space-y-4">
    <PageHeader icon="i-lucide-banknote" :title="t(`${PAGE}.title`)" :description="t(`${PAGE}.description`)" />

    <AdminListToolbar
      test-id="admin-withdrawals-toolbar"
      :tabs="tabs"
      :active-key="status"
      :tabs-label="t(`${PAGE}.tabsLabel`)"
      :count-label="t(`${PAGE}.totalCount`, { count: totalElements })"
      :pending="pending"
      @update:active-key="switchStatus"
      @refresh="load()"
    />

    <LoadErrorState
      v-if="loadFailed && !rows.length"
      compact
      :message="t('admin.common.operationFailed')"
      :pending="pending"
      @retry="load()"
    />

    <DataTable
      v-else
      :columns="columns"
      :rows="rows"
      :loading="pending && !rows.length"
      :refreshing="pending && rows.length > 0"
      :empty-text="t(`${PAGE}.empty.${status}`)"
      :row-key="row => row.id"
      data-testid="admin-withdrawals-table"
    >
      <template #cell-withdrawalNo="{ row }">
        <span class="font-mono text-xs">{{ asWithdrawal(row).withdrawalNo }}</span>
      </template>

      <template #cell-merchant="{ row }">
        <NuxtLink
          :to="`/admin/commerce/merchants?id=${asWithdrawal(row).merchantId}`"
          :data-testid="`admin-withdrawals-merchant-${asWithdrawal(row).id}`"
          class="admin-entity-chip"
        ><UIcon name="i-lucide-store" class="size-3.5 shrink-0 opacity-75" /><span class="truncate">{{ merchantLabel(asWithdrawal(row)) }}</span></NuxtLink>
      </template>

      <template #cell-amount="{ row }">
        <span class="text-sm font-medium tabular-nums">{{ money(asWithdrawal(row).amount) }}</span>
      </template>

      <template #cell-account="{ row }">
        <div class="min-w-0 space-y-0.5 text-xs">
          <p>
            {{ t(`admin.commerce.payoutMethod.${asWithdrawal(row).payoutMethod}`) }}
            · <span class="font-mono">{{ asWithdrawal(row).accountMask }}</span>
          </p>
          <p v-if="asWithdrawal(row).bankName" class="line-clamp-1 text-[var(--md-sys-color-on-surface-variant)]">
            {{ asWithdrawal(row).bankName }}
          </p>
        </div>
      </template>

      <template #cell-requestedAt="{ row }">
        <span class="text-xs">{{ time(asWithdrawal(row).requestedAt) }}</span>
      </template>

      <template #cell-progress="{ row }">
        <div class="space-y-0.5 text-xs">
          <p v-if="asWithdrawal(row).processingAt">
            {{ t(`${PAGE}.progress.processing`, { time: time(asWithdrawal(row).processingAt) }) }}
          </p>
          <p v-if="asWithdrawal(row).closedAt">
            {{ t(`${PAGE}.progress.${asWithdrawal(row).status}`, { time: time(asWithdrawal(row).closedAt) }) }}
          </p>
        </div>
      </template>

      <template #cell-handler="{ row }">
        <NuxtLink
          v-if="asWithdrawal(row).handledBy"
          :to="`/admin/users/${asWithdrawal(row).handledBy}`"
          :data-testid="`admin-withdrawals-handler-${asWithdrawal(row).id}`"
          class="admin-entity-chip"
        ><UIcon name="i-lucide-user-round" class="size-3.5 shrink-0 opacity-75" />{{ handlerLabel(asWithdrawal(row)) }}</NuxtLink>
        <span v-else class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.commerce.none') }}</span>
      </template>

      <template #cell-outcome="{ row }">
        <AdminCopyableText
          v-if="asWithdrawal(row).status === 'PAID'"
          :value="asWithdrawal(row).paymentReference"
          :label="t(`${PAGE}.columns.reference`)"
          :test-id="`admin-withdrawals-reference-${asWithdrawal(row).id}`"
        />
        <p
          v-else
          :data-testid="`admin-withdrawals-reject-reason-${asWithdrawal(row).id}`"
          class="line-clamp-3 whitespace-pre-line break-words text-xs text-[var(--md-sys-color-on-surface-variant)]"
        >
          {{ asWithdrawal(row).rejectReason ?? t('admin.commerce.none') }}
        </p>
      </template>

      <template #cell-actions="{ row }">
        <div v-if="stateOf(asWithdrawal(row)) === 'start'" class="flex flex-wrap items-center justify-end gap-0.5">
          <md-text-button
            class="danger-action"
            :data-testid="`admin-withdrawals-reject-${asWithdrawal(row).id}`"
            :disabled="busy || undefined"
            @click="openReject(asWithdrawal(row))"
          >
            {{ t(`${PAGE}.reject.action`) }}
          </md-text-button>
          <md-text-button
            :data-testid="`admin-withdrawals-start-${asWithdrawal(row).id}`"
            :disabled="busy || undefined"
            @click="openPayout(asWithdrawal(row))"
          >
            {{ t(`${PAGE}.start`) }}
          </md-text-button>
        </div>
        <md-text-button
          v-else-if="stateOf(asWithdrawal(row)) === 'continue'"
          :data-testid="`admin-withdrawals-continue-${asWithdrawal(row).id}`"
          :disabled="busy || undefined"
          @click="openPayout(asWithdrawal(row))"
        >
          {{ t(`${PAGE}.continue`) }}
        </md-text-button>
        <!-- 别人认领的：钱转没转只有经办人知道，这里只说是谁、什么时候开始的 -->
        <p
          v-else-if="stateOf(asWithdrawal(row)) === 'takenByOther'"
          :data-testid="`admin-withdrawals-taken-${asWithdrawal(row).id}`"
          class="text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]"
        >
          {{ t(`${PAGE}.takenByOther`, { id: asWithdrawal(row).handledBy ?? '?', time: time(asWithdrawal(row).processingAt) }) }}
        </p>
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

    <AdminWithdrawalPayoutDialog
      :withdrawal="payingOut?.withdrawal ?? null"
      :mode="payingOut?.mode ?? 'start'"
      @close="payingOut = null"
      @changed="load()"
    />

    <!-- 直接驳回排队中的提现：原因写给店主，钱回到可提现 -->
    <ModalDialog
      :open="rejecting !== null"
      max-width="34rem"
      icon="i-lucide-circle-x"
      :title="rejecting ? t(`${PAGE}.reject.title`, { withdrawalNo: rejecting.withdrawalNo }) : ''"
      data-testid="admin-withdrawals-reject-dialog"
      @close="rejecting = null"
    >
      <div v-if="rejecting" class="space-y-4 text-sm">
        <dl class="grid gap-x-4 gap-y-1.5 sm:grid-cols-[6rem_minmax(0,1fr)]">
          <dt class="text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.payout.fields.merchant`) }}</dt>
          <dd>{{ merchantLabel(rejecting) }}</dd>
          <dt class="text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.payout.fields.amount`) }}</dt>
          <dd class="tabular-nums">{{ money(rejecting.amount) }}</dd>
          <dt class="text-[var(--md-sys-color-on-surface-variant)]">{{ t(`${PAGE}.payout.fields.account`) }}</dt>
          <dd>
            {{ t(`admin.commerce.payoutMethod.${rejecting.payoutMethod}`) }} · <span class="font-mono">{{ rejecting.accountMask }}</span>
          </dd>
        </dl>
        <p
          data-testid="admin-withdrawals-reject-consequence"
          class="rounded-[var(--md-sys-shape-medium)] bg-[var(--md-custom-color-warning-container)] p-3 leading-6 text-[var(--md-custom-color-on-warning-container)]"
        >
          {{ t(`${PAGE}.reject.consequence`) }}
        </p>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t(`${PAGE}.reject.reason`) }}</span>
          <label class="ui-dialog-field ui-dialog-field--textarea">
            <textarea
              v-model="rejectReason"
              data-testid="admin-withdrawals-reject-reason"
              rows="3"
              required
              :maxlength="WITHDRAWAL_REJECT_REASON_MAX_LENGTH"
              :placeholder="t(`${PAGE}.reject.reason`)"
              class="ui-dialog-field__input"
            />
          </label>
          <p class="ui-dialog-field__hint m-0">{{ t(`${PAGE}.reject.reasonHint`, { max: WITHDRAWAL_REJECT_REASON_MAX_LENGTH }) }}</p>
        </div>
      </div>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="rejecting = null">{{ t('common.cancel') }}</button>
        <button
          type="button"
          class="ui-dialog-btn ui-dialog-btn--danger"
          data-testid="admin-withdrawals-reject-confirm"
          :disabled="!rejectValid || busy"
          @click="confirmReject"
        >
          {{ t(`${PAGE}.reject.confirm`) }}
        </button>
      </template>
    </ModalDialog>
  </section>
</template>

<style scoped>
.danger-action {
  --md-text-button-label-text-color: var(--md-sys-color-error);
  --md-text-button-hover-label-text-color: var(--md-sys-color-error);
  --md-text-button-pressed-label-text-color: var(--md-sys-color-error);
}

</style>
