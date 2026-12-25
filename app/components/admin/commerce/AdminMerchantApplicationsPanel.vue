<script setup lang="ts">
/**
 * 商户入驻审核面板：按状态分队列审阅入驻申请，批准后自动开通商户并授予店主身份。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import PageHeader from '../../ui/PageHeader.vue'
import AdminListToolbar, { type AdminToolbarTab } from '../AdminListToolbar.vue'
import StatusBadge from '../../ui/StatusBadge.vue'
import DataTable, { type AdminTableColumn } from '../DataTable.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import ModalDialog from '../../ui/ModalDialog.vue'
import PaginationBar from '../../shared/PaginationBar.vue'
import { useAdminNavBadges } from '../../../composables/admin/useAdminNavBadges'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { ApiError } from '../../../services/http'
import {
  approveMerchantApplication,
  fetchMerchantApplications,
  rejectMerchantApplication,
  type MerchantApplicationReviewItem
} from '../../../features/commerce/api/merchantApplicationReview'
import type { MerchantApplicationStatus } from '../../../features/commerce/model/merchantApplication'

const { t, locale } = useI18n()
const feedback = useFeedback()
const navBadges = useAdminNavBadges()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined

const STATUS_FILTERS: MerchantApplicationStatus[] = ['PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN']
const PAGE_SIZE = 20

const status = ref<MerchantApplicationStatus>('PENDING')
const rows = ref<MerchantApplicationReviewItem[]>([])
const page = ref(1)
const totalPages = ref(0)
const totalElements = ref(0)
const pending = ref(false)
const loadFailed = ref(false)
const busyId = ref<string | null>(null)

const rejecting = ref<MerchantApplicationReviewItem | null>(null)
const viewing = ref<MerchantApplicationReviewItem | null>(null)
const rejectReason = ref('')
const { sessionKey } = useAuthSession()
const reads = useRequestScope(() => JSON.stringify([sessionKey.value, status.value, page.value]))
const writes = useRequestScope(sessionKey)

watch(sessionKey, () => {
  rows.value = []; totalPages.value = 0; totalElements.value = 0; page.value = 1
  pending.value = false; loadFailed.value = false; busyId.value = null; rejecting.value = null; viewing.value = null; rejectReason.value = ''
}, { flush: 'sync' })

function handleError(error: unknown) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}

const columns = computed<AdminTableColumn[]>(() => [
  { key: 'shopName', label: t('admin.merchantApplications.columns.shopName'), width: '14rem' },
  { key: 'intendedProducts', label: t('admin.merchantApplications.columns.intendedProducts') },
  { key: 'applicant', label: t('admin.merchantApplications.columns.applicant'), width: '8.5rem' },
  { key: 'review', label: t('admin.merchantApplications.columns.review'), width: '15rem' },
  { key: 'actions', label: t('admin.merchantApplications.columns.actions'), width: '15.5rem', align: 'right' }
])

async function load() {
  const request = reads.begin(true)
  pending.value = true
  loadFailed.value = false
  try {
    const result = await fetchMerchantApplications(
      { status: status.value, page: page.value, size: PAGE_SIZE }, { apiBase, signal: request.signal })
    if (!request.current()) return
    rows.value = result.content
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

const statusTabs = computed<AdminToolbarTab[]>(() =>
  STATUS_FILTERS.map(filter => ({
    key: filter,
    label: t(`admin.merchantApplications.status.${filter.toLowerCase()}`),
    badge: filter === 'PENDING' ? navBadges.counts?.value?.merchantApplications : undefined
  }))
)

function switchStatus(next: string) {
  const resolved = next as MerchantApplicationStatus
  if (status.value === resolved) return
  status.value = resolved
  page.value = 1
  void load()
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime())
    ? iso
    : new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(d)
}

function changePage(next: number) {
  page.value = next
  void load()
}

async function approve(row: MerchantApplicationReviewItem) {
  if (busyId.value) return
  const request = writes.begin()
  busyId.value = row.id
  try {
    await approveMerchantApplication(row.id, '', { apiBase, signal: request.signal })
    if (!request.current()) return
    feedback.success(t('admin.merchantApplications.approved', { shop: row.shopName }))
    void navBadges.refresh?.()
    await load()
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) busyId.value = null
    request.finish()
  }
}

function openReject(row: MerchantApplicationReviewItem) {
  rejecting.value = row
  rejectReason.value = ''
}

async function confirmReject() {
  const target = rejecting.value
  if (!target || !rejectReason.value.trim() || busyId.value) return
  const request = writes.begin()
  busyId.value = target.id
  try {
    await rejectMerchantApplication(target.id, rejectReason.value.trim(), { apiBase, signal: request.signal })
    if (!request.current()) return
    feedback.success(t('admin.merchantApplications.rejected', { shop: target.shopName }))
    if (rejecting.value === target) rejecting.value = null
    void navBadges.refresh?.()
    await load()
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) busyId.value = null
    request.finish()
  }
}

onMounted(() => { void load() })
</script>

<!-- Material Web components expose native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <div data-testid="admin-merchant-applications-page" class="space-y-4 pb-8">
    <PageHeader
      icon="i-lucide-store"
      :title="t('admin.merchantApplications.title')"
      :description="t('admin.merchantApplications.description')"
    />

    <div class="admin-table-card">
      <AdminListToolbar
        test-id="admin-merchant-applications-toolbar"
        :tabs="statusTabs"
        :active-key="status"
        :tabs-label="t('admin.merchantApplications.title')"
        :pending="pending"
        @update:active-key="switchStatus"
      />

      <LoadErrorState
        v-if="loadFailed && !rows.length"
        compact
        :message="t('admin.common.operationFailed')"
        :pending="pending"
        @retry="load"
      />

      <DataTable
        v-else
        :columns="columns"
        :rows="rows"
        :loading="pending && !rows.length"
        :refreshing="pending && rows.length > 0"
        :empty-text="t('admin.merchantApplications.empty')"
        :row-key="row => row.id"
      >
        <template #cell-shopName="{ row }">
          <div class="space-y-1">
            <span class="block font-medium text-[var(--md-sys-color-on-surface)]">{{ row.shopName }}</span>
            <NuxtLink v-if="row.merchantId" :to="`/admin/commerce/merchants?id=${row.merchantId}`" class="admin-entity-chip">
              <UIcon name="i-lucide-store" class="size-3.5 shrink-0 opacity-75" />
              <span>{{ t('admin.merchants.shopId', { id: row.merchantId }) }}</span>
            </NuxtLink>
          </div>
        </template>

        <template #cell-intendedProducts="{ row }">
          <p class="line-clamp-2 text-sm text-[var(--md-sys-color-on-surface-variant)]">
            {{ row.intendedProducts }}
          </p>
        </template>

        <template #cell-applicant="{ row }">
          <NuxtLink :to="`/admin/users/${row.applicantUserId}`" class="admin-entity-chip">
            <UIcon name="i-lucide-user-round" class="size-3.5 shrink-0 opacity-75" />
            <span>UID {{ row.applicantUserId }}</span>
          </NuxtLink>
        </template>

        <template #cell-review="{ row }">
          <div v-if="row.reviewedAt" class="space-y-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
            <p>{{ t('admin.merchantApplications.reviewedBy', { uid: row.reviewerUserId ?? '-' }) }}</p>
            <p v-if="row.reviewNote" class="line-clamp-2">{{ row.reviewNote }}</p>
          </div>
          <span v-else class="text-sm text-[var(--md-sys-color-on-surface-variant)]">—</span>
        </template>

        <template #cell-actions="{ row }">
          <div class="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
            <md-text-button
              :data-testid="`admin-merchant-view-${row.id}`"
              @click="viewing = row"
            >
              {{ t('admin.products.detail.open') }}
            </md-text-button>
            <template v-if="row.status === 'PENDING'">
              <md-text-button
                :data-testid="`admin-merchant-reject-${row.id}`"
                :disabled="busyId !== null || undefined"
                @click="openReject(row)"
              >
                {{ t('admin.merchantApplications.reject') }}
              </md-text-button>
              <md-filled-button
                :data-testid="`admin-merchant-approve-${row.id}`"
                :disabled="busyId !== null || undefined"
                @click="approve(row)"
              >
                {{ t('admin.merchantApplications.approve') }}
              </md-filled-button>
            </template>
            <StatusBadge
              v-else
              :tone="row.status === 'APPROVED' ? 'success' : row.status === 'REJECTED' ? 'danger' : 'neutral'"
              :label="t(`admin.merchantApplications.status.${row.status.toLowerCase()}`)"
            />
          </div>
        </template>
      </DataTable>

      <PaginationBar
        v-if="totalPages > 1"
        :current="page"
        :total-pages="totalPages"
        :total-elements="totalElements"
        :disabled="pending"
        @change="changePage"
      />
    </div>

    <ModalDialog
      :open="viewing !== null"
      max-width="36rem"
      icon="i-lucide-store"
      :title="viewing?.shopName ?? t('admin.merchantApplications.title')"
      data-testid="admin-merchant-application-detail"
      @close="viewing = null"
    >
      <div v-if="viewing" class="space-y-4 text-sm">
        <div class="flex flex-wrap items-center gap-2">
          <StatusBadge
            :tone="viewing.status === 'APPROVED' ? 'success' : viewing.status === 'PENDING' ? 'warning' : viewing.status === 'REJECTED' ? 'danger' : 'neutral'"
            :label="t(`admin.merchantApplications.status.${viewing.status.toLowerCase()}`)"
          />
          <NuxtLink :to="`/admin/users/${viewing.applicantUserId}`" target="_blank" class="admin-entity-chip">
            <UIcon name="i-lucide-user-round" class="size-3.5 shrink-0 opacity-75" />
            <span>{{ t('admin.merchantApplications.columns.applicant') }}: UID {{ viewing.applicantUserId }}</span>
            <UIcon name="i-lucide-arrow-up-right" class="size-3 shrink-0 opacity-65" />
          </NuxtLink>
          <NuxtLink v-if="viewing.merchantId" :to="`/admin/commerce/merchants?id=${viewing.merchantId}`" class="admin-entity-chip">
            <UIcon name="i-lucide-store" class="size-3.5 shrink-0 opacity-75" />
            <span>{{ t('admin.merchants.shopId', { id: viewing.merchantId }) }}</span>
          </NuxtLink>
        </div>
        <div class="rounded-xl bg-[var(--md-sys-color-surface-container)] p-4">
          <p class="text-xs font-semibold text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.merchantApplications.columns.intendedProducts') }}</p>
          <p class="mt-1.5 whitespace-pre-line break-words leading-relaxed text-[var(--md-sys-color-on-surface)]">{{ viewing.intendedProducts }}</p>
        </div>
        <dl v-if="viewing.reviewedAt" class="grid gap-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          <dt class="font-semibold">{{ t('admin.merchantApplications.columns.review') }}</dt>
          <dd>{{ t('admin.merchantApplications.reviewedBy', { uid: viewing.reviewerUserId ?? '-' }) }} · {{ formatDate(viewing.reviewedAt) }}</dd>
          <dd v-if="viewing.reviewNote" class="whitespace-pre-line break-words text-[var(--md-sys-color-on-surface)]">{{ viewing.reviewNote }}</dd>
        </dl>
      </div>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="viewing = null">{{ t('admin.products.detail.close') }}</button>
      </template>
    </ModalDialog>

    <ModalDialog
      :open="rejecting !== null"
      icon="i-lucide-circle-x"
      :title="t('admin.merchantApplications.rejectTitle')"
      @close="rejecting = null"
    >
      <div class="ui-dialog-form">
        <p class="ui-dialog-lead">
          {{ t('admin.merchantApplications.rejectHint') }}
        </p>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('admin.merchantApplications.rejectReason') }}</span>
          <label class="ui-dialog-field ui-dialog-field--textarea">
            <textarea
              v-model="rejectReason"
              data-testid="admin-merchant-reject-reason"
              rows="4"
              :placeholder="t('admin.merchantApplications.rejectReason')"
              required
              maxlength="500"
              class="ui-dialog-field__input"
              :aria-label="t('admin.merchantApplications.rejectReason')"
            />
          </label>
        </div>
      </div>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="rejecting = null">{{ t('common.cancel') }}</button>
        <button
          type="button"
          class="ui-dialog-btn ui-dialog-btn--danger"
          data-testid="admin-merchant-reject-confirm"
          :disabled="!rejectReason.trim() || busyId !== null"
          @click="confirmReject"
        >
          {{ t('admin.merchantApplications.reject') }}
        </button>
      </template>
    </ModalDialog>
  </div>
</template>
