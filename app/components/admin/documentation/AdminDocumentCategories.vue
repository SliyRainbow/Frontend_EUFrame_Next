<script setup lang="ts">
/**
 * 文档分类管理页（`/admin/content/document-categories`，归入「分类与标签」）：
 * 标准单张 `admin-table-card` 数据表，独立维护用户文档分类目录（标题、路径 Slug、说明与展示排序）。
 */
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import PageHeader from '../../ui/PageHeader.vue'
import DataTable, { type AdminTableColumn } from '../DataTable.vue'
import ModalDialog from '../../ui/ModalDialog.vue'
import ConfirmDialog from '../../ui/ConfirmDialog.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import {
  deleteDocumentCategory,
  fetchDocumentCategories,
  saveDocumentCategory
} from '../../../features/content/api/documentation'
import type { DocumentCategory, DocumentCategoryWrite } from '../../../features/content/model/documentation'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { useFeedback } from '../../../composables/ui/useFeedback'

const { t } = useI18n()
const apiBase = useRuntimeConfig().public.apiBase as string | undefined
const feedback = useFeedback()
const { sessionKey } = useAuthSession()

const categories = ref<DocumentCategory[]>([])
const loading = ref(false)
const loaded = ref(false)
const failed = ref(false)
const saving = ref(false)
const dialogOpen = ref(false)
const editingId = ref<string | null>(null)
const removing = ref<DocumentCategory | null>(null)

const form = reactive<DocumentCategoryWrite>({
  slug: '',
  title: '',
  description: '',
  position: 0,
  version: 0
})

const reads = useRequestScope(sessionKey)
const writes = useRequestScope(sessionKey)

watch(sessionKey, () => {
  categories.value = []
  loading.value = false
  loaded.value = false
  failed.value = false
  saving.value = false
  dialogOpen.value = false
  editingId.value = null
  removing.value = null
}, { flush: 'sync' })

const rows = computed<DocumentCategory[]>(() =>
  [...categories.value].sort((a, b) => a.position - b.position || a.id.localeCompare(b.id))
)

const columns = computed<AdminTableColumn[]>(() => [
  { key: 'title', label: t('documentation.titleLabel') },
  { key: 'slug', label: t('documentation.slug'), width: '11rem' },
  { key: 'position', label: t('documentation.position'), width: '6rem', align: 'right' },
  { key: 'actions', label: t('documentation.actions'), width: '11rem', align: 'right' }
])

async function load() {
  const request = reads.begin(true)
  loading.value = true
  failed.value = false
  try {
    const result = await fetchDocumentCategories({ apiBase, signal: request.signal })
    if (!request.current()) return
    categories.value = result
    loaded.value = true
  } catch (error) {
    if (!request.current()) return
    failed.value = true
    feedback.error(error instanceof Error ? error : t('documentation.requestFailed'))
  } finally {
    if (request.current()) loading.value = false
    request.finish()
  }
}

function openCreate() {
  editingId.value = null
  Object.assign(form, {
    slug: '',
    title: '',
    description: '',
    position: (categories.value.length + 1) * 10,
    version: 0
  })
  dialogOpen.value = true
}

function openEdit(category: DocumentCategory) {
  editingId.value = category.id
  Object.assign(form, {
    slug: category.slug,
    title: category.title,
    description: category.description ?? '',
    position: category.position,
    version: category.version
  })
  dialogOpen.value = true
}

async function save() {
  if (saving.value || !form.title.trim() || !form.slug.trim()) return
  const request = writes.begin()
  saving.value = true
  try {
    await saveDocumentCategory(
      editingId.value,
      {
        slug: form.slug.trim(),
        title: form.title.trim(),
        description: form.description?.trim() ?? '',
        position: form.position,
        version: form.version
      },
      { apiBase, signal: request.signal }
    )
    if (!request.current()) return
    dialogOpen.value = false
    feedback.success(t('documentation.categorySaved'))
    await load()
  } catch (error) {
    if (request.current()) {
      feedback.error(error instanceof Error ? error : t('documentation.requestFailed'))
    }
  } finally {
    if (request.current()) saving.value = false
    request.finish()
  }
}

async function confirmRemove() {
  const target = removing.value
  if (!target || saving.value) return
  const request = writes.begin()
  saving.value = true
  try {
    await deleteDocumentCategory(target.id, target.version, { apiBase, signal: request.signal })
    if (!request.current()) return
    removing.value = null
    await load()
  } catch (error) {
    if (request.current()) {
      feedback.error(error instanceof Error ? error : t('documentation.requestFailed'))
    }
  } finally {
    if (request.current()) saving.value = false
    request.finish()
  }
}

onMounted(() => { void load() })
</script>

