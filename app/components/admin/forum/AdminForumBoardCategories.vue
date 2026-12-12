<script setup lang="ts">
/**
 * 论坛管理·版块分类（老站 plate_cat）：列表 + 新建/改名/删除。
 * 删除分类不会连带删版块——外键是 ON DELETE SET NULL，它们只是变回"未分类"。
 */
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from '#imports'
import ModalDialog from '../../ui/ModalDialog.vue'
import DataTable, { type AdminTableColumn } from '../DataTable.vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { ApiError } from '../../../services/http'
import {
  createAdminForumBoardCategory,
  deleteAdminForumBoardCategory,
  fetchAdminForumBoardCategories,
  updateAdminForumBoardCategory,
  type AdminForumBoardCategory
} from '../../../features/forum/api/admin'

const { t } = useI18n()
const feedback = useFeedback()

const rows = ref<AdminForumBoardCategory[]>([])
const pending = ref(false)
const saving = ref(false)
/** null 关闭；'create' 新建；否则为编辑目标 */
const editing = ref<'create' | AdminForumBoardCategory | null>(null)
const removing = ref<AdminForumBoardCategory | null>(null)

const form = reactive({ slug: '', name: '', sort: 0 })
const { sessionKey } = useAuthSession()
const reads = useRequestScope(sessionKey)
const writes = useRequestScope(sessionKey)
watch(sessionKey, () => {
  rows.value = []; pending.value = false; saving.value = false; editing.value = null; removing.value = null
  Object.assign(form, { slug: '', name: '', sort: 0 })
}, { flush: 'sync' })

const columns = computed<AdminTableColumn[]>(() => [
  { key: 'id', label: t('admin.forum.categories.columns.id'), width: '4rem' },
  { key: 'name', label: t('admin.forum.categories.columns.name') },
  { key: 'slug', label: t('admin.forum.categories.columns.slug'), width: '10rem' },
  { key: 'sort', label: t('admin.forum.categories.columns.sort'), width: '5rem' },
  { key: 'boardCount', label: t('admin.forum.categories.columns.boards'), width: '6rem' },
  { key: 'actions', label: t('admin.forum.categories.columns.actions'), align: 'right', width: '11rem' }
])

