<script setup lang="ts">
/**
 * 商品分类管理：两级分类目录的列表、新建/编辑、启停与删除。
 *
 * 分类最多两级（parentId 只能指向顶层分类），所以不上树组件——
 * 一张按"顶层 → 其子分类"拍平的表就够，子分类行在名称列缩进标记。
 *
 * 删除是有意识地"放过商品"的操作：分类没了，其下商品落回未分类而不是被连带删掉，
 * 删除确认文案必须把这一点讲清楚，否则管理员会因为担心误删商品而不敢删。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRuntimeConfig } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import AdminStatusBadge from '../../../components/admin/AdminStatusBadge.vue'
import LoadErrorState from '../../../components/ui/LoadErrorState.vue'
import ModalDialog from '../../../components/ui/ModalDialog.vue'
import DataTable, { type AdminTableColumn } from '../../../components/admin/DataTable.vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useSeo } from '../../../composables/ui/useSeo'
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

definePageMeta({ layout: 'admin', middleware: ['admin', 'administrator'] })

const { t } = useI18n()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
useSeo({ title: () => t('admin.categories.title'), robots: 'noindex,nofollow' })

const categories = ref<AdminProductCategory[]>([])
const pending = ref(false)
const loadFailed = ref(false)
/** 正在处置的分类 id：只禁用那一行的按钮，不锁整张表。 */
const busyId = ref<string | null>(null)

/** null 关闭；'create' 新建；否则为编辑目标。 */
const editing = ref<'create' | AdminProductCategory | null>(null)
/** 新建没有行 id 可锁，表单提交单独用 saving 防重。 */
const saving = ref(false)
const form = ref({ slug: '', displayName: '', description: '', parentId: '', position: 0 })

const deleting = ref<AdminProductCategory | null>(null)

/** 拍平后的表格行：顶层 → 其子分类，各按 position（同位保持后端下发的 id 序）。 */
const rows = ref<AdminProductCategoryRow[]>([])
const { sessionKey } = useAuthSession()
const reads = useRequestScope(sessionKey)
const writes = useRequestScope(sessionKey)
watch(sessionKey, () => {
  categories.value = []; rows.value = []; pending.value = false; loadFailed.value = false; saving.value = false; busyId.value = null
  editing.value = null; deleting.value = null
  form.value = { slug: '', displayName: '', description: '', parentId: '', position: 0 }
}, { flush: 'sync' })

const byId = computed(() => new Map(categories.value.map((category) => [category.id, category])))

/**
 * 父分类下拉只列顶层分类；编辑时排除自身。
 * 挂到子分类下面会产生第三级，后端会以 invalid_parent 拒绝——选项从源头就不给。
 */
const parentOptions = computed<AdminProductCategory[]>(() =>
  categories.value.filter((category) =>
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

/** slug 的即时反馈：非空且不匹配后端同款 pattern 时立刻亮错误态，而不是等提交后吃 409。 */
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
  // 页面已用 toast 展示，置 silent 阻止全局 http-errors 插件再弹一次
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

/**
 * 行级处置（启停、删除）的公共骨架：操作成功后重拉列表——
 * 启停会影响子分类的可售状态、删除会改变拍平结果，本地改不如重拉可靠。
 * 返回是否成功，让调用方决定要不要关对话框（失败时留着对话框才能原地重试）。
 */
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
  // 排序值默认排到末尾；留 10 的步进，日后插空不用整段重排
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
    // 下拉里顶层是空串；对后端而言顶层就是 null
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

<!-- Material Web 组件走原生具名 slot（icon / headline），不是 Vue 的废弃 slot 语法。 -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <div data-testid="admin-categories-page" class="space-y-4">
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
          <!-- 子分类的层级标记：拐角箭头 + 缩进，扫一眼就能看出归属 -->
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
        <code class="rounded-md bg-[var(--md-sys-color-surface-container-low)] px-2 py-0.5 font-mono text-xs text-[var(--md-sys-color-on-surface-variant)]">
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
        <AdminStatusBadge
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
          <span class="mx-0.5 h-3.5 w-px shrink-0 bg-[var(--md-sys-color-outline-variant)]" aria-hidden="true" />
          <md-text-button
            class="danger-action"
            :data-testid="`admin-categories-delete-${(row as AdminProductCategoryRow).id}`"
            :disabled="busyId !== null || undefined"
            @click="deleting = row as AdminProductCategoryRow"
          >
            {{ t('admin.categories.delete') }}
          </md-text-button>
        </div>
      </template>
    </DataTable>

    <!-- 新建 / 编辑共用一个对话框，由 editing 区分；slug 规则与后端 DB CHECK 同源 -->
    <ModalDialog
      :open="editing !== null"
      max-width="34rem"
      icon="i-lucide-folder-tree"
      :title="editing === 'create' ? t('admin.categories.form.createTitle') : t('admin.categories.form.editTitle')"
      data-testid="admin-categories-form-dialog"
      @close="editing = null"
    >
      <div class="ui-dialog-form">
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('admin.categories.form.slug') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model="form.slug"
              type="text"
              data-testid="admin-categories-form-slug"
              :placeholder="t('admin.categories.form.slug')"
              required
              :aria-invalid="slugInvalid || undefined"
              class="ui-dialog-field__input"
            >
          </label>
          <p v-if="slugInvalid" class="ui-dialog-error">{{ t('admin.categories.form.slugInvalid') }}</p>
          <p v-else class="ui-dialog-field__hint m-0">{{ t('admin.categories.form.slugHint') }}</p>
        </div>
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
            />
          </label>
        </div>
        <div class="grid gap-3 sm:grid-cols-2">
          <div class="ui-dialog-field-group">
            <span class="ui-dialog-field-label">{{ t('admin.categories.form.parent') }}</span>
            <label class="ui-dialog-field ui-dialog-field--select">
              <select
                v-model="form.parentId"
                data-testid="admin-categories-form-parent"
                :aria-label="t('admin.categories.form.parent')"
                class="ui-dialog-field__input"
              >
                <option value="">{{ t('admin.categories.form.root') }}</option>
                <option v-for="option in parentOptions" :key="option.id" :value="option.id">{{ option.displayName }}</option>
              </select>
            </label>
          </div>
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
              >
            </label>
          </div>
        </div>
      </div>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="editing = null">{{ t('common.cancel') }}</button>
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
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="deleting = null">{{ t('common.cancel') }}</button>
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

.danger-action {
  --md-text-button-label-text-color: var(--md-sys-color-error);
  --md-text-button-hover-label-text-color: var(--md-sys-color-error);
  --md-text-button-pressed-label-text-color: var(--md-sys-color-error);
}
</style>
