<script setup lang="ts">
/**
 * 内容审核列表。
 *
 * 状态过滤通过顶部 chip 切换：undefined 看全部，0/1/2 看分类。
 * 待审操作内联在每行：通过直接调 review('approve')；驳回弹出原因输入再 review('reject')。
 *
 * 驳回原因 modal 用最小化的内联 dialog（v-if 切换），不拉 @nuxt/ui 的 Dialog 也能保证
 * 表单语义和键盘 Esc 关闭——审核场景对动效要求不高，避免大组件成本。
 */
import { computed, onMounted, ref } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import DataTable, { type AdminTableColumn } from '../../../components/admin/DataTable.vue'
import Pagination from '../../../components/admin/Pagination.vue'
import { useAdminContent } from '../../../composables/admin/useAdminContent'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useSeo } from '../../../composables/ui/useSeo'
import { ApiError } from '../../../services/http'
import { ADMIN_CONTENT_STATUS, type AdminContentStatus, type AdminContentItem } from '../../../services/admin/content'

definePageMeta({
  layout: 'admin',
  middleware: ['admin']
})

const { t } = useI18n()
const list = useAdminContent()
const feedback = useFeedback()

useSeo({
  title: () => t('admin.content.title'),
  robots: 'noindex,nofollow'
})

const filters: { key: 'all' | 'pending' | 'published' | 'rejected'; value: AdminContentStatus | undefined }[] = [
  { key: 'all', value: undefined },
  { key: 'pending', value: ADMIN_CONTENT_STATUS.PENDING },
  { key: 'published', value: ADMIN_CONTENT_STATUS.PUBLISHED },
  { key: 'rejected', value: ADMIN_CONTENT_STATUS.REJECTED }
]

const columns: AdminTableColumn[] = [
  { key: 'id', label: t('admin.content.columns.id'), width: '5rem' },
  { key: 'title', label: t('admin.content.columns.title') },
  { key: 'type', label: t('admin.content.columns.type'), width: '7rem' },
  { key: 'author', label: t('admin.content.columns.author'), width: '7rem' },
  { key: 'status', label: t('admin.content.columns.status'), width: '7rem' },
  { key: 'createdAt', label: t('admin.content.columns.createdAt'), width: '11rem' },
  { key: 'actions', label: t('admin.content.columns.actions'), align: 'right', width: '10rem' }
]

const rejectingId = ref<number | null>(null)
const rejectReason = ref('')
const reviewBusyId = ref<number | null>(null)

function statusKey(s: AdminContentStatus): 'pending' | 'published' | 'rejected' {
  if (s === ADMIN_CONTENT_STATUS.PUBLISHED) return 'published'
  if (s === ADMIN_CONTENT_STATUS.REJECTED) return 'rejected'
  return 'pending'
}

