<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from '#imports'
import PageHeader from '../../content/common/PageHeader.vue'
import PaginationBar from '../../shared/PaginationBar.vue'
import ConfirmDialog from '../../ui/ConfirmDialog.vue'
import ModalDialog from '../../ui/ModalDialog.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import AdminListToolbar from '../AdminListToolbar.vue'
import AdminStatusBadge, { type AdminStatusTone } from '../AdminStatusBadge.vue'
import DataTable, { type AdminTableColumn } from '../DataTable.vue'
import { useDocumentationManager } from '../../../composables/content/useDocumentationManager'
import type { DocumentSummary, DocumentStatus } from '../../../features/content/model/documentation'

const { t } = useI18n()
const {
  keyword, selectedCategory, page, totalPages, totalElements,
  categories, documents, loading, failed, showFilters, saving,
  categoryOpen, categoryId, categoryForm, pendingDelete,
  load, search, editCategory, saveCategory, removeCategory, removeDocument, cancelDelete, confirmDelete
} = useDocumentationManager()

const categoriesDialogOpen = ref(false)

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

function statusTone(status: DocumentStatus): AdminStatusTone {
  if (status === 'PUBLISHED') return 'success'
  if (status === 'DRAFT') return 'warning'
  return 'neutral'
}

const deleteConfirmMessage = computed(() => {
  if (!pendingDelete.value) return ''
  return pendingDelete.value.kind === 'category'
    ? t('documentation.categoryDeleteConfirm')
    : t('documentation.deleteConfirm')
})

function closeCategoriesModal() {
  if (saving.value) return
  categoryOpen.value = false
  categoriesDialogOpen.value = false
}
</script>