<!-- Material Web components expose native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section data-testid="admin-document-categories-page" class="space-y-4 pb-8">
    <PageHeader
      icon="i-lucide-folder-tree"
      :title="t('admin.nav.items.documentCategories')"
      :description="t('admin.documentCategories.description')"
    >
      <template #actions>
        <md-filled-button
          type="button"
          data-testid="document-category-new"
          :disabled="loading || saving || undefined"
          @click="openCreate"
        >
          <UIcon slot="icon" name="i-lucide-plus" class="size-4" />
          {{ t('documentation.newCategory') }}
        </md-filled-button>
      </template>
    </PageHeader>

    <div class="admin-table-card">
      <LoadErrorState
        v-if="failed && !rows.length"
        compact
        :message="t('documentation.requestFailed')"
        :pending="loading"
        @retry="load"
      />

      <DataTable
        v-else
        data-testid="admin-document-categories-table"
        :columns="columns"
        :rows="(rows as unknown as Record<string, unknown>[])"
        :loading="loading && !loaded"
        :refreshing="loading && loaded"
        :empty-text="t('documentation.emptyCategories')"
        :row-key="row => (row as unknown as DocumentCategory).id"
      >
        <template #cell-title="{ row }">
          <div class="min-w-0 py-1">
            <span class="block truncate font-semibold text-[var(--md-sys-color-on-surface)]">
              {{ (row as unknown as DocumentCategory).title }}
            </span>
            <p
              v-if="(row as unknown as DocumentCategory).description"
              class="m-0 mt-0.5 line-clamp-1 text-xs text-[var(--md-sys-color-on-surface-variant)]"
            >
              {{ (row as unknown as DocumentCategory).description }}
            </p>
          </div>
        </template>

        <template #cell-slug="{ row }">
          <code class="rounded-md bg-[var(--md-sys-color-surface-container)] px-2 py-0.5 font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ (row as unknown as DocumentCategory).slug }}
          </code>
        </template>

        <template #cell-position="{ row }">
          <span class="font-mono text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
            {{ (row as unknown as DocumentCategory).position }}
          </span>
        </template>

        <template #cell-actions="{ row }">
          <div class="inline-flex items-center justify-end gap-1 whitespace-nowrap">
            <md-text-button
              type="button"
              :data-testid="`document-category-edit-${(row as unknown as DocumentCategory).id}`"
              :disabled="saving || undefined"
              @click="openEdit(row as unknown as DocumentCategory)"
            >
              {{ t('admin.common.edit') }}
            </md-text-button>
            <md-text-button
              type="button"
              class="ui-danger-action-text"
              :data-testid="`document-category-delete-${(row as unknown as DocumentCategory).id}`"
              :disabled="saving || undefined"
              @click="removing = row as unknown as DocumentCategory"
            >
              {{ t('documentation.delete') }}
            </md-text-button>
          </div>
        </template>
      </DataTable>
    </div>

    <ModalDialog
      :open="dialogOpen"
      data-testid="document-categories"
      icon="i-lucide-folder-tree"
      max-width="32rem"
      :title="t(editingId ? 'documentation.editCategory' : 'documentation.newCategory')"
      closable
      :close-label="t('documentation.close')"
      @close="!saving && (dialogOpen = false)"
    >
      <form id="document-category-form" class="ui-dialog-form" @submit.prevent="save">
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('documentation.titleLabel') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model="form.title"
              type="text"
              data-testid="document-category-title"
              :disabled="saving"
              :placeholder="t('documentation.titleLabel')"
              maxlength="100"
              required
              class="ui-dialog-field__input"
              :aria-label="t('documentation.titleLabel')"
            >
          </label>
        </div>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div class="ui-dialog-field-group">
            <span class="ui-dialog-field-label">{{ t('documentation.slug') }}</span>
            <label class="ui-dialog-field">
              <input
                v-model="form.slug"
                type="text"
                data-testid="document-category-slug"
                :disabled="saving || Boolean(editingId)"
                :placeholder="t('documentation.slug')"
                maxlength="80"
                required
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
                class="ui-dialog-field__input"
                :aria-label="t('documentation.slug')"
              >
            </label>
          </div>

          <div class="ui-dialog-field-group">
            <span class="ui-dialog-field-label">{{ t('documentation.position') }}</span>
            <label class="ui-dialog-field">
              <input
                v-model.number="form.position"
                type="number"
                :disabled="saving"
                :placeholder="t('documentation.position')"
                min="0"
                required
                class="ui-dialog-field__input"
                :aria-label="t('documentation.position')"
              >
            </label>
          </div>
        </div>

        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('documentation.description') }}</span>
          <label class="ui-dialog-field ui-dialog-field--textarea">
            <textarea
              v-model="form.description"
              rows="2"
              :disabled="saving"
              :placeholder="t('documentation.description')"
              maxlength="300"
              class="ui-dialog-field__input"
              :aria-label="t('documentation.description')"
            />
          </label>
        </div>
      </form>

      <template #actions>
        <button type="button" :disabled="saving" class="ui-dialog-btn ui-dialog-btn--text" @click="dialogOpen = false">
          {{ t('documentation.cancel') }}
        </button>
        <button
          data-testid="document-category-save"
          type="button"
          :disabled="saving || !form.title.trim() || !form.slug.trim()"
          class="ui-dialog-btn ui-dialog-btn--primary"
          @click="save"
        >
          {{ t('documentation.saveCategory') }}
        </button>
      </template>
    </ModalDialog>

    <ConfirmDialog
      :open="removing !== null"
      tone="danger"
      :title="t('documentation.delete')"
      :message="t('documentation.categoryDeleteConfirm')"
      :confirm-label="t('documentation.delete')"
      :cancel-label="t('documentation.cancel')"
      :submitting="saving"
      test-id="document-category-delete-confirm"
      confirm-test-id="document-category-delete-confirm-submit"
      @close="!saving && (removing = null)"
      @confirm="confirmRemove"
    />
  </section>
</template>
