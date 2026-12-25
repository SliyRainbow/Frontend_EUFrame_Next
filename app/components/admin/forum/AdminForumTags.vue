<script setup lang="ts">
/**
 * 社区论坛 · 话题与标签管理面板（`/admin/forum/tags`，编辑与管理员共用）：
 * 统一承载跨版块 `#话题 (TOPIC)`、帖子微标签 `(TAG)` 与零引用 `空置词条 (UNUSED)` 的检索、
 * 官方话题置顶冷启动、错词重命名、散落词条合并及一键清理。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import PageHeader from '../../ui/PageHeader.vue'
import AdminListToolbar, { type AdminToolbarTab } from '../AdminListToolbar.vue'
import StatusBadge from '../../ui/StatusBadge.vue'
import DataTable, { type AdminTableColumn } from '../DataTable.vue'
import ConfirmDialog from '../../ui/ConfirmDialog.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import PaginationBar from '../../shared/PaginationBar.vue'
import AdminForumTagFormDialog from './AdminForumTagFormDialog.vue'
import AdminForumTagMergeDialog from './AdminForumTagMergeDialog.vue'
import { useAdminForumTags } from '../../../composables/admin/useAdminForumTags'
import type { AdminForumTagFilter, AdminForumTagItem } from '../../../features/forum/api/admin'

const { t, locale } = useI18n()
const {
  apiBase,
  filter,
  keyword,
  page,
  pending,
  loadError,
  busyId,
  formMode,
  formTarget,
  formSubmitting,
  merging,
  mergeSubmitting,
  deleting,
  deleteSubmitting,
  purgeConfirmOpen,
  purgeSubmitting,
  hasPendingWrite,
  loadTags,
  openCreateTopic,
  openRename,
  closeForm,
  submitForm,
  togglePin,
  confirmMerge,
  confirmDelete,
  confirmPurgeUnused,
  changeFilter,
  search
} = useAdminForumTags()

const tabs = computed<AdminToolbarTab[]>(() => [
  { key: 'TOPIC', label: t('admin.forum.tags.tabs.TOPIC') },
  { key: 'TAG', label: t('admin.forum.tags.tabs.TAG') },
  { key: 'UNUSED', label: t('admin.forum.tags.tabs.UNUSED') }
])

const columns = computed<AdminTableColumn[]>(() => [
  { key: 'name', label: t('admin.forum.tags.columns.name') },
  { key: 'usage', label: t('admin.forum.tags.columns.usage'), width: '11rem', align: 'right' },
  { key: 'createdAt', label: t('admin.forum.tags.columns.createdAt'), width: '9.5rem' },
  { key: 'actions', label: t('admin.forum.tags.columns.actions'), width: '19.5rem', align: 'right' }
])

const emptyLabel = computed(() => t(`admin.forum.tags.empty.${filter.value}`))

const deleteDialogMessage = computed(() => {
  if (!deleting.value) return ''
  return deleting.value.usageCount > 0
    ? t('admin.forum.tags.deleteDialog.hintWithUsage', { count: deleting.value.usageCount })
    : t('admin.forum.tags.deleteDialog.hintUnused')
})

function switchTab(next: string) {
  if (next !== 'TOPIC' && next !== 'TAG' && next !== 'UNUSED') return
  changeFilter(next as AdminForumTagFilter)
}

function formatDate(iso: string): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (!Number.isFinite(date.getTime())) return '—'
  return new Intl.DateTimeFormat(locale.value || 'zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date)
}

function formatUsage(row: AdminForumTagItem): string {
  if (row.usageCount === row.publishedCount) {
    return t('admin.forum.tags.usageCell.publishedOnly', { published: row.publishedCount })
  }
  return t('admin.forum.tags.usageCell.withTotal', {
    published: row.publishedCount,
    total: row.usageCount
  })
}
</script>

<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section data-testid="admin-forum-tags-page" class="space-y-4 pb-8">
    <PageHeader
      icon="i-lucide-hash"
      :title="t('admin.forum.tags.title')"
      :description="t('admin.forum.tags.description')"
    >
      <template #actions>
        <md-filled-tonal-button
          v-if="filter === 'UNUSED' && page.totalElements > 0"
          type="button"
          data-testid="admin-forum-tag-purge-trigger"
          :disabled="hasPendingWrite || pending || undefined"
          @click="purgeConfirmOpen = true"
        >
          <UIcon slot="icon" name="i-lucide-sparkles" class="size-4" />
          {{ t('admin.forum.tags.purgeUnused') }}
        </md-filled-tonal-button>
        <md-filled-button
          type="button"
          data-testid="admin-forum-tag-create-trigger"
          :disabled="hasPendingWrite || undefined"
          @click="openCreateTopic"
        >
          <UIcon slot="icon" name="i-lucide-plus" class="size-4" />
          {{ t('admin.forum.tags.createTopic') }}
        </md-filled-button>
      </template>
    </PageHeader>

    <div class="admin-table-card">
      <AdminListToolbar
        test-id="admin-forum-tags"
        :tabs="tabs"
        :active-key="filter"
        :tabs-label="t('admin.forum.tags.title')"
        :pending="pending"
        searchable
        :search-value="keyword"
        :search-placeholder="t('admin.forum.tags.searchPlaceholder')"
        @update:active-key="switchTab"
        @update:search-value="keyword = $event"
        @search="search"
      />

      <LoadErrorState
        v-if="loadError && page.items.length === 0"
        compact
        :message="loadError"
        :pending="pending"
        @retry="loadTags(page.page)"
      />

      <DataTable
        v-else
        data-testid="admin-forum-tags-table"
        :columns="columns"
        :rows="page.items"
        :loading="pending && page.items.length === 0"
        :refreshing="pending && page.items.length > 0"
        :empty-text="emptyLabel"
      >
        <template #cell-name="{ row }">
          <div class="flex min-w-0 flex-wrap items-center gap-1.5 py-0.5">
            <span class="forum-tag-chip" :class="{ 'forum-tag-chip--topic': row.kind === 'TOPIC' }">
              <span class="opacity-70" aria-hidden="true">#</span>
              <span class="truncate">{{ row.name }}</span>
            </span>
            <StatusBadge
              v-if="row.pinned"
              size="sm"
              tone="info"
              :label="t('admin.forum.tags.badges.pinned')"
            />
            <StatusBadge
              v-if="filter === 'UNUSED'"
              size="sm"
              tone="neutral"
              :label="t(`admin.forum.tags.badges.${row.kind}`)"
            />
          </div>
        </template>

        <template #cell-usage="{ row }">
          <span class="font-mono text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
            {{ formatUsage(row) }}
          </span>
        </template>

        <template #cell-createdAt="{ row }">
          <span class="font-mono text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
            {{ formatDate(row.createdAt) }}
          </span>
        </template>

        <template #cell-actions="{ row }">
          <div class="forum-tag-actions">
            <md-text-button
              v-if="row.kind === 'TOPIC'"
              :data-testid="`admin-forum-tag-pin-${row.id}`"
              :disabled="busyId === row.id || hasPendingWrite || undefined"
              @click="togglePin(row)"
            >
              {{ row.pinned ? t('admin.forum.tags.actions.unpin') : t('admin.forum.tags.actions.pin') }}
            </md-text-button>
            <md-text-button
              :data-testid="`admin-forum-tag-rename-${row.id}`"
              :disabled="busyId === row.id || hasPendingWrite || undefined"
              @click="openRename(row)"
            >
              {{ t('admin.forum.tags.actions.rename') }}
            </md-text-button>
            <md-text-button
              :data-testid="`admin-forum-tag-merge-${row.id}`"
              :disabled="busyId === row.id || hasPendingWrite || undefined"
              @click="merging = row"
            >
              {{ t('admin.forum.tags.actions.merge') }}
            </md-text-button>
            <md-text-button
              class="ui-danger-action-text"
              :data-testid="`admin-forum-tag-delete-${row.id}`"
              :disabled="busyId === row.id || hasPendingWrite || undefined"
              @click="deleting = row"
            >
              {{ t('admin.forum.tags.actions.delete') }}
            </md-text-button>
          </div>
        </template>
      </DataTable>

      <PaginationBar
        v-if="page.totalPages > 1"
        :current="page.page"
        :total-pages="page.totalPages"
        :total-elements="page.totalElements"
        :disabled="pending"
        @change="loadTags"
      />
    </div>

    <AdminForumTagFormDialog
      :mode="formMode"
      :target="formTarget"
      :submitting="formSubmitting"
      @close="closeForm"
      @confirm="submitForm"
    />

    <AdminForumTagMergeDialog
      :source="merging"
      :api-base="apiBase"
      :merging="mergeSubmitting"
      @close="!mergeSubmitting && (merging = null)"
      @confirm="confirmMerge"
    />

    <ConfirmDialog
      :open="deleting !== null"
      test-id="admin-forum-tag-delete-dialog"
      confirm-test-id="admin-forum-tag-delete-confirm"
      tone="danger"
      :title="deleting ? t('admin.forum.tags.deleteDialog.title', { name: deleting.name }) : ''"
      :message="deleteDialogMessage"
      :confirm-label="t('admin.forum.tags.deleteDialog.confirm')"
      :submitting="deleteSubmitting"
      @close="!deleteSubmitting && (deleting = null)"
      @confirm="confirmDelete"
    />

    <ConfirmDialog
      :open="purgeConfirmOpen"
      test-id="admin-forum-tag-purge-dialog"
      confirm-test-id="admin-forum-tag-purge-confirm"
      tone="danger"
      :title="t('admin.forum.tags.purgeDialog.title')"
      :message="t('admin.forum.tags.purgeDialog.hint')"
      :confirm-label="t('admin.forum.tags.purgeDialog.confirm')"
      :submitting="purgeSubmitting"
      @close="!purgeSubmitting && (purgeConfirmOpen = false)"
      @confirm="confirmPurgeUnused"
    />
  </section>
</template>

<style scoped>
.forum-tag-chip {
  display: inline-flex;
  max-width: 100%;
  align-items: center;
  gap: 0.25rem;
  border-radius: var(--md-sys-shape-full);
  background: var(--md-sys-color-surface-container);
  padding: 0.1875rem 0.625rem;
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--md-sys-color-on-surface);
}

.forum-tag-chip--topic {
  background: var(--md-sys-color-secondary-container);
  color: var(--md-sys-color-on-secondary-container);
}

.forum-tag-actions {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
  --md-text-button-container-height: 32px;
  --md-text-button-leading-space: 10px;
  --md-text-button-trailing-space: 10px;
}
</style>