async function load() {
  const request = reads.begin(true)
  pending.value = true
  try {
    const result = await fetchAdminForumBoardCategories({ signal: request.signal })
    if (request.current()) rows.value = result
  } catch (error) {
    if (request.current()) handleError(error)
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

function handleError(error: unknown) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}

function openCreate() {
  editing.value = 'create'
  Object.assign(form, { slug: '', name: '', sort: (rows.value.length + 1) * 10 })
}

function openEdit(category: AdminForumBoardCategory) {
  editing.value = category
  Object.assign(form, { slug: category.slug, name: category.name, sort: category.sort })
}

async function save() {
  if (saving.value || !editing.value) return
  const request = writes.begin()
  const target = editing.value
  saving.value = true
  try {
    if (target === 'create') {
      await createAdminForumBoardCategory({ slug: form.slug, name: form.name, sort: form.sort }, { signal: request.signal })
      if (!request.current()) return
      feedback.success(t('admin.forum.categories.createSuccess'))
    } else {
      await updateAdminForumBoardCategory(target.id, { name: form.name, sort: form.sort }, { signal: request.signal })
      if (!request.current()) return
      feedback.success(t('admin.forum.categories.updateSuccess'))
    }
    if (editing.value === target) editing.value = null
    await load()
  } catch (error) {
    if (request.current()) handleError(error)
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
    await deleteAdminForumBoardCategory(target.id, { signal: request.signal })
    if (!request.current()) return
    feedback.success(t('admin.forum.categories.deleteSuccess'))
    if (removing.value === target) removing.value = null
    await load()
  } catch (error) {
    if (request.current()) handleError(error)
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
  <div class="space-y-3">
    <div class="flex justify-end">
      <md-filled-button type="button" data-testid="admin-forum-category-create" @click="openCreate">
        <UIcon slot="icon" name="i-lucide-plus" />
        {{ t('admin.forum.categories.create') }}
      </md-filled-button>
    </div>

    <DataTable
      :columns="columns"
      :rows="rows"
      :loading="pending"
      :empty-text="t('admin.forum.categories.empty')"
      data-testid="admin-forum-categories-table"
    >
      <template #cell-name="{ row }">
        <span class="font-semibold">{{ (row as AdminForumBoardCategory).name }}</span>
      </template>
      <template #cell-slug="{ row }">
        <code class="text-xs">{{ (row as AdminForumBoardCategory).slug }}</code>
      </template>
      <template #cell-actions="{ row }">
        <md-text-button type="button" data-testid="admin-forum-category-edit" @click="openEdit(row as AdminForumBoardCategory)">
          {{ t('admin.forum.categories.edit') }}
        </md-text-button>
        <md-text-button class="danger-action" type="button" data-testid="admin-forum-category-delete" @click="removing = row as AdminForumBoardCategory">
          {{ t('admin.forum.categories.delete') }}
        </md-text-button>
      </template>
    </DataTable>

    <ModalDialog
      :open="editing !== null"
      data-testid="admin-forum-category-dialog"
      icon="i-lucide-folder-tree"
      :title="editing === 'create' ? t('admin.forum.categories.form.createTitle') : t('admin.forum.categories.form.editTitle')"
      @close="editing = null"
    >
      <div class="ui-dialog-form">
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('admin.forum.categories.form.slug') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model.trim="form.slug"
              type="text"
              data-testid="admin-forum-category-slug"
              :placeholder="t('admin.forum.categories.form.slugPlaceholder')"
              :disabled="editing !== 'create'"
              maxlength="64"
              class="ui-dialog-field__input"
            >
          </label>
        </div>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('admin.forum.categories.form.name') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model="form.name"
              type="text"
              data-testid="admin-forum-category-name"
              :placeholder="t('admin.forum.categories.form.name')"
              required
              maxlength="64"
              class="ui-dialog-field__input"
            >
          </label>
        </div>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('admin.forum.categories.form.sort') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model.number="form.sort"
              type="number"
              :placeholder="t('admin.forum.categories.form.sort')"
              min="0"
              max="100000"
              class="ui-dialog-field__input"
            >
          </label>
        </div>
      </div>

      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="editing = null">
          {{ t('admin.forum.boards.form.cancel') }}
        </button>
        <button
          type="button"
          data-testid="admin-forum-category-save"
          :disabled="saving || !form.name.trim()"
          class="ui-dialog-btn ui-dialog-btn--primary"
          @click="save"
        >
          {{ t('admin.forum.boards.form.save') }}
        </button>
      </template>
    </ModalDialog>

    <ModalDialog
      :open="removing !== null"
      data-testid="admin-forum-category-delete-dialog"
      icon="i-lucide-trash-2"
      :title="t('admin.forum.categories.deleteTitle')"
      @close="removing = null"
    >
      <p class="ui-dialog-lead">
        {{ t('admin.forum.categories.deleteHint', { name: removing?.name ?? '', count: removing?.boardCount ?? 0 }) }}
      </p>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="removing = null">
          {{ t('admin.forum.boards.form.cancel') }}
        </button>
        <button
          type="button"
          data-testid="admin-forum-category-delete-confirm"
          :disabled="saving"
          class="ui-dialog-btn ui-dialog-btn--danger"
          @click="confirmRemove"
        >
          {{ t('admin.forum.categories.delete') }}
        </button>
      </template>
    </ModalDialog>
  </div>
</template>

<style scoped>
.danger-action {
  --md-text-button-label-text-color: var(--md-sys-color-error);
  --md-text-button-hover-label-text-color: var(--md-sys-color-error);
  --md-text-button-pressed-label-text-color: var(--md-sys-color-error);
}
</style>
