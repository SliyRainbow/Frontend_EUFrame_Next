<script setup lang="ts">
/**
 * 提现打款台：店铺把结算所得申请提现，平台在系统外人工转账（支付宝 / 网银），在这里认领、登记或驳回。
 *
 * 同一笔钱不能打两次，所以有「打款中」：
 * - 排队中（默认）：店主还能撤回。「开始打款」先二次确认，确认后取出完整收款账号并认领这笔提现——
 *   此后店主不能撤回，只有你能登记打款或驳回；也可以不取账号直接驳回（原因写给店主，钱回到可提现）。
 * - 打款中：你认领的可以「继续打款」（再取一次账号，比如转账页关掉了）；别人认领的只写是谁、什么时候开始的，
 *   没有操作——钱转没转只有经办人知道。
 * - 已打款 / 已驳回 / 已撤回：只查看。
 *
 * 按钮只按 `withdrawalAdminState` 判；后端仍是最终裁判，撞上 409（别人先认领了、已经办结）或 404 就提示并重拉。
 * 完整账号只在打款弹窗自己的状态里，关掉即清空——这一页不经手，也不进地址栏、store、本地存储与日志。
 *
 * 当前栏与页码写在地址栏（`?status=&page=`）：刷新、转发链接都还在。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRoute, useRouter, useRuntimeConfig } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import ModalDialog from '../../../components/ui/ModalDialog.vue'
import AdminListToolbar, { type AdminToolbarTab } from '../../../components/admin/AdminListToolbar.vue'
import DataTable, { type AdminTableColumn } from '../../../components/admin/DataTable.vue'
import Pagination from '../../../components/admin/Pagination.vue'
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
} from '../../../features/commerce/api/withdrawal-admin'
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
  pending.value = busy.value = false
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
    if (request.current()) handleError(error)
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

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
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

    <DataTable
      :columns="columns"
      :rows="rows"
      :loading="pending"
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
          class="line-clamp-1 text-sm font-medium text-[var(--md-sys-color-primary)] hover:underline"
        >
          {{ merchantLabel(asWithdrawal(row)) }}
        </NuxtLink>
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
          class="text-xs text-[var(--md-sys-color-primary)] hover:underline"
        >
          {{ handlerLabel(asWithdrawal(row)) }}
        </NuxtLink>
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

    <Pagination
      v-if="totalPages > 1"
      :model-value="page"
      :total-pages="totalPages"
      :total-elements="totalElements"
      :disabled="pending"
      @update:model-value="load($event)"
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
          class="rounded-[var(--md-sys-shape-medium)] bg-amber-50 p-3 leading-6 text-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
        >
          {{ t(`${PAGE}.reject.consequence`) }}
        </p>
        <md-outlined-text-field
          class="w-full"
          data-testid="admin-withdrawals-reject-reason"
          type="textarea"
          :rows="3"
          :label="t(`${PAGE}.reject.reason`)"
          :supporting-text="t(`${PAGE}.reject.reasonHint`, { max: WITHDRAWAL_REJECT_REASON_MAX_LENGTH })"
          required
          :maxlength="WITHDRAWAL_REJECT_REASON_MAX_LENGTH"
          :value="rejectReason"
          @input="rejectReason = valueFromEvent($event)"
        />
      </div>
      <template #actions>
        <md-text-button @click="rejecting = null">{{ t('common.cancel') }}</md-text-button>
        <md-filled-button
          class="withdrawals-danger"
          data-testid="admin-withdrawals-reject-confirm"
          :disabled="!rejectValid || busy || undefined"
          @click="confirmReject"
        >
          {{ t(`${PAGE}.reject.confirm`) }}
        </md-filled-button>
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
.withdrawals-danger {
  --md-filled-button-container-color: var(--md-sys-color-error);
  --md-filled-button-label-text-color: var(--md-sys-color-on-error);
}
</style>
