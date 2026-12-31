<script setup lang="ts">
import EmptyState from '../../../components/ui/EmptyState.vue'
import LoadErrorState from '../../../components/ui/LoadErrorState.vue'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { definePageMeta, useI18n, useRouter, useRuntimeConfig } from '#imports'
import PaginationBar from '../../../components/shared/PaginationBar.vue'
import CreatorMobileTabs from '../../../components/creator/CreatorMobileTabs.vue'
import CreatorWorkCover from '../../../components/creator/CreatorWorkCover.vue'
import SearchField from '../../../components/ui/SearchField.vue'
import UMdSelect from '../../../components/ui/UMdSelect.vue'
import ModalDialog from '../../../components/ui/ModalDialog.vue'
import { useCreatorWorks } from '../../../composables/content/useCreatorWorks'
import { deleteContentArticle } from '../../../features/content/api/authoring'
import { resolveArticleDetailRoute, resolveCreatorEditRoute } from '../../../features/content/presentation/articleDetailRoute'
import { CONTENT_TYPE_ICONS } from '../../../features/content/presentation/typeIcons'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useSeo } from '../../../composables/ui/useSeo'
import { formatBusinessTimestamp } from '../../../utils/dateTime'
import {
  CREATOR_CONTENT_TYPES,
  CREATOR_WORKS_BATCH_LIMIT,
  CREATOR_WORKS_KEYWORD_MAX_LENGTH,
  CREATOR_WORK_STATUSES,
  type CreatorContentType,
  type CreatorRevisionStatus,
  type CreatorWorkBatchResult,
  type CreatorWorkItem,
  type CreatorWorksSort,
  type CreatorWorkStatus
} from '../../../features/content/api/creatorDashboard'

definePageMeta({ layout: 'default', layoutProps: { mode: 'creator' }, middleware: 'auth' })

type BulkActionKind = 'delete' | 'archive' | 'draft'

const { t, locale, n } = useI18n()
const router = useRouter()
const config = useRuntimeConfig()
const feedback = useFeedback()
const works = useCreatorWorks()
const deleting = ref<CreatorWorkItem | null>(null)
const deletePending = ref(false)
const searchInput = ref('')
const bulkAction = ref<BulkActionKind | null>(null)
let searchTimer: ReturnType<typeof setTimeout> | null = null

useSeo({ title: () => t('creator.works.seoTitle'), robots: 'noindex,nofollow' })

const typeOptions = computed(() => [
  { value: '', label: t('creator.works.filters.allTypes') },
  ...CREATOR_CONTENT_TYPES.map(value => ({ value, label: t(`creator.types.${value}.label`) }))
])
const statusOptions = computed(() => [
  { value: '', label: t('creator.works.filters.allStatuses') },
  ...CREATOR_WORK_STATUSES.map(value => ({ value, label: t(`creator.status.${value}`) }))
])
const sortOptions = computed(() => [
  { value: 'UPDATED', label: t('creator.works.sort.UPDATED') },
  { value: 'VIEWS', label: t('creator.works.sort.VIEWS') },
  { value: 'LIKES', label: t('creator.works.sort.LIKES') }
])

const activeType = computed(() => works.type.value ?? '')
const activeStatus = computed(() => works.status.value ?? '')
const bulkBusy = computed(() => works.pending.value || works.batchPending.value)

const bulkDialogMeta = computed(() => {
  const count = works.selectedCount.value
  if (bulkAction.value === 'archive') {
    return {
      icon: 'i-lucide-archive',
      title: t('creator.works.bulk.dialog.archiveTitle'),
      message: t('creator.works.bulk.dialog.archiveMessage', { count }),
      confirm: t('creator.works.bulk.dialog.archiveConfirm'),
      danger: false
    }
  }
  if (bulkAction.value === 'draft') {
    return {
      icon: 'i-lucide-file-pen-line',
      title: t('creator.works.bulk.dialog.draftTitle'),
      message: t('creator.works.bulk.dialog.draftMessage', { count }),
      confirm: t('creator.works.bulk.dialog.draftConfirm'),
      danger: false
    }
  }
  return {
    icon: 'i-lucide-trash-2',
    title: t('creator.works.bulk.dialog.deleteTitle'),
    message: t('creator.works.bulk.dialog.deleteMessage', { count }),
    confirm: t('creator.works.bulk.dialog.deleteConfirm', { count }),
    danger: true
  }
})

