<script setup lang="ts">
/**
 * 商品管理与上架审核面板：支持全状态检索、详情核验、通过/驳回、权威修订与强制下架。
 */
import { computed, defineAsyncComponent, onMounted, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import PageHeader from '../../ui/PageHeader.vue'
import AdminListToolbar, { type AdminToolbarTab } from '../AdminListToolbar.vue'
import DataTable, { type AdminTableColumn } from '../DataTable.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import ModalDialog from '../../ui/ModalDialog.vue'
import PaginationBar from '../../shared/PaginationBar.vue'
import AdminProductCategorySelect from './AdminProductCategorySelect.vue'
import { safeImageUrl } from '../../../utils/safeUrl'
import { useAdminNavBadges } from '../../../composables/admin/useAdminNavBadges'
import { useFeedback } from '../../../composables/ui/useFeedback'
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

const { t } = useI18n()
const feedback = useFeedback()
const navBadges = useAdminNavBadges()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined

const STATUS_FILTERS: ProductStatus[] = ['IN_REVIEW', 'LISTED', 'REJECTED', 'SUSPENDED', 'DELISTED', 'DRAFT']
const PAGE_SIZE = 20

const status = ref<ProductStatus>('IN_REVIEW')
const rows = ref<AdminProduct[]>([])
const page = ref(1)
const totalPages = ref(0)
const totalElements = ref(0)
const pending = ref(false)
const loadFailed = ref(false)
const busyId = ref<string | null>(null)

const reasonTarget = ref<AdminProduct | null>(null)
const reasonAction = ref<'reject' | 'suspend'>('reject')
const reason = ref('')

const editing = ref<AdminProduct | null>(null)
const editForm = ref({ title: '', subtitle: '', description: '', coverUrl: '', categoryId: '' })
const ContentRichTextEditor = defineAsyncComponent(() => import('../../content/editor/ContentRichTextEditor.vue'))
const AdminProductDetailDialog = defineAsyncComponent(() => import('./AdminProductDetailDialog.vue'))

const categories = ref<AdminProductCategory[] | null>(null)
const categoriesLoading = ref(false)
const categoriesFailed = ref(false)
const categoryNotice = ref<{ kind: 'retired', name: string } | { kind: 'missing' } | null>(null)

const deleting = ref<AdminProduct | null>(null)
const viewing = ref<AdminProduct | null>(null)
const detailMounted = ref(false)
const { sessionKey } = useAuthSession()
const reads = useRequestScope(() => JSON.stringify([sessionKey.value, status.value, page.value]))
const writes = useRequestScope(sessionKey)
const categoryReads = useRequestScope(sessionKey)

watch(viewing, (product) => {
  if (product !== null) detailMounted.value = true
}, { flush: 'sync' })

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

const statusTabs = computed<AdminToolbarTab[]>(() =>
  STATUS_FILTERS.map(filter => ({
    key: filter,
    label: t(`admin.products.status.${filter.toLowerCase()}`),
    badge: filter === 'IN_REVIEW' ? navBadges.counts?.value?.products : undefined
  }))
)

function switchStatus(next: string) {
  const resolved = next as ProductStatus
  if (status.value === resolved) return
  status.value = resolved
  page.value = 1
  void load()
}

function changePage(next: number) {
  page.value = next
  void load()
}

async function dispatch(target: AdminProduct, action: (signal: AbortSignal) => Promise<unknown>, successKey: string) {
  if (busyId.value) return false
  const request = writes.begin()
  busyId.value = target.id
  try {
    await action(request.signal)
    if (!request.current()) return false
    feedback.success(t(successKey, { title: target.title }))
    void navBadges.refresh?.()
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
  editForm.value = {
    title: row.title,
    subtitle: row.subtitle ?? '',
    description: row.description ?? '',
    coverUrl: row.coverUrl ?? '',
    categoryId: row.categoryId ?? ''
  }
  const all = await ensureCategories()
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

function thumbnailOf(row: AdminProduct): string {
  return safeImageUrl(row.coverUrl) || safeImageUrl(row.imageUrls[0] ?? null)
}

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
  const active = row.skus.filter(sku => sku.active).length
  return t('admin.products.skuSummary', { total: row.skus.length, active })
}

onMounted(() => { void load() })
</script>

<!-- Material Web components expose native named slots. -->
<template>
  <div data-testid="admin-products-page" class="space-y-4 pb-8">
    <PageHeader
      icon="i-lucide-package"
      :title="t('admin.products.title')"
      :description="t('admin.products.description')"
    />

    <div class="admin-table-card">
      <AdminListToolbar
        test-id="admin-products-toolbar"
        :tabs="statusTabs"
        :active-key="status"
        :tabs-label="t('admin.products.title')"
        :pending="pending"
        @update:active-key="switchStatus"
      />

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
            <span :data-testid="`admin-products-thumbnail-${row.id}`" class="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-[var(--md-sys-shape-small)] bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)]">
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
            <p v-if="row.reviewNote" class="line-clamp-2">
              {{ row.reviewNote }}
            </p>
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
              class="ui-danger-action-text"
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
        :current="page"
        :total-pages="totalPages"
        :total-elements="totalElements"
        :disabled="pending"
        @change="changePage"
      />
    </div>

    <AdminProductDetailDialog
      v-if="detailMounted"
      :product="viewing"
      :busy="busyId !== null"
      @close="viewing = null"
      @approve="approveFromDetail"
      @reject="rejectFromDetail"
    />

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
              :aria-label="t('admin.products.reason')"
            />
          </label>
        </div>
      </div>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="reasonTarget = null">
          {{ t('common.cancel') }}
        </button>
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
              :aria-label="t('admin.products.fields.title')"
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
              :aria-label="t('admin.products.fields.subtitle')"
            >
          </label>
        </div>
        <section class="flex flex-col gap-2">
          <h3 class="ui-dialog-field-label m-0">
            {{ t('admin.products.fields.description') }}
          </h3>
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
              :aria-label="t('admin.products.fields.coverUrl')"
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
              class="rounded-[var(--md-sys-shape-small)] bg-[var(--md-custom-color-warning-container)] px-3 py-2 text-sm text-[var(--md-custom-color-on-warning-container)]"
            >
              {{ categoryNotice.kind === 'retired'
                ? t('admin.products.category.retired', { name: categoryNotice.name })
                : t('admin.products.category.missing') }}
            </p>
          </template>
        </div>
      </div>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="editing = null">
          {{ t('common.cancel') }}
        </button>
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
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="deleting = null">
          {{ t('common.cancel') }}
        </button>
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
</style>
