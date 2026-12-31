<script setup lang="ts">
/**
 * 文档管理页（`/admin/content/documents`）：
 * 专注承载全站用户文档与指南的列表检索、按分类筛选、发布状态检视与富文本编辑入口；
 * 文档分类本身统一收归「分类与标签 -> 文档分类」（`/admin/content/document-categories`）独立维护。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import PageHeader from '../../ui/PageHeader.vue'
import PaginationBar from '../../shared/PaginationBar.vue'
import ConfirmDialog from '../../ui/ConfirmDialog.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import AdminListToolbar from '../AdminListToolbar.vue'
import StatusBadge, { type StatusTone } from '../../ui/StatusBadge.vue'
import DataTable, { type AdminTableColumn } from '../DataTable.vue'
import { useDocumentationManager } from '../../../composables/content/useDocumentationManager'
import type { DocumentSummary, DocumentStatus } from '../../../features/content/model/documentation'

const { t } = useI18n()
const {
  keyword, selectedCategory, page, totalPages, totalElements,
  categories, documents, loading, failed, showFilters, saving,
  pendingDelete,
  load, search, removeDocument, cancelDelete, confirmDelete
} = useDocumentationManager()

const categoryTabs = computed(() => [
  { key: '', label: t('documentation.all') },
  ...categories.value.map(category => ({ key: category.id, label: category.title }))
])

const columns = computed<AdminTableColumn[]>(() => [
  { key: 'title', label: t('documentation.titleLabel') },
  { key: 'category', label: t('documentation.category'), width: '10rem' },
  { key: 'status', label: t('documentation.status'), width: '7.5rem' },
  { key: 'actions', label: t('documentation.actions'), width: '13rem', align: 'right' }
])

function statusTone(status: DocumentStatus): StatusTone {
  if (status === 'PUBLISHED') return 'success'
  if (status === 'DRAFT') return 'warning'
  return 'neutral'
}
</script>

<!-- Material Web uses native named slots. -->
<template>
  <div class="space-y-4 pb-8" data-testid="documentation-manager" :aria-busy="loading">
    <PageHeader
      icon="i-lucide-book-open-text"
      :title="t('admin.nav.items.documentation')"
      :description="t('documentation.subtitle')"
    >
      <template #actions>
        <NuxtLink v-slot="{ href, navigate }" to="/admin/content/documents/new" custom>
          <md-filled-button
            data-testid="document-new"
            class="inline-flex shrink-0 no-underline"
            :href="href"
            @click="navigate"
          >
            <UIcon slot="icon" name="i-lucide-plus" class="size-4" />
            {{ t('documentation.new') }}
          </md-filled-button>
        </NuxtLink>
      </template>
    </PageHeader>

    <div class="admin-table-card">
      <div
        v-if="loading && !categories.length"
        class="flex min-h-13 items-center gap-4 bg-[var(--md-sys-color-surface-container)] px-4 py-2 max-md:flex-col max-md:items-stretch"
        aria-hidden="true"
      >
        <div class="flex min-w-0 flex-1 gap-4 py-2">
          <div v-for="item in 5" :key="item" class="ef-shimmer h-4 min-w-0 flex-1 rounded-full" />
        </div>
        <div class="ef-shimmer h-9 w-72 max-w-full rounded-full max-[700px]:w-full" />
      </div>
      <AdminListToolbar
        v-else-if="showFilters"
        v-model:active-key="selectedCategory"
        v-model:search-value="keyword"
        :tabs="categoryTabs"
        :tabs-label="t('documentation.categories')"
        :pending="loading"
        searchable
        :search-placeholder="t('documentation.search')"
        test-id="documentation-toolbar"
        @search="search()"
      />

      <div
        v-if="loading && !documents.length"
        data-testid="documentation-manager-skeleton"
        role="status"
        :aria-label="t('documentation.loading')"
        class="bg-[var(--md-sys-color-surface-container-low)] px-4"
      >
        <ul class="divide-y divide-[var(--md-sys-color-outline-variant)]/35" aria-hidden="true">
          <li v-for="item in 8" :key="item" class="flex items-center justify-between gap-4 py-3.5">
            <div class="min-w-0 flex-1 space-y-2 py-1">
              <div class="ef-shimmer h-4 w-2/5 rounded-full" />
              <div class="ef-shimmer h-3 w-24 rounded-full" />
            </div>
            <div class="ef-shimmer h-4 w-16 shrink-0 rounded-full" />
          </li>
        </ul>
      </div>
      <div v-else-if="failed && !documents.length" class="p-4">
        <LoadErrorState
          data-testid="documentation-load-error"
          :pending="loading"
          :title="t('documentation.loadErrorTitle')"
          :message="t('documentation.loadErrorHint')"
          :retry-label="t('documentation.retry')"
          @retry="load()"
        />
      </div>
      <DataTable
        v-else
        :aria-label="t('admin.nav.items.documentation')"
        :columns="columns"
        :rows="documents"
        :loading="false"
        :refreshing="loading && documents.length > 0"
        :empty-text="t('documentation.empty')"
        :row-key="row => (row as DocumentSummary).id"
      >
        <template #cell-title="{ row }">
          <div class="min-w-0 space-y-0.5 py-0.5">
            <NuxtLink
              :to="`/admin/content/documents/${(row as DocumentSummary).id}`"
              class="block truncate font-semibold text-[var(--md-sys-color-on-surface)] no-underline hover:text-[var(--md-sys-color-primary)]"
            >
              {{ (row as DocumentSummary).title }}
            </NuxtLink>
            <p v-if="(row as DocumentSummary).slug" class="m-0 truncate font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">
              /docs/{{ (row as DocumentSummary).slug }}
            </p>
          </div>
        </template>

        <template #cell-category="{ row }">
          <span class="admin-entity-chip">
            {{ (row as DocumentSummary).categoryTitle }}
          </span>
        </template>

        <template #cell-status="{ row }">
          <StatusBadge
            size="sm"
            :tone="statusTone((row as DocumentSummary).status)"
            :label="t(`documentation.statuses.${(row as DocumentSummary).status}`)"
          />
        </template>

        <template #cell-actions="{ row }">
          <div class="inline-flex items-center justify-end gap-1 whitespace-nowrap">
            <md-icon-button
              v-if="(row as DocumentSummary).status === 'PUBLISHED' && (row as DocumentSummary).slug"
              :href="`/docs/${(row as DocumentSummary).slug}`"
              target="_blank"
              :aria-label="t('documentation.publicLink')"
              :title="t('documentation.publicLink')"
            >
              <UIcon name="i-lucide-external-link" class="size-4" />
            </md-icon-button>
            <NuxtLink v-slot="{ href, navigate }" :to="`/admin/content/documents/${(row as DocumentSummary).id}`" custom>
              <md-text-button class="inline-flex no-underline" :href="href" @click="navigate">{{ t('documentation.edit') }}</md-text-button>
            </NuxtLink>
            <md-text-button
              v-if="(row as DocumentSummary).status !== 'PUBLISHED'"
              class="danger-action"
              type="button"
              :disabled.prop="saving"
              @click="removeDocument(row as DocumentSummary)"
            >
              {{ t('documentation.delete') }}
            </md-text-button>
          </div>
        </template>
      </DataTable>

      <PaginationBar
        v-if="!loading && totalPages > 1"
        :current="page"
        :total-pages="totalPages"
        :total-elements="totalElements"
        :disabled="loading"
        @change="page = $event"
      />
    </div>

    <ConfirmDialog
      :open="pendingDelete !== null"
      tone="danger"
      :title="t('documentation.delete')"
      :message="t('documentation.deleteConfirm')"
      :confirm-label="t('documentation.delete')"
      :cancel-label="t('documentation.cancel')"
      :submitting="saving"
      test-id="documentation-delete-confirm"
      confirm-test-id="documentation-delete-confirm-submit"
      @close="cancelDelete"
      @confirm="confirmDelete"
    />
  </div>
</template>

<style scoped>
.danger-action {
  --md-text-button-label-text-color: var(--md-sys-color-error);
  --md-text-button-hover-label-text-color: var(--md-sys-color-error);
  --md-text-button-focus-label-text-color: var(--md-sys-color-error);
  --md-text-button-pressed-label-text-color: var(--md-sys-color-error);
}
</style>
