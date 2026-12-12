<script setup lang="ts">
/**
 * 商品审核和平台处置页面，操作能力独立于商户上架审核开关。
 *
 * 审核展示完整商品信息；整体编辑保留未修改的分类等字段，加载失败不清空原值。
 */
import { computed, defineAsyncComponent, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRuntimeConfig } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import LoadErrorState from '../../../components/ui/LoadErrorState.vue'
import ModalDialog from '../../../components/ui/ModalDialog.vue'
import DataTable, { type AdminTableColumn } from '../../../components/admin/DataTable.vue'
import PaginationBar from '../../../components/shared/PaginationBar.vue'
import AdminProductDetailDialog from '../../../components/admin/commerce/AdminProductDetailDialog.vue'
import AdminProductCategorySelect from '../../../components/admin/commerce/AdminProductCategorySelect.vue'
import { safeImageUrl } from '../../../utils/safeUrl'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useSeo } from '../../../composables/ui/useSeo'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { ApiError } from '../../../services/http'
import {
  approveProduct,
  deleteProductAsAdmin,
  editProductAsAdmin,
  fetchAdminProducts,
  reinstateProduct,
  rejectProduct,
  suspendProduct
} from '../../../features/commerce/api/productReview'
import { fetchAdminCategories } from '../../../features/commerce/api/categoryAdmin'
import type { AdminProductCategory } from '../../../features/commerce/model/category'
import { initialCategoryChoice } from '../../../features/commerce/model/productCategoryAdmin'
import {
  PRODUCT_SUBTITLE_MAX_LENGTH,
  PRODUCT_TITLE_MAX_LENGTH,
  type AdminProduct,
  type ProductStatus
} from '../../../features/commerce/model/product'

definePageMeta({ layout: 'admin', middleware: ['admin', 'administrator'] })

const { t } = useI18n()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined
useSeo({ title: () => t('admin.products.title'), robots: 'noindex,nofollow' })

const STATUS_FILTERS: ProductStatus[] = ['IN_REVIEW', 'LISTED', 'REJECTED', 'SUSPENDED', 'DELISTED', 'DRAFT']
const PAGE_SIZE = 20

const status = ref<ProductStatus>('IN_REVIEW')
const rows = ref<AdminProduct[]>([])
const page = ref(1)
const totalPages = ref(0)
const totalElements = ref(0)
const pending = ref(false)
const loadFailed = ref(false)
/** 正在处置的商品 id：只禁用那一行的按钮，不锁整张表。 */
const busyId = ref<string | null>(null)

/** 需要填理由的处置：驳回与强制下架。两者共用一个对话框，动作由 reasonAction 区分。 */
const reasonTarget = ref<AdminProduct | null>(null)
const reasonAction = ref<'reject' | 'suspend'>('reject')
const reason = ref('')

const editing = ref<AdminProduct | null>(null)
/** categoryId 为空串表示「不分类」。 */
const editForm = ref({ title: '', subtitle: '', description: '', coverUrl: '', categoryId: '' })
const ContentRichTextEditor = defineAsyncComponent(() => import('../../../components/content/editor/ContentRichTextEditor.vue'))

/**
 * 编辑表单的分类：全量分类（含停用项，用来认出当前分类已停用）在第一次打开编辑时取，之后复用。
 * 取到之前选择框不出现、保存按钮不可点——这时提交只会带上原分类，不会误清。
 */
const categories = ref<AdminProductCategory[] | null>(null)
const categoriesLoading = ref(false)
const categoriesFailed = ref(false)
/** 打开编辑时当前分类已不可选：说出它的名字（停用了）或说明它不在了。 */
const categoryNotice = ref<{ kind: 'retired', name: string } | { kind: 'missing' } | null>(null)

const deleting = ref<AdminProduct | null>(null)

/** 正在详情弹层里查看的商品。 */
const viewing = ref<AdminProduct | null>(null)
const { sessionKey } = useAuthSession()
const reads = useRequestScope(() => JSON.stringify([sessionKey.value, status.value, page.value]))
const writes = useRequestScope(sessionKey)
const categoryReads = useRequestScope(sessionKey)
watch(sessionKey, () => {
  rows.value = []; totalPages.value = 0; totalElements.value = 0; page.value = 1
  pending.value = false; loadFailed.value = false; busyId.value = null; reasonTarget.value = null; reason.value = ''
  editing.value = null; deleting.value = null; viewing.value = null
  editForm.value = { title: '', subtitle: '', description: '', coverUrl: '', categoryId: '' }
  categories.value = null; categoriesLoading.value = false; categoriesFailed.value = false; categoryNotice.value = null
}, { flush: 'sync' })

