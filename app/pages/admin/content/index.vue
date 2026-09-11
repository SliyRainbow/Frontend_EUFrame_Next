<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import AdminListToolbar, { type AdminToolbarTab } from '../../../components/admin/AdminListToolbar.vue'
import DataTable, { type AdminTableColumn } from '../../../components/admin/DataTable.vue'
import Pagination from '../../../components/admin/Pagination.vue'
import ReviewWorkbench from '../../../components/admin/review/ReviewWorkbench.vue'
import { useAdminContent } from '../../../composables/admin/useAdminContent'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useSeo } from '../../../composables/ui/useSeo'
import { ApiError } from '../../../services/http'
import { ADMIN_CONTENT_STATUS, type AdminContentStatus, type AdminContentItem, type AdminReviewRevisionPayload } from '../../../services/admin/content'

definePageMeta({ layout: 'admin', middleware: ['admin'] })

const { t } = useI18n()
const list = useAdminContent()
const feedback = useFeedback()

useSeo({ title: () => t('admin.content.title'), robots: 'noindex,nofollow' })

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
  { key: 'author', label: t('admin.content.columns.author'), width: '11rem' },
  { key: 'status', label: t('admin.content.columns.status'), width: '7rem' },
  { key: 'createdAt', label: t('admin.content.columns.createdAt'), width: '11rem' },
  { key: 'actions', label: t('admin.content.columns.actions'), align: 'right', width: '9rem' }
]

const rejectingId = ref<string | null>(null)
const rejectReason = ref('')
const rejectReasonCode = ref('CONTENT_QUALITY')
const rejectInternalNote = ref<string | undefined>()
const reviewBusyId = ref<string | null>(null)
const workspaceDirection = ref<'forward' | 'back'>('forward')
const listScrollTop = ref(0)
const workspaceTransitionName = computed(() => `review-workspace-${workspaceDirection.value}`)

const activeFilterKey = computed(() => {
  if (list.status.value === ADMIN_CONTENT_STATUS.PUBLISHED) return 'published'
  if (list.status.value === ADMIN_CONTENT_STATUS.REJECTED) return 'rejected'
  if (list.status.value === ADMIN_CONTENT_STATUS.PENDING) return 'pending'
  return 'all'
})
const toolbarTabs = computed<AdminToolbarTab[]>(() =>
  filters.map(filter => ({ key: filter.key, label: t(`admin.content.filters.${filter.key}`) })))

function onFilterKey(key: string) {
  void setFilter(filters.find(filter => filter.key === key)?.value)
}

function onSearch(keyword: string) {
  void list.search(keyword).catch(handleError)
}

function statusKey(status: AdminContentStatus): 'pending' | 'published' | 'rejected' {
  if (status === ADMIN_CONTENT_STATUS.PUBLISHED) return 'published'
  if (status === ADMIN_CONTENT_STATUS.REJECTED) return 'rejected'
  return 'pending'
}

function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeStyle: 'short' }).format(date)
}

function handleError(error: unknown) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}

async function reload() { try { await list.load() } catch (error) { handleError(error) } }
async function setFilter(value: AdminContentStatus | undefined) { try { await list.setStatus(value) } catch (error) { handleError(error) } }
async function onPageChange(page: number) { try { await list.goToPage(page) } catch (error) { handleError(error) } }
function contentScroller(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-testid="app-content"]')
}

async function openReview(row: AdminContentItem) {
  workspaceDirection.value = 'forward'
  listScrollTop.value = contentScroller()?.scrollTop ?? 0
  try { await list.select(row.id) } catch (error) { workspaceDirection.value = 'back'; handleError(error) }
}

function closeReview() {
  workspaceDirection.value = 'back'
  list.detail.value = null
}

async function afterWorkspaceEnter() {
  await nextTick()
  const scroller = contentScroller()
  if (!scroller) return
  scroller.scrollTop = workspaceDirection.value === 'back' ? listScrollTop.value : 0
}
function valueFromEvent(event: Event): string { return (event.target as EventTarget & { value?: string }).value ?? '' }

async function approve(note?: string) {
  const detail = list.detail.value
  if (!detail) return
  reviewBusyId.value = detail.id
  try {
    await list.review(detail.id, { action: 'approve', version: detail.version, note })
    closeReview()
    feedback.success('稿件已通过审核')
  } catch (error) { handleError(error) } finally { reviewBusyId.value = null }
}

function openReject(note?: string, row?: AdminContentItem) {
  rejectingId.value = row?.id ?? list.detail.value?.id ?? null
  rejectReason.value = ''
  rejectInternalNote.value = note
}

