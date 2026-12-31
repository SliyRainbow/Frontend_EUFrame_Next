<script setup lang="ts">
/**
 * 商品分类管理面板：两级分类目录列表、新建/编辑、启停与删除。
 *
 * 顶层分类与子分类在表格中按层级顺序拍平展示；删除分类不会连带删除其下商品，仅解除商品的分类关联。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import PageHeader from '../../ui/PageHeader.vue'
import StatusBadge from '../../ui/StatusBadge.vue'
import DataTable, { type AdminTableColumn } from '../DataTable.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import ModalDialog from '../../ui/ModalDialog.vue'
import FormField from '../../ui/FormField.vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { ApiError } from '../../../services/http'
import {
  activateCategory,
  createCategory,
  deactivateCategory,
  deleteCategory,
  fetchAdminCategories,
  updateCategory
} from '../../../features/commerce/api/categoryAdmin'
import {
  CATEGORY_DESCRIPTION_MAX_LENGTH,
  CATEGORY_NAME_MAX_LENGTH,
  CATEGORY_SLUG_PATTERN,
  flattenCategoryTree,
  type AdminProductCategory,
  type AdminProductCategoryRow,
  type CategoryFormInput
} from '../../../features/commerce/model/category'

const { t } = useI18n()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined

const categories = ref<AdminProductCategory[]>([])
const pending = ref(false)
const loadFailed = ref(false)
const busyId = ref<string | null>(null)

const editing = ref<'create' | AdminProductCategory | null>(null)
const saving = ref(false)
const form = ref({ slug: '', displayName: '', description: '', parentId: '', position: 0 })

const deleting = ref<AdminProductCategory | null>(null)
const rows = ref<AdminProductCategoryRow[]>([])
const { sessionKey } = useAuthSession()
const reads = useRequestScope(sessionKey)
const writes = useRequestScope(sessionKey)

watch(sessionKey, () => {
  categories.value = []; rows.value = []; pending.value = false; loadFailed.value = false; saving.value = false; busyId.value = null
  editing.value = null; deleting.value = null
  form.value = { slug: '', displayName: '', description: '', parentId: '', position: 0 }
}, { flush: 'sync' })

const byId = computed(() => new Map(categories.value.map(category => [category.id, category])))

const parentOptions = computed<AdminProductCategory[]>(() =>
  categories.value.filter(category =>
    category.parentId === null
    && (editing.value === null || editing.value === 'create' || category.id !== editing.value.id))
)

const columns = computed<AdminTableColumn[]>(() => [
  { key: 'name', label: t('admin.categories.columns.name') },
  { key: 'slug', label: t('admin.categories.columns.slug'), width: '11rem' },
  { key: 'parent', label: t('admin.categories.columns.parent'), width: '10rem' },
  { key: 'position', label: t('admin.categories.columns.position'), width: '5.5rem' },
  { key: 'status', label: t('admin.categories.columns.status'), width: '6.5rem' },
  { key: 'actions', label: t('admin.categories.columns.actions'), width: '16.5rem', align: 'right' }
])

function selectParent(event: Event) {
  form.value.parentId = (event.target as EventTarget & { value?: string }).value ?? ''
}

const slugInvalid = computed(() =>
  form.value.slug.trim() !== '' && !CATEGORY_SLUG_PATTERN.test(form.value.slug.trim())
)

const formIsValid = computed(() =>
  CATEGORY_SLUG_PATTERN.test(form.value.slug.trim())
  && form.value.displayName.trim().length > 0
  && form.value.displayName.trim().length <= CATEGORY_NAME_MAX_LENGTH
  && form.value.description.length <= CATEGORY_DESCRIPTION_MAX_LENGTH
)

function handleError(error: unknown) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}

async function load() {
  const request = reads.begin(true)
  pending.value = true
  loadFailed.value = false
  try {
    const list = await fetchAdminCategories({ apiBase, signal: request.signal })
    if (!request.current()) return
    categories.value = list
    rows.value = flattenCategoryTree(list)
  } catch (error) {
    if (!request.current()) return
    loadFailed.value = true
    handleError(error)
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

async function dispatch(target: AdminProductCategory, action: (signal: AbortSignal) => Promise<unknown>, successKey: string): Promise<boolean> {
  if (busyId.value) return false
  const request = writes.begin()
  busyId.value = target.id
  try {
    await action(request.signal)
    if (!request.current()) return false
    feedback.success(t(successKey, { name: target.displayName }))
    await load()
    return request.current()
  } catch (error) {
    if (request.current()) handleError(error)
    return false
  } finally {
    if (request.current()) busyId.value = null
    request.finish()
  }
}

function openCreate() {
  editing.value = 'create'
  form.value = { slug: '', displayName: '', description: '', parentId: '', position: (categories.value.length + 1) * 10 }
}

function openEdit(row: AdminProductCategory) {
  editing.value = row
  form.value = {
    slug: row.slug,
    displayName: row.displayName,
    description: row.description ?? '',
    parentId: row.parentId ?? '',
    position: row.position
  }
}

async function confirmForm() {
  const mode = editing.value
  if (mode === null || saving.value || !formIsValid.value) return
  const request = writes.begin()
  const input: CategoryFormInput = {
    slug: form.value.slug.trim(),
    displayName: form.value.displayName.trim(),
    description: form.value.description.trim() || null,
    parentId: form.value.parentId || null,
    position: form.value.position
  }
  saving.value = true
  try {
    if (mode === 'create') {
      await createCategory(input, { apiBase, signal: request.signal })
      if (!request.current()) return
      feedback.success(t('admin.categories.created', { name: input.displayName }))
    } else {
      await updateCategory(mode.id, input, { apiBase, signal: request.signal })
      if (!request.current()) return
      feedback.success(t('admin.categories.updated', { name: input.displayName }))
    }
    if (editing.value === mode) editing.value = null
    await load()
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) saving.value = false
    request.finish()
  }
}

function toggleActive(row: AdminProductCategory) {
  void dispatch(
    row,
    signal => (row.active ? deactivateCategory(row.id, { apiBase, signal }) : activateCategory(row.id, { apiBase, signal })),
    row.active ? 'admin.categories.deactivated' : 'admin.categories.activated'
  )
}

async function confirmDelete() {
  const target = deleting.value
  if (!target) return
  if (await dispatch(target, signal => deleteCategory(target.id, { apiBase, signal }), 'admin.categories.deleted') && deleting.value === target) {
    deleting.value = null
  }
}

function parentName(row: AdminProductCategoryRow): string {
  if (row.parentId === null) return '—'
  return byId.value.get(row.parentId)?.displayName ?? '—'
}

onMounted(() => { void load() })
</script>

<!-- Material Web components expose native named slots. -->
<template>
  <div data-testid="admin-categories-page" class="space-y-4 pb-8">
    <PageHeader
      icon="i-lucide-folder-tree"
      :title="t('admin.categories.title')"
      :description="t('admin.categories.description')"
    >
      <template #actions>
        <md-filled-button data-testid="admin-categories-create" @click="openCreate">
          <UIcon slot="icon" name="i-lucide-plus" />
          {{ t('admin.categories.create') }}
        </md-filled-button>
      </template>
    </PageHeader>

    <div class="admin-table-card">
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
        :empty-text="t('admin.categories.empty')"
        :row-key="row => row.id"
        data-testid="admin-categories-table"
      >
        <template #cell-name="{ row }">
          <div
            class="flex items-center gap-1.5"
            :style="(row as AdminProductCategoryRow).depth > 0 ? { paddingLeft: '1.5rem' } : undefined"
          >
            <UIcon
              v-if="(row as AdminProductCategoryRow).depth > 0"
              name="i-lucide-corner-down-right"
              class="size-4 shrink-0 text-[var(--md-sys-color-on-surface-variant)]"
            />
            <div class="min-w-0">
              <p class="font-medium text-[var(--md-sys-color-on-surface)]">
                {{ (row as AdminProductCategoryRow).displayName }}
              </p>
              <p
                v-if="(row as AdminProductCategoryRow).description"
                class="line-clamp-1 text-sm text-[var(--md-sys-color-on-surface-variant)]"
              >
                {{ (row as AdminProductCategoryRow).description }}
              </p>
            </div>
          </div>
        </template>

        <template #cell-slug="{ row }">
          <code class="rounded-md bg-[var(--md-sys-color-surface-container-high)] px-2 py-0.5 font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ (row as AdminProductCategoryRow).slug }}
          </code>
        </template>

        <template #cell-parent="{ row }">
          <span class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
            {{ parentName(row as AdminProductCategoryRow) }}
          </span>
        </template>

        <template #cell-position="{ row }">
          <span class="font-mono text-sm tabular-nums text-[var(--md-sys-color-on-surface-variant)]">
            {{ (row as AdminProductCategoryRow).position }}
          </span>
        </template>

        <template #cell-status="{ row }">
          <StatusBadge
            :tone="(row as AdminProductCategoryRow).active ? 'success' : 'neutral'"
            :label="(row as AdminProductCategoryRow).active
              ? t('admin.categories.status.active')
              : t('admin.categories.status.inactive')"
          />
        </template>

        <template #cell-actions="{ row }">
          <div class="category-row-actions inline-flex items-center justify-end gap-0.5 whitespace-nowrap">
            <md-text-button
              :data-testid="`admin-categories-edit-${(row as AdminProductCategoryRow).id}`"
              :disabled="busyId !== null || undefined"
              @click="openEdit(row as AdminProductCategoryRow)"
            >
              {{ t('admin.categories.edit') }}
            </md-text-button>
            <md-text-button
              :data-testid="`admin-categories-toggle-${(row as AdminProductCategoryRow).id}`"
              :disabled="busyId !== null || undefined"
              @click="toggleActive(row as AdminProductCategoryRow)"
            >
              {{ (row as AdminProductCategoryRow).active
                ? t('admin.categories.deactivate')
                : t('admin.categories.activate') }}
            </md-text-button>
            <md-text-button
              class="ui-danger-action-text"
              :data-testid="`admin-categories-delete-${(row as AdminProductCategoryRow).id}`"
              :disabled="busyId !== null || undefined"
              @click="deleting = row as AdminProductCategoryRow"
            >
              {{ t('admin.categories.delete') }}
            </md-text-button>
          </div>
        </template>
      </DataTable>
    </div>

    <ModalDialog
      :open="editing !== null"
      max-width="34rem"
      icon="i-lucide-folder-tree"
      :title="editing === 'create' ? t('admin.categories.form.createTitle') : t('admin.categories.form.editTitle')"
      data-testid="admin-categories-form-dialog"
      @close="editing = null"
    >
      <div class="ui-dialog-form">
        <FormField
          v-slot="{ id, describedBy, invalid }"
          :label="t('admin.categories.form.slug')"
          :hint="t('admin.categories.form.slugHint')"
          :error="slugInvalid ? t('admin.categories.form.slugInvalid') : ''"
        >
          <div class="ui-dialog-field">
            <input
              :id="id"
              v-model="form.slug"
              type="text"
              data-testid="admin-categories-form-slug"
              :placeholder="t('admin.categories.form.slug')"
              required
              :aria-invalid="invalid ? 'true' : undefined"
              :aria-describedby="describedBy"
              class="ui-dialog-field__input"
            >
          </div>
        </FormField>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('admin.categories.form.displayName') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model="form.displayName"
              type="text"
              data-testid="admin-categories-form-name"
              :placeholder="t('admin.categories.form.displayName')"
              required
              :maxlength="CATEGORY_NAME_MAX_LENGTH"
              class="ui-dialog-field__input"
              :aria-label="t('admin.categories.form.displayName')"
            >
          </label>
        </div>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('admin.categories.form.description') }}</span>
          <label class="ui-dialog-field ui-dialog-field--textarea">
            <textarea
              v-model="form.description"
              data-testid="admin-categories-form-description"
              rows="3"
              :placeholder="t('admin.categories.form.description')"
              :maxlength="CATEGORY_DESCRIPTION_MAX_LENGTH"
              class="ui-dialog-field__input"
              :aria-label="t('admin.categories.form.description')"
            />
          </label>
        </div>
        <div class="grid gap-3 sm:grid-cols-2">
          <md-outlined-select
            class="w-full"
            menu-positioning="fixed"
            data-testid="admin-categories-form-parent"
            :label="t('admin.categories.form.parent')"
            :value="form.parentId"
            @change="selectParent"
          >
            <md-select-option value="">
              <div slot="headline">
                {{ t('admin.categories.form.root') }}
              </div>
            </md-select-option>
            <md-select-option v-for="option in parentOptions" :key="option.id" :value="option.id">
              <div slot="headline">
                {{ option.displayName }}
              </div>
            </md-select-option>
          </md-outlined-select>
          <div class="ui-dialog-field-group">
            <span class="ui-dialog-field-label">{{ t('admin.categories.form.position') }}</span>
            <label class="ui-dialog-field">
              <input
                v-model.number="form.position"
                type="number"
                data-testid="admin-categories-form-position"
                :placeholder="t('admin.categories.form.position')"
                min="0"
                class="ui-dialog-field__input"
                :aria-label="t('admin.categories.form.position')"
              >
            </label>
          </div>
        </div>
      </div>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="editing = null">
          {{ t('common.cancel') }}
        </button>
        <button
          type="button"
          data-testid="admin-categories-form-confirm"
          :disabled="!formIsValid || saving"
          class="ui-dialog-btn ui-dialog-btn--primary"
          @click="confirmForm"
        >
          {{ t('common.save') }}
        </button>
      </template>
    </ModalDialog>

    <ModalDialog
      :open="deleting !== null"
      icon="i-lucide-trash-2"
      :title="t('admin.categories.deleteTitle')"
      data-testid="admin-categories-delete-dialog"
      @close="deleting = null"
    >
      <p class="ui-dialog-lead">
        {{ t('admin.categories.deleteHint', { name: deleting?.displayName ?? '' }) }}
      </p>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="deleting = null">
          {{ t('common.cancel') }}
        </button>
        <button
          type="button"
          class="ui-dialog-btn ui-dialog-btn--danger"
          data-testid="admin-categories-delete-confirm"
          :disabled="busyId !== null"
          @click="confirmDelete"
        >
          {{ t('admin.categories.delete') }}
        </button>
      </template>
    </ModalDialog>
  </div>
</template>

<style scoped>
.category-row-actions md-text-button {
  --md-text-button-leading-space: 0.625rem;
  --md-text-button-trailing-space: 0.625rem;
}
</style>