function statusClass(status: CreatorWorkStatus): string {
  if (status === 'PUBLISHED') return 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300'
  if (status === 'REJECTED') return 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]'
  if (status === 'IN_REVIEW') return 'bg-[var(--md-custom-color-warning-container)] text-[var(--md-custom-color-on-warning-container)]'
  return 'bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]'
}

function revisionClass(status: CreatorRevisionStatus): string {
  if (status === 'REJECTED') return 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]'
  if (status === 'IN_REVIEW') return 'bg-[var(--md-custom-color-warning-container)] text-[var(--md-custom-color-on-warning-container)]'
  return 'bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)]'
}

/** 任何状态都能改：已发布的作品改的是修订稿，线上版本不受影响 */
function editWork(item: CreatorWorkItem) {
  const target = resolveCreatorEditRoute(item)
  if (target) void router.push(target)
}

/** 读者能看到的作品才有作品页 */
function viewRoute(item: CreatorWorkItem): string | null {
  return item.status === 'PUBLISHED' ? resolveArticleDetailRoute(item.type, item.id) : null
}

function openPrimaryWork(item: CreatorWorkItem) {
  const detail = viewRoute(item)
  if (detail) {
    void router.push(detail)
    return
  }
  editWork(item)
}

function clearSearchTimer() {
  if (searchTimer !== null) {
    clearTimeout(searchTimer)
    searchTimer = null
  }
}

async function applyKeyword(raw: string) {
  clearSearchTimer()
  const normalized = raw.trim().slice(0, CREATOR_WORKS_KEYWORD_MAX_LENGTH)
  if (normalized === works.keyword.value) return
  try { await works.setKeyword(normalized) } catch { /* visible page error */ }
}

function onSearchInput(value: string) {
  searchInput.value = value
  clearSearchTimer()
  searchTimer = setTimeout(() => {
    void applyKeyword(value)
  }, 300)
}

function onSearchSubmit(value: string) {
  searchInput.value = value
  void applyKeyword(value)
}

function formatFailureSummary(result: CreatorWorkBatchResult): string {
  return result.failed
    .slice(0, 3)
    .map(item => t('creator.works.bulk.result.failureReasonItem', { id: item.id, reason: item.reason }))
    .join('; ')
}

function reportBulkResult(action: BulkActionKind, result: CreatorWorkBatchResult) {
  const succeeded = result.succeeded.length
  const failed = result.failed.length
  if (failed === 0) {
    const key = action === 'delete'
      ? 'creator.works.bulk.result.deleteSucceeded'
      : action === 'archive'
        ? 'creator.works.bulk.result.archiveSucceeded'
        : 'creator.works.bulk.result.draftSucceeded'
    feedback.success(t(key, { succeeded }))
    return
  }
  const description = formatFailureSummary(result)
  if (succeeded > 0) {
    feedback.warning({
      title: t('creator.works.bulk.result.partialTitle', { succeeded, failed }),
      description
    })
    return
  }
  feedback.error({
    title: t('creator.works.bulk.result.allFailedTitle', { failed }),
    description
  })
}

async function confirmBulkAction() {
  const action = bulkAction.value
  if (!action || works.batchPending.value) return
  try {
    const result = action === 'delete'
      ? await works.batchDeleteSelected()
      : await works.batchUpdateSelectedStatus(action === 'archive' ? 'ARCHIVED' : 'DRAFT')
    bulkAction.value = null
    reportBulkResult(action, result)
  } catch (error) {
    feedback.error(error instanceof Error ? error : undefined)
  }
}

function closeBulkDialog() {
  if (!works.batchPending.value) bulkAction.value = null
}

async function confirmDelete() {
  const item = deleting.value
  if (!item || deletePending.value) return
  deletePending.value = true
  try {
    await deleteContentArticle(item.id, item.version, { apiBase: config.public.apiBase as string | undefined })
    deleting.value = null
    feedback.success(t('creator.works.deleteDialog.deleted', { title: item.title }))
    await reload()
  } catch (error) {
    feedback.error(error instanceof Error ? error : undefined)
  } finally {
    deletePending.value = false
  }
}