function closeReject() {
  rejectingId.value = null
  rejectReason.value = ''
  rejectInternalNote.value = undefined
}

async function confirmReject() {
  const id = rejectingId.value
  const reason = rejectReason.value.trim()
  if (!id || !reason) { feedback.warning('请填写具体驳回原因'); return }
  reviewBusyId.value = id
  try {
    if (!list.detail.value || list.detail.value.id !== id) await list.select(id)
    const detail = list.detail.value
    if (!detail) return
    await list.review(id, { action: 'reject', version: detail.version, reasonCode: rejectReasonCode.value, reason, note: rejectInternalNote.value })
    closeReject()
    closeReview()
    feedback.success('稿件已驳回并记录原因')
  } catch (error) { handleError(error) } finally { reviewBusyId.value = null }
}

async function revise(payload: AdminReviewRevisionPayload) {
  const detail = list.detail.value
  if (!detail) return
  reviewBusyId.value = detail.id
  try {
    await list.revise(detail.id, payload)
    feedback.success('审核修订已保存，并写入审核历史')
  } catch (error) { handleError(error) } finally { reviewBusyId.value = null }
}

onMounted(() => { void reload() })
</script>

<!-- Material Web components use native named slots; Vue's deprecated slot-attribute rule only targets Vue components. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section data-testid="admin-content-page" class="space-y-5">
    <Transition :name="workspaceTransitionName" mode="out-in" @after-enter="afterWorkspaceEnter">
      <div v-if="!list.detail.value && !list.detailPending.value" key="review-list" class="review-workspace-pane space-y-5">
      <PageHeader icon="i-lucide-file-check" :title="t('admin.content.title')" description="审核投稿内容、关联媒体、作者历史与检查结果，并保留完整操作轨迹" />

      <AdminListToolbar
        :tabs="toolbarTabs"
        :active-key="activeFilterKey"
        :tabs-label="t('admin.content.filterLabel')"
        :count-label="t('admin.content.totalCount', { count: list.totalElements.value })"
        :pending="list.pending.value"
        searchable
        :search-value="list.keyword.value"
        :search-placeholder="t('admin.content.keywordPlaceholder')"
        test-id="admin-content-toolbar"
        @update:active-key="onFilterKey"
        @update:search-value="list.keyword.value = $event"
        @search="onSearch"
        @refresh="reload"
      />

      <DataTable class="review-list-table" :columns="columns" :rows="list.items.value" :loading="list.pending.value && !list.items.value.length" :empty-text="t('admin.common.empty')" :row-key="row => (row as AdminContentItem).id">
      <template #cell-title="{ row }"><div class="flex min-w-[320px] items-center gap-3 py-2"><div class="h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-800"><img v-if="(row as AdminContentItem).coverUrl" :src="(row as AdminContentItem).coverUrl!" alt="" class="size-full object-cover"><div v-else class="grid size-full place-items-center text-slate-400"><UIcon name="i-lucide-image-off" class="size-5" /></div></div><div class="min-w-0"><p class="line-clamp-1 font-bold text-slate-900 dark:text-white">{{ (row as AdminContentItem).title || '未命名稿件' }}</p><p class="mt-1 line-clamp-1 text-xs text-slate-500">{{ (row as AdminContentItem).summary || '作者未填写摘要' }}</p></div></div></template>
      <template #cell-type="{ row }"><span class="text-xs font-medium text-slate-500">{{ (row as AdminContentItem).type }}</span></template>
      <template #cell-author="{ row }"><div class="py-1"><p class="truncate text-sm font-semibold">{{ (row as AdminContentItem).authorNickname || (row as AdminContentItem).authorUsername }}</p><p class="truncate text-xs text-blue-600">@{{ (row as AdminContentItem).authorUsername }}</p></div></template>
      <template #cell-status="{ row }"><span :class="['review-status', `review-status--${statusKey((row as AdminContentItem).status)}`]"><i />{{ t(`admin.content.filters.${statusKey((row as AdminContentItem).status)}`) }}</span></template>
      <template #cell-createdAt="{ row }">{{ formatDate((row as AdminContentItem).createdAt) }}</template>
      <template #cell-actions="{ row }"><md-text-button trailing-icon :disabled="reviewBusyId === (row as AdminContentItem).id" @click="openReview(row as AdminContentItem)">{{ (row as AdminContentItem).status === ADMIN_CONTENT_STATUS.PENDING ? '审核' : '详情' }}<UIcon slot="icon" name="i-lucide-chevron-right" /></md-text-button></template>
      </DataTable>

      <Pagination :model-value="list.currentPage.value" :total-pages="list.totalPages.value" :total-elements="list.totalElements.value" :disabled="list.pending.value" @update:model-value="onPageChange" />
      </div>

      <div v-else key="review-detail" class="review-workspace-pane min-h-[calc(100dvh-8rem)] overflow-hidden rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface)]">
        <div v-if="list.detailPending.value" class="grid min-h-[calc(100dvh-8rem)] place-items-center text-[var(--md-sys-color-on-surface-variant)]"><div class="text-center"><md-circular-progress indeterminate /><p class="mt-3">正在加载审核上下文…</p></div></div>
        <ReviewWorkbench v-else-if="list.detail.value" class="h-[calc(100dvh-8rem)] min-h-[720px] w-full" :detail="list.detail.value" :busy="reviewBusyId !== null" @close="closeReview" @approve="approve" @reject="note => openReject(note)" @revise="revise" />
      </div>
    </Transition>

    <md-dialog v-if="rejectingId !== null" open aria-label="驳回稿件" @cancel="closeReject">
      <UIcon slot="icon" name="i-lucide-circle-x" />
      <span slot="headline">驳回稿件</span>
      <div slot="content" class="grid min-w-0 gap-5 pt-1 sm:min-w-[440px]">
        <p class="m-0 text-sm text-[var(--md-sys-color-on-surface-variant)]">原因会发送给作者，请给出明确、可执行的修改建议；内部备注不会对作者展示。</p>
        <md-outlined-select label="问题分类" :value="rejectReasonCode" menu-positioning="fixed" @change="rejectReasonCode = valueFromEvent($event)">
          <md-select-option value="CONTENT_QUALITY" headline="内容质量" />
          <md-select-option value="COPYRIGHT" headline="版权 / 搬运" />
          <md-select-option value="COMMUNITY_RULES" headline="社区规范" />
          <md-select-option value="MISSING_INFORMATION" headline="资料不完整" />
          <md-select-option value="MEDIA_QUALITY" headline="媒体质量" />
        </md-outlined-select>
        <md-outlined-text-field type="textarea" label="给作者的驳回原因" required :rows="4" :maxlength="500" :value="rejectReason" placeholder="指出具体问题、出现位置与修改要求" @input="rejectReason = valueFromEvent($event)" />
      </div>
      <div slot="actions">
        <md-text-button @click="closeReject">取消</md-text-button>
        <md-filled-button :disabled="reviewBusyId === rejectingId || !rejectReason.trim()" @click="confirmReject">确认驳回</md-filled-button>
      </div>
    </md-dialog>
  </section>