<!-- Material Web uses native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <div class="space-y-4" data-testid="documentation-manager" :aria-busy="loading">
    <PageHeader
      icon="i-lucide-book-open-text"
      :title="t('documentation.manage')"
      :description="t('documentation.subtitle')"
    >
      <template #actions>
        <md-outlined-button
          data-testid="document-categories-trigger"
          type="button"
          :disabled.prop="loading && !categories.length"
          @click="categoriesDialogOpen = true"
        >
          <UIcon slot="icon" name="i-lucide-folder-tree" class="size-4" />
          {{ t('documentation.categories') }}<template v-if="categories.length"> ({{ categories.length }})</template>
        </md-outlined-button>
        <NuxtLink data-testid="document-new" to="/admin/content/documents/new" class="inline-flex">
          <md-filled-button type="button">
            <UIcon slot="icon" name="i-lucide-plus" class="size-4" />
            {{ t('documentation.new') }}
          </md-filled-button>
        </NuxtLink>
      </template>
    </PageHeader>

    <div
      v-if="loading && !categories.length"
      class="flex min-h-13 items-center gap-4 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-low)] px-3 py-2 max-[700px]:flex-col-reverse max-[700px]:items-stretch"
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
      @refresh="load()"
    />

    <div
      v-if="loading && !documents.length"
      data-testid="documentation-manager-skeleton"
      role="status"
      :aria-label="t('documentation.loading')"
      class="rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface)] px-4"
    >
      <ul class="divide-y divide-[var(--md-sys-color-outline-variant)]" aria-hidden="true">
        <li v-for="item in 8" :key="item" class="flex items-center justify-between gap-4 py-3.5">
          <div class="min-w-0 flex-1 space-y-2 py-1">
            <div class="ef-shimmer h-4 w-2/5 rounded-full" />
            <div class="ef-shimmer h-3 w-24 rounded-full" />
          </div>
          <div class="ef-shimmer h-4 w-16 shrink-0 rounded-full" />
        </li>
      </ul>
    </div>
    <LoadErrorState
      v-else-if="failed && !documents.length"
      data-testid="documentation-load-error"
      :title="t('documentation.loadErrorTitle')"
      :message="t('documentation.loadErrorHint')"
      :retry-label="t('documentation.retry')"
      @retry="load()"
    />
    <DataTable
      v-else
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
            class="block truncate font-semibold text-[var(--md-sys-color-on-surface)] hover:text-[var(--md-sys-color-primary)]"
          >
            {{ (row as DocumentSummary).title }}
          </NuxtLink>
          <p v-if="(row as DocumentSummary).slug" class="m-0 truncate font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">
            /docs/{{ (row as DocumentSummary).slug }}
          </p>
        </div>
      </template>

      <template #cell-category="{ row }">
        <span class="block truncate text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ (row as DocumentSummary).categoryTitle }}
        </span>
      </template>

      <template #cell-status="{ row }">
        <AdminStatusBadge
          size="sm"
          :tone="statusTone((row as DocumentSummary).status)"
          :label="t(`documentation.statuses.${(row as DocumentSummary).status}`)"
        />
      </template>

      <template #cell-actions="{ row }">
        <div class="flex items-center justify-end gap-1">
          <md-icon-button
            v-if="(row as DocumentSummary).status === 'PUBLISHED' && (row as DocumentSummary).slug"
            :href="`/docs/${(row as DocumentSummary).slug}`"
            target="_blank"
            :aria-label="t('documentation.publicLink')"
            :title="t('documentation.publicLink')"
          >
            <UIcon name="i-lucide-external-link" class="size-4" />
          </md-icon-button>
          <NuxtLink :to="`/admin/content/documents/${(row as DocumentSummary).id}`" class="inline-flex">
            <md-text-button type="button">{{ t('documentation.edit') }}</md-text-button>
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

    <ModalDialog
      :open="categoriesDialogOpen || categoryOpen"
      data-testid="document-categories"
      icon="i-lucide-folder-tree"
      max-width="34rem"
      :title="categoryOpen ? t(categoryId ? 'documentation.editCategory' : 'documentation.newCategory') : t('documentation.categories')"
      closable
      :close-label="t('documentation.close')"
      @close="closeCategoriesModal"
    >
      <form v-if="categoryOpen" id="document-category-form" class="ui-dialog-form" @submit.prevent="saveCategory()">
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('documentation.titleLabel') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model="categoryForm.title"
              type="text"
              data-testid="document-category-title"
              :disabled="saving"
              :placeholder="t('documentation.titleLabel')"
              maxlength="100"
              required
              class="ui-dialog-field__input"
            >
          </label>
        </div>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('documentation.slug') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model="categoryForm.slug"
              type="text"
              data-testid="document-category-slug"
              :disabled="saving || Boolean(categoryId)"
              :placeholder="t('documentation.slug')"
              maxlength="80"
              required
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              class="ui-dialog-field__input"
            >
          </label>
        </div>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('documentation.description') }}</span>
          <label class="ui-dialog-field ui-dialog-field--textarea">
            <textarea
              v-model="categoryForm.description"
              rows="2"
              :disabled="saving"
              :placeholder="t('documentation.description')"
              maxlength="300"
              class="ui-dialog-field__input"
            />
          </label>
        </div>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('documentation.position') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model.number="categoryForm.position"
              type="number"
              :disabled="saving"
              :placeholder="t('documentation.position')"
              min="0"
              required
              class="ui-dialog-field__input"
            >
          </label>
        </div>
      </form>

      <div v-else class="space-y-3">
        <p v-if="!categories.length" class="py-6 text-center text-sm text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('documentation.emptyCategories') }}
        </p>
        <ul
          v-else
          class="max-h-80 divide-y divide-[var(--md-sys-color-outline-variant)] overflow-y-auto rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container-low)]"
        >
          <li
            v-for="category in categories"
            :key="category.id"
            class="flex items-center justify-between gap-3 px-3.5 py-2.5"
          >
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2">
                <span class="truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)]">{{ category.title }}</span>
                <span class="shrink-0 rounded bg-[var(--md-sys-color-surface-container-high)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                  {{ category.slug }}
                </span>
              </div>
              <p v-if="category.description" class="m-0 mt-0.5 truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {{ category.description }}
              </p>
            </div>
            <div class="flex shrink-0 items-center gap-0.5">
              <md-icon-button
                :disabled.prop="saving"
                :aria-label="`${t('documentation.editCategory')}：${category.title}`"
                :title="t('documentation.editCategory')"
                @click="editCategory(category)"
              >
                <UIcon name="i-lucide-pencil" class="size-4" />
              </md-icon-button>
              <md-icon-button
                class="danger-action"
                :disabled.prop="saving"
                :aria-label="`${t('documentation.delete')}：${category.title}`"
                :title="t('documentation.delete')"
                @click="removeCategory(category)"
              >
                <UIcon name="i-lucide-trash-2" class="size-4" />
              </md-icon-button>
            </div>
          </li>
        </ul>
      </div>

      <template #actions>
        <template v-if="categoryOpen">
          <button type="button" :disabled="saving" class="ui-dialog-btn ui-dialog-btn--text" @click="categoryOpen = false">
            {{ categoriesDialogOpen ? t('documentation.backToCategories') : t('documentation.cancel') }}
          </button>
          <button data-testid="document-category-save" type="button" :disabled="saving" class="ui-dialog-btn ui-dialog-btn--primary" @click="saveCategory()">
            {{ t('documentation.saveCategory') }}
          </button>
        </template>
        <template v-else>
          <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="closeCategoriesModal">
            {{ t('documentation.close') }}
          </button>
          <button data-testid="document-category-new" type="button" :disabled="saving || loading" class="ui-dialog-btn ui-dialog-btn--primary" @click="editCategory()">
            <UIcon name="i-lucide-plus" class="size-4" />
            {{ t('documentation.newCategory') }}
          </button>
        </template>
      </template>
    </ModalDialog>

    <ConfirmDialog
      :open="pendingDelete !== null"
      tone="danger"
      :title="t('documentation.delete')"
      :message="deleteConfirmMessage"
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
  --md-icon-button-icon-color: var(--md-sys-color-error);
  --md-icon-button-hover-icon-color: var(--md-sys-color-error);
}
</style>