async function reload() {
  try { await works.load() } catch { /* visible page error */ }
}

async function changeType(value: string) {
  try { await works.setType(value ? value as CreatorContentType : undefined) } catch { /* visible page error */ }
}

async function changeStatus(value: string) {
  try { await works.setStatus(value ? value as CreatorWorkStatus : undefined) } catch { /* visible page error */ }
}

async function changeSort(value: string) {
  try { await works.setSort(value as CreatorWorksSort) } catch { /* visible page error */ }
}

async function goToPage(page: number) {
  try { await works.goToPage(page) } catch { /* visible page error */ }
}

onMounted(() => { void reload() })
onBeforeUnmount(() => { clearSearchTimer() })
</script>

<template>
  <div data-testid="creator-works-page" class="mx-auto w-full max-w-[80rem] space-y-5 pb-4 text-[var(--md-sys-color-on-surface)]">
    <CreatorMobileTabs />

    <header class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--md-sys-color-outline-variant)]/60 pb-4">
      <div class="flex min-w-0 items-center gap-3">
        <span class="grid size-11 shrink-0 place-items-center rounded-xl bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]">
          <UIcon name="i-lucide-folder-kanban" class="size-5" />
        </span>
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <h1 class="text-xl font-bold leading-7">
              {{ t('creator.works.title') }}
            </h1>
            <span
              v-if="works.page.value"
              class="inline-flex h-5 items-center rounded-full bg-[var(--md-sys-color-secondary-container)] px-2 text-xs font-semibold tabular-nums text-[var(--md-sys-color-on-secondary-container)]"
            >
              {{ n(works.totalElements.value) }}
            </span>
          </div>
          <p class="mt-0.5 text-sm text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('creator.works.description') }}
          </p>
        </div>
      </div>

      <button
        type="button"
        data-testid="creator-works-new"
        class="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-[var(--md-sys-color-primary)] px-4 text-sm font-semibold text-[var(--md-sys-color-on-primary)] transition-opacity hover:opacity-90"
        @click="router.push('/creator/new')"
      >
        <UIcon name="i-lucide-plus" class="size-4" />
        {{ t('creator.actions.new') }}
      </button>
    </header>

    <section
      data-testid="creator-works-filters"
      class="grid gap-3 rounded-2xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-lowest)] p-3.5 sm:grid-cols-2 lg:grid-cols-4"
    >
      <SearchField
        :model-value="searchInput"
        :placeholder="t('creator.works.filters.searchPlaceholder')"
        :aria-label="t('creator.works.filters.searchPlaceholder')"
        :maxlength="CREATOR_WORKS_KEYWORD_MAX_LENGTH"
        :disabled="works.batchPending.value"
        test-id="creator-works-search"
        class="!max-w-none"
        @update:model-value="onSearchInput"
        @search="onSearchSubmit"
      />
      <UMdSelect
        size="md"
        :model-value="activeType"
        :options="typeOptions"
        :label="t('creator.works.filters.type')"
        :disabled="bulkBusy"
        test-id="creator-works-type"
        @update:model-value="changeType"
      />
      <UMdSelect
        size="md"
        :model-value="activeStatus"
        :options="statusOptions"
        :label="t('creator.works.filters.status')"
        :disabled="bulkBusy"
        test-id="creator-works-status"
        @update:model-value="changeStatus"
      />
      <UMdSelect
        size="md"
        :model-value="works.sort.value"
        :options="sortOptions"
        :label="t('creator.works.filters.sort')"
        :disabled="bulkBusy"
        test-id="creator-works-sort"
        @update:model-value="changeSort"
      />
    </section>

    <div v-if="works.pending.value && !works.page.value" data-testid="creator-works-loading" class="space-y-2.5">
      <div v-for="index in 5" :key="index" class="ef-shimmer h-20 rounded-2xl" />
    </div>

    <LoadErrorState v-else-if="works.error.value && !works.page.value" data-testid="creator-works-error" :pending="works.pending.value" :message="t('creator.works.loadFailed')" @retry="reload" />

    <template v-else-if="works.page.value">
      <LoadErrorState
        v-if="works.error.value"
        compact
        data-testid="creator-works-inline-error"
        :pending="works.pending.value"
        :message="t('creator.works.loadFailed')"
        @retry="reload"
      />

      <section
        v-if="works.items.value.length"
        data-testid="creator-works-list"
        class="divide-y divide-[var(--md-sys-color-outline-variant)]/50 overflow-hidden rounded-2xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-lowest)]"
      >
        <div class="flex flex-wrap items-center justify-between gap-2 bg-[var(--md-sys-color-surface-container-low)]/60 px-4 py-2.5 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          <label class="inline-flex cursor-pointer items-center gap-2.5 font-medium text-[var(--md-sys-color-on-surface)]">
            <md-checkbox
              data-testid="creator-works-select-all"
              :checked="works.allSelected.value"
              :indeterminate="works.indeterminate.value"
              :disabled="bulkBusy || undefined"
              :aria-label="t('creator.works.bulk.selectAllPage')"
              @change="works.toggleSelectAll()"
            />
            <span>{{ t('creator.works.bulk.selectAllPage') }}</span>
          </label>
          <span class="tabular-nums">
            {{ works.selectedCount.value > 0
              ? t('creator.works.bulk.selectedCount', { count: works.selectedCount.value })
              : t('creator.works.bulk.limitHint', { max: CREATOR_WORKS_BATCH_LIMIT }) }}
          </span>
        </div>

        <article
          v-for="item in works.items.value"
          :key="item.id"
          :data-testid="`creator-work-${item.id}`"
          class="group flex flex-col gap-3.5 px-4 py-3.5 transition-colors hover:bg-[var(--md-sys-color-surface-container-low)]/75 lg:flex-row lg:items-center lg:justify-between lg:gap-5"
        >
          <div class="flex min-w-0 flex-1 items-center gap-3.5">
            <md-checkbox
              :data-testid="`creator-work-select-${item.id}`"
              class="shrink-0"
              :checked="works.isSelected(item.id)"
              :disabled="bulkBusy || (!works.isSelected(item.id) && works.selectedCount.value >= CREATOR_WORKS_BATCH_LIMIT) || undefined"
              :aria-label="t('creator.works.bulk.selectItem', { title: item.title })"
              @change="works.toggleSelection(item.id)"
            />

            <button
              type="button"
              class="shrink-0 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-sys-color-primary)]"
              :aria-label="item.title"
              @click="openPrimaryWork(item)"
            >
              <CreatorWorkCover :cover-url="item.coverUrl" :type="item.type" size="md" show-type-badge :test-id="`creator-work-cover-${item.id}`" />
            </button>

            <div class="min-w-0 flex-1 space-y-1">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="inline-flex h-5 items-center gap-1 rounded-md bg-[var(--md-sys-color-surface-container-high)] px-2 text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
                  <UIcon :name="CONTENT_TYPE_ICONS[item.type]" class="size-3 text-[var(--md-sys-color-primary)]" />
                  {{ t(`creator.types.${item.type}.label`) }}
                </span>
                <span :class="['inline-flex h-5 items-center rounded-full px-2 text-[11px] font-semibold', statusClass(item.status)]">
                  {{ t(`creator.status.${item.status}`) }}
                </span>
                <span
                  v-if="item.revisionStatus"
                  :data-testid="`creator-work-revision-${item.id}`"
                  :class="['inline-flex h-5 items-center rounded-full px-2 text-[11px] font-semibold', revisionClass(item.revisionStatus)]"
                >
                  {{ t(`creator.revisionStatus.${item.revisionStatus}`) }}
                </span>
              </div>

              <button
                type="button"
                class="block max-w-full truncate text-left text-sm font-semibold leading-5 text-[var(--md-sys-color-on-surface)] transition-colors hover:text-[var(--md-sys-color-primary)] sm:text-base"
                @click="openPrimaryWork(item)"
              >
                {{ item.title }}
              </button>

              <p class="line-clamp-1 text-xs leading-4 text-[var(--md-sys-color-on-surface-variant)]">
                {{ item.summary || t('creator.list.noSummary') }}
              </p>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--md-sys-color-outline-variant)]/40 pt-2.5 lg:shrink-0 lg:justify-end lg:gap-5 lg:border-t-0 lg:pt-0">
            <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              <span class="inline-flex items-center gap-1 tabular-nums" :title="t('creator.metrics.views')">
                <UIcon name="i-lucide-eye" class="size-3.5 opacity-75" />
                {{ n(item.views) }}
              </span>
              <span class="inline-flex items-center gap-1 tabular-nums" :title="t('creator.metrics.likes')">
                <UIcon name="i-lucide-thumbs-up" class="size-3.5 opacity-75" />
                {{ n(item.likes) }}
              </span>
              <span class="inline-flex items-center gap-1 tabular-nums" :title="t('creator.metrics.comments')">
                <UIcon name="i-lucide-message-square" class="size-3.5 opacity-75" />
                {{ n(item.comments) }}
              </span>
              <span class="inline-flex items-center gap-1 text-[var(--md-sys-color-on-surface-variant)]/85" :title="t('creator.works.columns.updated')">
                <UIcon name="i-lucide-clock" class="size-3.5 opacity-70" />
                {{ formatBusinessTimestamp(item.updatedAt, { locale, preset: 'shortMonthDate', emptyFallback: '', invalidFallback: 'raw' }) }}
              </span>
            </div>

            <div class="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                :data-testid="`creator-work-edit-${item.id}`"
                class="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-secondary-container)] px-3.5 text-xs font-semibold text-[var(--md-sys-color-on-secondary-container)] transition-opacity hover:opacity-90"
                @click="editWork(item)"
              >
                <UIcon name="i-lucide-pencil" class="size-3.5" />
                {{ t('creator.works.actions.edit') }}
              </button>
              <NuxtLink
                v-if="viewRoute(item)"
                :to="viewRoute(item) || ''"
                :data-testid="`creator-work-view-${item.id}`"
                class="grid size-9 place-items-center rounded-full text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:bg-[var(--md-sys-color-surface-container-high)] hover:text-[var(--md-sys-color-on-surface)]"
                :title="t('creator.works.actions.view')"
                :aria-label="t('creator.works.actions.view')"
              >
                <UIcon name="i-lucide-eye" class="size-4" />
              </NuxtLink>
              <span v-else :title="t('creator.works.actions.viewUnavailable')" class="inline-grid size-9 shrink-0">
                <button
                  type="button"
                  disabled
                  :data-testid="`creator-work-view-disabled-${item.id}`"
                  :aria-label="t('creator.works.actions.viewUnavailable')"
                  class="grid size-9 cursor-not-allowed place-items-center rounded-full text-[var(--md-sys-color-outline)]/60"
                >
                  <UIcon name="i-lucide-eye-off" class="size-4" />
                </button>
              </span>
              <button
                type="button"
                :data-testid="`creator-work-delete-${item.id}`"
                class="grid size-9 place-items-center rounded-full text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:bg-[var(--md-sys-color-error-container)] hover:text-[var(--md-sys-color-error)]"
                :title="t('creator.works.actions.delete')"
                :aria-label="t('creator.works.actions.delete')"
                @click="deleting = item"
              >
                <UIcon name="i-lucide-trash-2" class="size-4" />
              </button>
            </div>
          </div>
        </article>
      </section>

      <EmptyState v-else plain data-testid="creator-works-empty" icon="i-lucide-files" :title="t('creator.works.emptyTitle')" :message="t('creator.works.emptyDescription')" />
    </template>

    <div
      v-if="works.selectedCount.value > 0"
      data-testid="creator-works-bulk-bar"
      class="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--md-sys-color-outline-variant)]/70 bg-[var(--md-sys-color-surface-container)] px-4 py-3 shadow-md"
    >
      <div class="flex flex-wrap items-center gap-2 text-sm">
        <span data-testid="creator-works-selected-count" class="font-semibold tabular-nums text-[var(--md-sys-color-on-surface)]">
          {{ t('creator.works.bulk.selectedCount', { count: works.selectedCount.value }) }}
        </span>
        <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('creator.works.bulk.limitHint', { max: CREATOR_WORKS_BATCH_LIMIT }) }}
        </span>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <button
          v-if="works.canBulkArchive.value"
          type="button"
          data-testid="creator-works-bulk-archive"
          :disabled="bulkBusy"
          class="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-secondary-container)] px-3.5 text-xs font-semibold text-[var(--md-sys-color-on-secondary-container)] transition-opacity hover:opacity-90 disabled:opacity-50"
          @click="bulkAction = 'archive'"
        >
          <UIcon name="i-lucide-archive" class="size-3.5" />
          {{ t('creator.works.bulk.archive') }}
        </button>
        <button
          v-if="works.canBulkMoveToDraft.value"
          type="button"
          data-testid="creator-works-bulk-draft"
          :disabled="bulkBusy"
          class="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-secondary-container)] px-3.5 text-xs font-semibold text-[var(--md-sys-color-on-secondary-container)] transition-opacity hover:opacity-90 disabled:opacity-50"
          @click="bulkAction = 'draft'"
        >
          <UIcon name="i-lucide-file-pen-line" class="size-3.5" />
          {{ t('creator.works.bulk.moveToDraft') }}
        </button>
        <button
          type="button"
          data-testid="creator-works-bulk-delete"
          :disabled="bulkBusy"
          class="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--md-sys-color-error-container)] px-3.5 text-xs font-semibold text-[var(--md-sys-color-on-error-container)] transition-opacity hover:opacity-90 disabled:opacity-50"
          @click="bulkAction = 'delete'"
        >
          <UIcon name="i-lucide-trash-2" class="size-3.5" />
          {{ t('creator.works.bulk.delete') }}
        </button>
        <button
          type="button"
          data-testid="creator-works-bulk-clear"
          :disabled="bulkBusy"
          class="inline-flex h-9 items-center rounded-full px-3 text-xs font-medium text-[var(--md-sys-color-on-surface-variant)] transition-colors hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-50"
          @click="works.clearSelection()"
        >
          {{ t('creator.works.bulk.clearSelection') }}
        </button>
      </div>
    </div>

    <PaginationBar :current="works.currentPage.value" :total-pages="works.totalPages.value" :total-elements="works.totalElements.value" :disabled="bulkBusy" @change="goToPage" />

    <ModalDialog :open="deleting !== null" data-testid="creator-work-delete-dialog" icon="i-lucide-trash-2" :title="t('creator.works.deleteDialog.title')" @close="deleting = null">
      <p class="ui-dialog-lead">
        {{ t('creator.works.deleteDialog.message', { title: deleting?.title ?? '' }) }}
      </p>
      <template #actions>
        <button type="button" :disabled="deletePending" class="ui-dialog-btn ui-dialog-btn--text" @click="deleting = null">
          {{ t('creator.works.deleteDialog.cancel') }}
        </button>
        <button type="button" data-testid="creator-work-delete-confirm" :disabled="deletePending" class="ui-dialog-btn ui-dialog-btn--danger" @click="confirmDelete">
          {{ t('creator.works.deleteDialog.confirm') }}
        </button>
      </template>
    </ModalDialog>

    <ModalDialog :open="bulkAction !== null" data-testid="creator-works-bulk-dialog" :icon="bulkDialogMeta.icon" :title="bulkDialogMeta.title" @close="closeBulkDialog">
      <p class="ui-dialog-lead">
        {{ bulkDialogMeta.message }}
      </p>
      <template #actions>
        <button type="button" :disabled="works.batchPending.value" class="ui-dialog-btn ui-dialog-btn--text" @click="closeBulkDialog">
          {{ t('common.cancel') }}
        </button>
        <button
          type="button"
          data-testid="creator-works-bulk-confirm"
          :disabled="works.batchPending.value"
          :class="['ui-dialog-btn', bulkDialogMeta.danger ? 'ui-dialog-btn--danger' : 'ui-dialog-btn--primary']"
          @click="confirmBulkAction"
        >
          {{ works.batchPending.value ? t('common.loading') : bulkDialogMeta.confirm }}
        </button>
      </template>
    </ModalDialog>
  </div>
</template>
