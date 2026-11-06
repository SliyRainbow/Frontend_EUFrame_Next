<script setup lang="ts">
/**
 * 商户入驻审核台：按状态分队列，逐条通过或驳回。
 *
 * 通过会开出商户并以申请人为店主（后端同一事务内完成），
 * 属于授权类操作，因此整个 /api/admin/commerce/** 限 ADMIN 而非 EDITOR。
 *
 * 驳回强制填理由：申请人拿不到理由就只能反复盲目重交，审核量反而更大。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRuntimeConfig } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import ModalDialog from '../../../components/ui/ModalDialog.vue'
import DataTable, { type AdminTableColumn } from '../../../components/admin/DataTable.vue'
import Pagination from '../../../components/admin/Pagination.vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useSeo } from '../../../composables/ui/useSeo'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { ApiError } from '../../../services/http'
import {
  approveMerchantApplication,
  fetchMerchantApplications,
  rejectMerchantApplication,
  type MerchantApplicationReviewItem
} from '../../../features/commerce/api/merchant-application-review'
import type { MerchantApplicationStatus } from '../../../features/commerce/model/merchant-application'

definePageMeta({ layout: 'admin', middleware: ['admin', 'administrator'] })

const { t } = useI18n()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
useSeo({ title: () => t('admin.merchantApplications.title'), robots: 'noindex,nofollow' })

const STATUS_FILTERS: MerchantApplicationStatus[] = ['PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN']
const PAGE_SIZE = 20

const status = ref<MerchantApplicationStatus>('PENDING')
const rows = ref<MerchantApplicationReviewItem[]>([])
const page = ref(1)
const totalPages = ref(0)
const totalElements = ref(0)
const pending = ref(false)
/** 正在处置的申请 id：只禁用那一行的按钮，不锁整张表。 */
const busyId = ref<string | null>(null)

const rejecting = ref<MerchantApplicationReviewItem | null>(null)
const rejectReason = ref('')
const { sessionKey } = useAuthSession()
const reads = useRequestScope(() => JSON.stringify([sessionKey.value, status.value, page.value]))
const writes = useRequestScope(sessionKey)
watch(sessionKey, () => {
  rows.value = []; totalPages.value = 0; totalElements.value = 0; page.value = 1
  pending.value = false; busyId.value = null; rejecting.value = null; rejectReason.value = ''
}, { flush: 'sync' })
function handleError(error: unknown) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}

const columns = computed<AdminTableColumn[]>(() => [
  { key: 'shopName', label: t('admin.merchantApplications.columns.shopName'), width: '14rem' },
  { key: 'intendedProducts', label: t('admin.merchantApplications.columns.intendedProducts') },
  { key: 'applicant', label: t('admin.merchantApplications.columns.applicant'), width: '8rem' },
  { key: 'review', label: t('admin.merchantApplications.columns.review'), width: '16rem' },
  { key: 'actions', label: t('admin.merchantApplications.columns.actions'), width: '12rem', align: 'right' }
])

/** Material Web 的输入事件取值；与站内其它表单页一致。 */
function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

async function load() {
  const request = reads.begin(true)
  pending.value = true
  try {
    const result = await fetchMerchantApplications(
      { status: status.value, page: page.value, size: PAGE_SIZE }, { apiBase, signal: request.signal })
    if (!request.current()) return
    rows.value = result.content
    totalPages.value = result.totalPages
    totalElements.value = result.totalElements
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

function switchStatus(next: MerchantApplicationStatus) {
  if (status.value === next) return
  status.value = next
  page.value = 1
  void load()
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
    // 处置后该行已离开当前队列，重拉而不是本地删：总数与分页都会变。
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

<template>
  <div data-testid="admin-merchant-applications-page">
    <PageHeader
      icon="i-lucide-store"
      :title="t('admin.merchantApplications.title')"
      :description="t('admin.merchantApplications.description')"
    />

    <div class="mt-4 flex flex-wrap gap-2">
      <md-filter-chip
        v-for="filter in STATUS_FILTERS"
        :key="filter"
        :data-testid="`admin-merchant-filter-${filter.toLowerCase()}`"
        :label="t(`admin.merchantApplications.status.${filter.toLowerCase()}`)"
        :selected="status === filter || undefined"
        @click="switchStatus(filter)"
      />
    </div>

    <DataTable
      class="mt-4"
      :columns="columns"
      :rows="rows"
      :loading="pending"
      :empty-text="t('admin.merchantApplications.empty')"
      :row-key="row => row.id"
    >
      <template #cell-shopName="{ row }">
        <span class="font-medium text-[var(--md-sys-color-on-surface)]">{{ row.shopName }}</span>
      </template>

      <template #cell-intendedProducts="{ row }">
        <p class="line-clamp-2 text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ row.intendedProducts }}
        </p>
      </template>

      <template #cell-applicant="{ row }">
        <span class="text-sm text-[var(--md-sys-color-on-surface-variant)]">UID {{ row.applicantUserId }}</span>
      </template>

      <template #cell-review="{ row }">
        <div v-if="row.reviewedAt" class="space-y-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
          <p>{{ t('admin.merchantApplications.reviewedBy', { uid: row.reviewerUserId ?? '-' }) }}</p>
          <p v-if="row.reviewNote" class="line-clamp-2">{{ row.reviewNote }}</p>
        </div>
        <span v-else class="text-sm text-[var(--md-sys-color-on-surface-variant)]">—</span>
      </template>

      <template #cell-actions="{ row }">
        <!-- 只有待审的能处置：终态再给按钮，点了也只会被后端拒绝 -->
        <div v-if="row.status === 'PENDING'" class="flex justify-end gap-2">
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
        </div>
        <span v-else class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t(`admin.merchantApplications.status.${row.status.toLowerCase()}`) }}
        </span>
      </template>
    </DataTable>

    <Pagination
      v-if="totalPages > 1"
      class="mt-4"
      :model-value="page"
      :total-pages="totalPages"
      :total-elements="totalElements"
      :disabled="pending"
      @update:model-value="changePage"
    />

    <ModalDialog
      :open="rejecting !== null"
      :title="t('admin.merchantApplications.rejectTitle')"
      @close="rejecting = null"
    >
      <p class="mb-3 text-sm text-[var(--md-sys-color-on-surface-variant)]">
        {{ t('admin.merchantApplications.rejectHint') }}
      </p>
      <md-outlined-text-field
        class="w-full"
        data-testid="admin-merchant-reject-reason"
        type="textarea"
        :rows="4"
        :label="t('admin.merchantApplications.rejectReason')"
        :value="rejectReason"
        required
        :maxlength="500"
        @input="rejectReason = valueFromEvent($event)"
      />
      <template #actions>
        <md-text-button @click="rejecting = null">{{ t('common.cancel') }}</md-text-button>
        <md-filled-button
          data-testid="admin-merchant-reject-confirm"
          :disabled="!rejectReason.trim() || busyId !== null || undefined"
          @click="confirmReject"
        >
          {{ t('admin.merchantApplications.reject') }}
        </md-filled-button>
      </template>
    </ModalDialog>
  </div>
</template>