</template>

<style scoped>
.review-list-table { margin-top:-1px; }
.review-workspace-pane { transform-origin:center top; will-change:opacity,transform; }
.review-workspace-forward-enter-active,.review-workspace-back-enter-active { transition:opacity 320ms cubic-bezier(.05,.7,.1,1),transform 320ms cubic-bezier(.05,.7,.1,1); }
.review-workspace-forward-leave-active,.review-workspace-back-leave-active { transition:opacity 140ms cubic-bezier(.3,0,.8,.15),transform 140ms cubic-bezier(.3,0,.8,.15); }
.review-workspace-forward-enter-from { opacity:0; transform:translateX(28px) scale(.992); }
.review-workspace-forward-leave-to { opacity:0; transform:translateX(-14px) scale(.996); }
.review-workspace-back-enter-from { opacity:0; transform:translateX(-20px) scale(.996); }
.review-workspace-back-leave-to { opacity:0; transform:translateX(28px) scale(.992); }
.review-status { display:inline-flex; align-items:center; gap:7px; color:var(--md-sys-color-on-surface-variant); font-size:12px; font-weight:600; white-space:nowrap; }
.review-status i { width:7px; height:7px; border-radius:50%; background:var(--md-sys-color-outline); }
.review-status--pending i { background:#e18c00; }
.review-status--published i { background:#2e7d32; }
.review-status--rejected i { background:var(--md-sys-color-error); }
:deep(.review-list-table tbody td) { height:76px; }
:deep(.review-list-table tbody tr) { border-color:var(--md-sys-color-outline-variant); }
@media (prefers-reduced-motion:reduce) {
  .review-workspace-forward-enter-active,.review-workspace-back-enter-active,.review-workspace-forward-leave-active,.review-workspace-back-leave-active { transition:none; }
}
</style>