function handleError(error: unknown) {
  if (error instanceof ApiError) error.silent = true
  feedback.error(error instanceof Error ? error : t('admin.common.operationFailed'))
}

const columns = computed<AdminTableColumn[]>(() => [
  { key: 'product', label: t('admin.products.columns.product') },
  { key: 'merchant', label: t('admin.products.columns.merchant'), width: '9.5rem' },
  { key: 'skus', label: t('admin.products.columns.skus'), width: '13rem' },
  { key: 'review', label: t('admin.products.columns.review'), width: '13.5rem' },
  { key: 'actions', label: t('admin.products.columns.actions'), width: '21rem', align: 'right' }
])

async function load() {
  const request = reads.begin(true)
  pending.value = true
  loadFailed.value = false
  try {
    const result = await fetchAdminProducts({ status: status.value, page: page.value, size: PAGE_SIZE }, { apiBase, signal: request.signal })
    if (!request.current()) return
    rows.value = result.content
    totalPages.value = result.totalPages
    totalElements.value = result.totalElements
  } catch (error) {
    if (!request.current()) return
    loadFailed.value = true
    handleError(error)
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

function switchStatus(next: ProductStatus, event?: Event) {
  if (status.value === next) {
    if (event?.currentTarget) (event.currentTarget as EventTarget & { selected?: boolean }).selected = true
    return
  }
  status.value = next
  page.value = 1
  void load()
}

function changePage(next: number) {
  page.value = next
  void load()
}

/** 处置后该行通常已离开当前队列，重拉而不是本地删：总数与分页都会变。 */
async function dispatch(target: AdminProduct, action: (signal: AbortSignal) => Promise<unknown>, successKey: string) {
  if (busyId.value) return false
  const request = writes.begin()
  busyId.value = target.id
  try {
    await action(request.signal)
    if (!request.current()) return false
    feedback.success(t(successKey, { title: target.title }))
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

function approve(row: AdminProduct) {
  void dispatch(row, signal => approveProduct(row.id, '', { apiBase, signal }), 'admin.products.approved')
}

function reinstate(row: AdminProduct) {
  void dispatch(row, signal => reinstateProduct(row.id, '', { apiBase, signal }), 'admin.products.reinstated')
}

function openReason(row: AdminProduct, action: 'reject' | 'suspend') {
  reasonTarget.value = row
  reasonAction.value = action
  reason.value = ''
}

async function confirmReason() {
  const target = reasonTarget.value
  const text = reason.value.trim()
  if (!target || !text) return
  const action = reasonAction.value
  const changed = await dispatch(target,
    signal => (action === 'reject'
      ? rejectProduct(target.id, text, { apiBase, signal })
      : suspendProduct(target.id, text, { apiBase, signal })),
    action === 'reject' ? 'admin.products.rejected' : 'admin.products.suspended')
  if (changed && reasonTarget.value === target) reasonTarget.value = null
}

/** 取全量分类；失败时记下，编辑表单据此保留原分类、提示管理员。 */
async function ensureCategories(): Promise<AdminProductCategory[] | null> {
  if (categories.value) return categories.value
  const request = categoryReads.begin(true)
  categoriesLoading.value = true
  try {
    const result = await fetchAdminCategories({ apiBase, signal: request.signal })
    if (!request.current()) return null
    categories.value = result
    categoriesFailed.value = false
  } catch (error) {
    // 表单里就地说明「保留原分类」，不再弹全局错误
    if (error instanceof ApiError) error.silent = true
    if (!request.current()) return null
    categoriesFailed.value = true
  } finally {
    if (request.current()) categoriesLoading.value = false
    request.finish()
  }
  return categories.value
}

async function openEdit(row: AdminProduct) {
  editing.value = row
  categoryNotice.value = null
  // 先按原分类填上：分类列表取到之前（或取不到时）提交的就是原分类
  editForm.value = {
    title: row.title,
    subtitle: row.subtitle ?? '',
    description: row.description ?? '',
    coverUrl: row.coverUrl ?? '',
    categoryId: row.categoryId ?? ''
  }
  const all = await ensureCategories()
  // 取分类的途中管理员关掉或换了一件商品：这份结果不属于当前表单
  if (!all || editing.value !== row) return
  const choice = initialCategoryChoice(all, row.categoryId)
  editForm.value.categoryId = choice.value
  if (choice.retired) categoryNotice.value = { kind: 'retired', name: choice.retired.displayName }
  else if (choice.missing) categoryNotice.value = { kind: 'missing' }
}

async function confirmEdit() {
  const target = editing.value
  if (!target || !editForm.value.title.trim() || categoriesLoading.value) return
  const changed = await dispatch(target, signal => editProductAsAdmin(target.id, {
    title: editForm.value.title.trim(),
    subtitle: editForm.value.subtitle.trim() || null,
    description: editForm.value.description.trim() || null,
    coverUrl: editForm.value.coverUrl.trim() || null,
    // 整体替换：不带分类就等于清空，所以总是原样或按新选择带上
    categoryId: editForm.value.categoryId || null
  }, { apiBase, signal }), 'admin.products.edited')
  if (changed && editing.value === target) editing.value = null
}

async function confirmDelete() {
  const target = deleting.value
  if (!target) return
  const changed = await dispatch(target, signal => deleteProductAsAdmin(target.id, { apiBase, signal }), 'admin.products.deleted')
  if (changed && deleting.value === target) deleting.value = null
}

/** 列表缩略图：封面优先，没有封面用图册首张；都没有就画占位图标。 */
function thumbnailOf(row: AdminProduct): string {
  return safeImageUrl(row.coverUrl) || safeImageUrl(row.imageUrls[0] ?? null)
}

/** 在详情弹层里看完直接处置：通过走原流程；驳回要填理由，换到理由对话框。 */
async function approveFromDetail(row: AdminProduct) {
  const changed = await dispatch(row, signal => approveProduct(row.id, '', { apiBase, signal }), 'admin.products.approved')
  if (changed && viewing.value === row) viewing.value = null
}

function rejectFromDetail(row: AdminProduct) {
  viewing.value = null
  openReason(row, 'reject')
}

function skuSummary(row: AdminProduct): string {
  if (!row.skus.length) return t('admin.products.noSku')
  const active = row.skus.filter((sku) => sku.active).length
  return t('admin.products.skuSummary', { total: row.skus.length, active })
}

onMounted(() => { void load() })
</script>

<!-- Material Web components expose native named slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <div data-testid="admin-products-page" class="space-y-4">
    <PageHeader
      icon="i-lucide-package"
      :title="t('admin.products.title')"
      :description="t('admin.products.description')"
    >
      <template v-if="totalElements > 0" #actions>
        <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ t('admin.afterSales.totalCount', { count: totalElements }) }}
        </span>
      </template>
    </PageHeader>

    <div class="rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-low)] p-3">
      <md-chip-set :aria-label="t('admin.products.title')">
        <md-filter-chip
          v-for="filter in STATUS_FILTERS"
          :key="filter"
          :data-testid="`admin-products-filter-${filter.toLowerCase()}`"
          :label="t(`admin.products.status.${filter.toLowerCase()}`)"
          :selected="status === filter || undefined"
          @click="switchStatus(filter, $event)"
        />
      </md-chip-set>
    </div>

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
      :empty-text="t('admin.products.empty')"
      :row-key="row => row.id"
    >
      <template #cell-product="{ row }">
        <div class="flex items-start gap-3">
          <span :data-testid="`admin-products-thumbnail-${row.id}`" class="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-[var(--md-sys-shape-small)] border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)]">
            <img v-if="thumbnailOf(row)" decoding="async" :src="thumbnailOf(row)" alt="" loading="lazy" class="absolute inset-0 size-full object-cover">
            <UIcon v-else name="i-lucide-image-off" class="size-5" />
          </span>
          <span class="min-w-0 space-y-1">
            <span class="block font-medium text-[var(--md-sys-color-on-surface)]">{{ row.title }}</span>
            <span v-if="row.subtitle" class="line-clamp-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
              {{ row.subtitle }}
            </span>
            <span v-if="row.imageUrls.length" class="block text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('admin.products.imageCount', { count: row.imageUrls.length }) }}
            </span>
          </span>
        </div>
      </template>

      <template #cell-merchant="{ row }">
        <NuxtLink
          :to="`/admin/commerce/merchants?id=${row.merchantId}`"
          class="admin-entity-chip"
        >
          <UIcon name="i-lucide-store" class="size-3.5 shrink-0 opacity-75" />
          <span>{{ t('admin.products.merchantId', { id: row.merchantId }) }}</span>
        </NuxtLink>
      </template>

      <template #cell-skus="{ row }">
        <span class="text-sm text-[var(--md-sys-color-on-surface-variant)]">{{ skuSummary(row) }}</span>
      </template>

      <template #cell-review="{ row }">
        <div v-if="row.reviewedAt" class="space-y-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
          <p>{{ t('admin.products.reviewedBy', { uid: row.reviewerUserId ?? '-' }) }}</p>
          <p v-if="row.reviewNote" class="line-clamp-2">{{ row.reviewNote }}</p>
        </div>
        <span v-else class="text-sm text-[var(--md-sys-color-on-surface-variant)]">—</span>
      </template>

      <template #cell-actions="{ row }">
        <div class="product-row-actions flex flex-wrap items-center justify-end gap-0.5">
          <md-text-button
            :data-testid="`admin-products-view-${row.id}`"
            :aria-label="t('admin.products.view', { title: row.title })"
            @click="viewing = row"
          >
            {{ t('admin.products.detail.open') }}
          </md-text-button>
          <!-- 审核只对待审商品有意义 -->
          <template v-if="row.status === 'IN_REVIEW'">
            <md-text-button
              :data-testid="`admin-products-reject-${row.id}`"
              :disabled="busyId !== null || undefined"
              @click="openReason(row, 'reject')"
            >
              {{ t('admin.products.reject') }}
            </md-text-button>
            <md-filled-button
              :data-testid="`admin-products-approve-${row.id}`"
              :disabled="busyId !== null || undefined"
              @click="approve(row)"
            >
              {{ t('admin.products.approve') }}
            </md-filled-button>
          </template>

          <!-- 以下三个按钮在任何状态下都可用，且不看审核开关 -->
          <md-text-button
            :data-testid="`admin-products-edit-${row.id}`"
            :disabled="busyId !== null || undefined"
            @click="openEdit(row)"
          >
            {{ t('admin.products.edit') }}
          </md-text-button>
          <md-text-button
            v-if="row.status === 'SUSPENDED'"
            :data-testid="`admin-products-reinstate-${row.id}`"
            :disabled="busyId !== null || undefined"
            @click="reinstate(row)"
          >
            {{ t('admin.products.reinstate') }}
          </md-text-button>
          <md-text-button
            v-else
            :data-testid="`admin-products-suspend-${row.id}`"
            :disabled="busyId !== null || undefined"
            @click="openReason(row, 'suspend')"
          >
            {{ t('admin.products.suspend') }}
          </md-text-button>
          <md-text-button
            class="danger-action"
            :data-testid="`admin-products-delete-${row.id}`"
            :disabled="busyId !== null || undefined"
            @click="deleting = row"
          >
            {{ t('admin.products.delete') }}
          </md-text-button>
        </div>
      </template>
    </DataTable>

    <PaginationBar
      v-if="totalPages > 1"
      class="mt-4"
      :current="page"
      :total-pages="totalPages"
      :total-elements="totalElements"
      :disabled="pending"
      @change="changePage"
    />

    <AdminProductDetailDialog
      :product="viewing"
      :busy="busyId !== null"
      @close="viewing = null"
      @approve="approveFromDetail"
      @reject="rejectFromDetail"
    />

    <!-- 驳回 / 强制下架：两者都必须填理由，商户拿不到理由就只能反复盲目重交 -->
    <ModalDialog
      :open="reasonTarget !== null"
      icon="i-lucide-circle-x"
      :title="reasonAction === 'reject' ? t('admin.products.rejectTitle') : t('admin.products.suspendTitle')"
      data-testid="admin-products-reason-dialog"
      @close="reasonTarget = null"
    >
      <div class="ui-dialog-form">
        <p class="ui-dialog-lead">
          {{ reasonAction === 'reject' ? t('admin.products.rejectHint') : t('admin.products.suspendHint') }}
        </p>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('admin.products.reason') }}</span>
          <label class="ui-dialog-field ui-dialog-field--textarea">
            <textarea
              v-model="reason"
              data-testid="admin-products-reason"
              rows="4"
              :placeholder="t('admin.products.reason')"
              required
              maxlength="500"
              class="ui-dialog-field__input"
            />
          </label>
        </div>
      </div>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="reasonTarget = null">{{ t('common.cancel') }}</button>
        <button
          type="button"
          class="ui-dialog-btn ui-dialog-btn--danger"
          data-testid="admin-products-reason-confirm"
          :disabled="!reason.trim() || busyId !== null"
          @click="confirmReason"
        >
          {{ t('admin.products.confirm') }}
        </button>
      </template>
    </ModalDialog>

    <!-- 管理员修改：权威操作，不改状态、不触发重新审核 -->
    <ModalDialog
      :open="editing !== null"
      icon="i-lucide-pencil"
      max-width="56rem"
      :title="t('admin.products.editTitle')"
      data-testid="admin-products-edit-dialog"
      @close="editing = null"
    >
      <div class="ui-dialog-form">
        <p class="ui-dialog-lead">
          {{ t('admin.products.editHint') }}
        </p>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('admin.products.fields.title') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model="editForm.title"
              type="text"
              data-testid="admin-products-edit-title"
              :placeholder="t('admin.products.fields.title')"
              required
              :maxlength="PRODUCT_TITLE_MAX_LENGTH"
              class="ui-dialog-field__input"
            >
          </label>
        </div>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('admin.products.fields.subtitle') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model="editForm.subtitle"
              type="text"
              :placeholder="t('admin.products.fields.subtitle')"
              :maxlength="PRODUCT_SUBTITLE_MAX_LENGTH"
              class="ui-dialog-field__input"
            >
          </label>
        </div>
        <section class="flex flex-col gap-2">
          <h3 class="ui-dialog-field-label m-0">{{ t('admin.products.fields.description') }}</h3>
          <ContentRichTextEditor v-if="editing" v-model="editForm.description" :max-length="300000" images="preserve" test-id="admin-product-description" />
        </section>
        <div class="ui-dialog-field-group">
          <span class="ui-dialog-field-label">{{ t('admin.products.fields.coverUrl') }}</span>
          <label class="ui-dialog-field">
            <input
              v-model="editForm.coverUrl"
              type="text"
              :placeholder="t('admin.products.fields.coverUrl')"
              maxlength="500"
              class="ui-dialog-field__input"
            >
          </label>
        </div>
        <div class="space-y-2" data-testid="admin-products-edit-category">
          <p v-if="categoriesLoading" class="text-sm text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('admin.products.category.loading') }}
          </p>
          <p
            v-else-if="categoriesFailed || !categories"
            data-testid="admin-products-category-failed"
            class="rounded-[var(--md-sys-shape-small)] bg-[var(--md-sys-color-surface-container)] px-3 py-2 text-sm text-[var(--md-sys-color-on-surface-variant)]"
          >
            {{ t('admin.products.category.loadFailed') }}
          </p>
          <template v-else>
            <AdminProductCategorySelect
              v-model="editForm.categoryId"
              :categories="categories"
              test-id="admin-products-edit-category-select"
            />
            <p
              v-if="categoryNotice"
              data-testid="admin-products-category-notice"
              class="rounded-[var(--md-sys-shape-small)] bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
            >
              {{ categoryNotice.kind === 'retired'
                ? t('admin.products.category.retired', { name: categoryNotice.name })
                : t('admin.products.category.missing') }}
            </p>
          </template>
        </div>
      </div>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="editing = null">{{ t('common.cancel') }}</button>
        <button
          type="button"
          data-testid="admin-products-edit-confirm"
          :disabled="!editForm.title.trim() || categoriesLoading || busyId !== null"
          class="ui-dialog-btn ui-dialog-btn--primary"
          @click="confirmEdit"
        >
          {{ t('common.save') }}
        </button>
      </template>
    </ModalDialog>

    <ModalDialog
      :open="deleting !== null"
      icon="i-lucide-trash-2"
      :title="t('admin.products.deleteTitle')"
      data-testid="admin-products-delete-dialog"
      @close="deleting = null"
    >
      <p class="ui-dialog-lead">
        {{ t('admin.products.deleteHint', { title: deleting?.title ?? '' }) }}
      </p>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="deleting = null">{{ t('common.cancel') }}</button>
        <button
          type="button"
          class="ui-dialog-btn ui-dialog-btn--danger"
          data-testid="admin-products-delete-confirm"
          :disabled="busyId !== null"
          @click="confirmDelete"
        >
          {{ t('admin.products.delete') }}
        </button>
      </template>
    </ModalDialog>
  </div>
</template>

<style scoped>
.product-row-actions md-text-button {
  --md-text-button-leading-space: 0.625rem;
  --md-text-button-trailing-space: 0.625rem;
}

.danger-action {
  --md-text-button-label-text-color: var(--md-sys-color-error);
  --md-text-button-hover-label-text-color: var(--md-sys-color-error);
  --md-text-button-pressed-label-text-color: var(--md-sys-color-error);
}
</style>