function statusBadgeClass(s: AdminContentStatus): string {
  switch (s) {
    case ADMIN_CONTENT_STATUS.PUBLISHED:
      return 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-300'
    case ADMIN_CONTENT_STATUS.REJECTED:
      return 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-300'
    default:
      return 'bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-300'
  }
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const ts = Date.parse(iso)
  if (!Number.isFinite(ts)) return iso
  const d = new Date(ts)
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const mi = String(d.getMinutes()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}`
}

function rowKey(row: AdminContentItem): number {
  return row.id
}

const activeFilterKey = computed(() => {
  const v = list.status.value
  if (v === ADMIN_CONTENT_STATUS.PUBLISHED) return 'published'
  if (v === ADMIN_CONTENT_STATUS.REJECTED) return 'rejected'
  if (v === ADMIN_CONTENT_STATUS.PENDING) return 'pending'
  return 'all'
})

function handleError(err: unknown) {
  if (err instanceof ApiError) err.silent = true
  feedback.error(err instanceof Error ? err : t('admin.common.operationFailed'))
}

async function reload() {
  try {
    await list.load()
  } catch (err) {
    handleError(err)
  }
}

async function setFilter(value: AdminContentStatus | undefined) {
  try {
    await list.setStatus(value)
  } catch (err) {
    handleError(err)
  }
}

async function onPageChange(p: number) {
  try {
    await list.goToPage(p)
  } catch (err) {
    handleError(err)
  }
}

async function approve(row: AdminContentItem) {
  if (!confirm(t('admin.content.review.confirmApprove'))) return
  reviewBusyId.value = row.id
  try {
    await list.review(row.id, { action: 'approve' })
    feedback.success(t('admin.common.operationSuccess'))
  } catch (err) {
    handleError(err)
  } finally {
    reviewBusyId.value = null
  }
}

function openReject(row: AdminContentItem) {
  rejectingId.value = row.id
  rejectReason.value = ''
}

function closeReject() {
  rejectingId.value = null
  rejectReason.value = ''
}

async function confirmReject() {
  if (rejectingId.value === null) return
  reviewBusyId.value = rejectingId.value
  const id = rejectingId.value
  const reason = rejectReason.value.trim()
  try {
    await list.review(id, { action: 'reject', reason: reason || undefined })
    closeReject()
    feedback.success(t('admin.common.operationSuccess'))
  } catch (err) {
    handleError(err)
  } finally {
    reviewBusyId.value = null
  }
}

onMounted(() => {
  void reload()
})
</script>

<template>
  <section data-testid="admin-content-page" class="space-y-5">
    <PageHeader
      icon="i-lucide-file-check"
      :title="t('admin.content.title')"
      :description="t('admin.content.subtitle')"
    >
      <template #actions>
        <button
          type="button"
          class="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          :disabled="list.pending.value"
          @click="reload"
        >
          <UIcon
            name="i-lucide-refresh-cw"
            :class="['size-3.5', list.pending.value ? 'animate-spin' : '']"
          />
          {{ t('admin.common.refresh') }}
        </button>
      </template>
    </PageHeader>

    <div class="flex flex-wrap items-center gap-2 rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <button
        v-for="f in filters"
        :key="f.key"
        type="button"
        :class="[
          'inline-flex h-8 items-center rounded-full px-3 text-xs font-semibold transition',
          activeFilterKey === f.key
            ? 'bg-blue-600 text-white'
            : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
        ]"
        :disabled="list.pending.value"
        @click="setFilter(f.value)"
      >
        {{ t(`admin.content.filters.${f.key}`) }}
      </button>
    </div>

    <DataTable
      :columns="columns"
      :rows="list.items.value"
      :loading="list.pending.value && !list.items.value.length"
      :empty-text="t('admin.common.empty')"
      :row-key="rowKey"
    >
      <template #cell-title="{ row }">
        <span class="line-clamp-2 font-semibold text-slate-800 dark:text-slate-100">
          {{ (row as AdminContentItem).title || '—' }}
        </span>
      </template>
      <template #cell-type="{ row }">
        <span class="font-mono text-xs text-slate-500 dark:text-slate-400">{{ (row as AdminContentItem).type || '—' }}</span>
      </template>
      <template #cell-author="{ row }">
        <span class="font-mono text-xs text-slate-500 dark:text-slate-400">#{{ (row as AdminContentItem).authorId ?? '—' }}</span>
      </template>
      <template #cell-status="{ row }">
        <span :class="['inline-flex h-6 items-center rounded-full px-2 text-xs font-semibold', statusBadgeClass((row as AdminContentItem).status)]">
          {{ t(`admin.content.filters.${statusKey((row as AdminContentItem).status)}`) }}
        </span>
      </template>
      <template #cell-createdAt="{ row }">
        {{ formatDate((row as AdminContentItem).createdAt) }}
      </template>
      <template #cell-actions="{ row }">
        <div class="inline-flex items-center justify-end gap-1.5">
          <button
            v-if="(row as AdminContentItem).status !== ADMIN_CONTENT_STATUS.PUBLISHED"
            type="button"
            class="inline-flex h-7 items-center rounded-md bg-emerald-600 px-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
            :disabled="reviewBusyId === (row as AdminContentItem).id"
            @click="approve(row as AdminContentItem)"
          >
            {{ t('admin.content.review.approve') }}
          </button>
          <button
            v-if="(row as AdminContentItem).status !== ADMIN_CONTENT_STATUS.REJECTED"
            type="button"
            class="inline-flex h-7 items-center rounded-md border border-rose-200 bg-white px-2 text-xs font-semibold text-rose-600 transition hover:bg-rose-50 disabled:opacity-50 dark:border-rose-900/50 dark:bg-slate-900 dark:text-rose-300 dark:hover:bg-rose-950/30"
            :disabled="reviewBusyId === (row as AdminContentItem).id"
            @click="openReject(row as AdminContentItem)"
          >
            {{ t('admin.content.review.reject') }}
          </button>
        </div>
      </template>
    </DataTable>

    <Pagination
      :model-value="list.currentPage.value"
      :total-pages="list.totalPages.value"
      :total-elements="list.totalElements.value"
      :disabled="list.pending.value"
      @update:model-value="onPageChange"
    />

    <!-- 驳回原因弹窗 -->
    <div
      v-if="rejectingId !== null"
      class="fixed inset-0 z-50 grid place-items-center bg-slate-900/40 px-4"
      role="dialog"
      aria-modal="true"
      @click.self="closeReject"
      @keydown.esc="closeReject"
    >
      <div class="w-full max-w-md rounded-xl bg-white p-5 shadow-2xl dark:bg-slate-900">
        <h3 class="mb-3 text-base font-bold text-slate-900 dark:text-slate-100">
          {{ t('admin.content.review.confirmTitle') }}
        </h3>
        <p class="mb-3 text-sm text-slate-500 dark:text-slate-400">
          {{ t('admin.content.review.confirmReject') }}
        </p>
        <textarea
          v-model="rejectReason"
          rows="3"
          maxlength="500"
          :placeholder="t('admin.content.review.reasonPlaceholder')"
          class="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
        />
        <div class="mt-4 flex justify-end gap-2">
          <button
            type="button"
            class="inline-flex h-9 items-center rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            @click="closeReject"
          >
            {{ t('admin.common.cancel') }}
          </button>
          <button
            type="button"
            class="inline-flex h-9 items-center rounded-md bg-rose-600 px-4 text-sm font-semibold text-white transition hover:bg-rose-500 disabled:opacity-60"
            :disabled="reviewBusyId === rejectingId"
            @click="confirmReject"
          >
            {{ t('admin.content.review.reject') }}
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
