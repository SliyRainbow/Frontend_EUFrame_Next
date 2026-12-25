<script setup lang="ts">
/**
 * 装扮商城管理面板（`/admin/operations/decorations`）：
 * 维护平台自营头像框与头衔的样式预览、定价与上下架状态。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n, useRuntimeConfig } from '#imports'
import PageHeader from '../../ui/PageHeader.vue'
import AdminListToolbar, { type AdminToolbarTab } from '../AdminListToolbar.vue'
import StatusBadge from '../../ui/StatusBadge.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import ModalDialog from '../../ui/ModalDialog.vue'
import DataTable, { type AdminTableColumn } from '../DataTable.vue'
import PaginationBar from '../../shared/PaginationBar.vue'
import AdminDecorationDialog from '../AdminDecorationDialog.vue'
import DecorationPreview from '../../decoration/DecorationPreview.vue'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useRequestScope } from '../../../composables/ui/useRequestScope'
import { deleteCatalogItem, fetchCatalog, type CatalogItem } from '../../../features/decoration/api/admin'
import { DECORATION_KINDS, type DecorationKind } from '../../../features/decoration/model/decoration'
import { kindLabel } from '../../../features/decoration/presentation/decoration'
import { durationLabel, priceSummary } from '../../../features/wallet-pay/presentation/walletPrice'

const { t } = useI18n()
const feedback = useFeedback()
const apiBase = useRuntimeConfig().public.apiBase as string | undefined

const PAGE_SIZE = 20

const kind = ref<DecorationKind | null>(null)
const page = ref(1)
const items = ref<CatalogItem[]>([])
const totalPages = ref(0)
const totalElements = ref(0)
const pending = ref(false)
const loadFailed = ref(false)

const dialogOpen = ref(false)
const editing = ref<CatalogItem | null>(null)
const deleting = ref<CatalogItem | null>(null)
const deletingBusy = ref(false)
const { sessionKey } = useAuthSession()
const reads = useRequestScope(() => JSON.stringify([sessionKey.value, kind.value, page.value]))
const writes = useRequestScope(sessionKey)
watch(sessionKey, () => {
  items.value = []; page.value = 1; totalPages.value = 0; totalElements.value = 0
  pending.value = false; loadFailed.value = false; deletingBusy.value = false; deleting.value = null; editing.value = null; dialogOpen.value = false
}, { flush: 'sync' })

const columns = computed<AdminTableColumn[]>(() => [
  { key: 'preview', label: t('admin.decorations.columns.preview'), width: '9rem' },
  { key: 'name', label: t('admin.decorations.columns.name') },
  { key: 'price', label: t('admin.decorations.columns.price') },
  { key: 'status', label: t('admin.decorations.columns.status') },
  { key: 'owners', label: t('admin.decorations.columns.owners'), align: 'right' },
  { key: 'actions', label: t('admin.users.columns.actions'), align: 'right' }
])

async function load() {
  const request = reads.begin(true)
  pending.value = true
  loadFailed.value = false
  try {
    const result = await fetchCatalog({ kind: kind.value, page: page.value, size: PAGE_SIZE }, { apiBase, signal: request.signal })
    if (!request.current()) return
    items.value = result.content
    totalPages.value = result.totalPages
    totalElements.value = result.totalElements
  } catch {
    if (request.current()) loadFailed.value = true
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

const ALL_KEY = 'ALL'
const kindTabs = computed<AdminToolbarTab[]>(() => [
  { key: ALL_KEY, label: t('admin.decorations.allKinds') },
  ...DECORATION_KINDS.map(value => ({ key: value, label: kindLabel(value, t) }))
])

function selectKindTab(next: string) {
  kind.value = next === ALL_KEY ? null : next as DecorationKind
}

watch(kind, () => {
  page.value = 1
  void load()
})

function openCreate() {
  editing.value = null
  dialogOpen.value = true
}

function openEdit(item: CatalogItem) {
  editing.value = item
  dialogOpen.value = true
}

function onSaved() {
  dialogOpen.value = false
  void load()
}

function deleteBlocker(item: CatalogItem): string | null {
  if (item.ownerCount > 0) return t('admin.decorations.deleteBlocked.owned')
  if (item.listed) return t('admin.decorations.deleteBlocked.listed')
  return null
}

async function confirmDelete() {
  const target = deleting.value
  if (!target || deletingBusy.value) return
  const request = writes.begin()
  deletingBusy.value = true
  try {
    await deleteCatalogItem(target.id, { apiBase, signal: request.signal })
    if (!request.current()) return
    feedback.success(t('admin.decorations.deleted', { name: target.name }))
    if (deleting.value === target) deleting.value = null
    void load()
  } catch {
    // 全局错误钩子已提示
  } finally {
    if (request.current()) deletingBusy.value = false
    request.finish()
  }
}

function changePage(next: number) {
  page.value = next
  void load()
}

onMounted(() => { void load() })
</script>

<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <div data-testid="admin-decorations-page" class="space-y-4 pb-8">
    <PageHeader icon="i-lucide-sparkles" :title="t('admin.decorations.title')" :description="t('admin.decorations.description')">
      <template #actions>
        <md-filled-button data-testid="admin-decorations-create" @click="openCreate">
          <UIcon slot="icon" name="i-lucide-plus" />
          {{ t('admin.decorations.create') }}
        </md-filled-button>
      </template>
    </PageHeader>

    <div class="admin-table-card">
      <AdminListToolbar
        test-id="admin-decorations-toolbar"
        :tabs="kindTabs"
        :active-key="kind ?? ALL_KEY"
        :tabs-label="t('admin.decorations.title')"
        :pending="pending"
        :searchable="false"
        @update:active-key="selectKindTab"
      />

      <LoadErrorState
        v-if="loadFailed && !items.length"
        compact
        :message="t('admin.common.operationFailed')"
        :pending="pending"
        @retry="load"
      />

      <DataTable
        v-else
        :columns="columns"
        :rows="items"
        :loading="pending && !items.length"
        :refreshing="pending && items.length > 0"
        :empty-text="t('admin.decorations.empty')"
        :row-key="row => row.id"
        data-testid="admin-decorations-table"
      >
        <template #cell-preview="{ row }">
          <div class="grid h-20 place-items-center rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container)]">
            <DecorationPreview :item="row" />
          </div>
        </template>

        <template #cell-name="{ row }">
          <p class="font-medium text-[var(--md-sys-color-on-surface)]">{{ row.name }}</p>
          <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ kindLabel(row.kind, t) }} · {{ durationLabel(row.durationDays, t) }}
          </p>
        </template>

        <template #cell-price="{ row }">
          <span class="text-sm tabular-nums text-[var(--md-sys-color-on-surface)]">{{ priceSummary(row, t) }}</span>
        </template>

        <template #cell-status="{ row }">
          <StatusBadge
            :tone="row.listed ? 'success' : 'neutral'"
            :label="row.listed ? t('admin.decorations.status.listed') : t('admin.decorations.status.unlisted')"
          />
        </template>

        <template #cell-owners="{ row }">
          <span class="text-sm tabular-nums text-[var(--md-sys-color-on-surface-variant)]">{{ row.ownerCount }}</span>
        </template>

        <template #cell-actions="{ row }">
          <div class="flex flex-nowrap items-center justify-end gap-1 whitespace-nowrap">
            <md-text-button :data-testid="`admin-decorations-edit-${row.id}`" @click="openEdit(row)">
              {{ t('admin.decorations.edit') }}
            </md-text-button>
            <md-text-button
              class="ui-danger-action-text"
              :data-testid="`admin-decorations-delete-${row.id}`"
              :disabled="deleteBlocker(row) !== null || undefined"
              :title="deleteBlocker(row) ?? undefined"
              @click="deleting = row"
            >
              {{ t('admin.decorations.delete') }}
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

    <AdminDecorationDialog :open="dialogOpen" :editing="editing" @close="dialogOpen = false" @saved="onSaved" />

    <ModalDialog
      :open="deleting !== null"
      :title="t('admin.decorations.deleteTitle')"
      icon="i-lucide-trash-2"
      data-testid="admin-decorations-delete-dialog"
      @close="deleting = null"
    >
      <p class="ui-dialog-lead">
        {{ t('admin.decorations.deleteConfirm', { name: deleting?.name ?? '' }) }}
      </p>
      <template #actions>
        <button type="button" class="ui-dialog-btn ui-dialog-btn--text" @click="deleting = null">{{ t('common.cancel') }}</button>
        <button type="button" data-testid="admin-decorations-delete-confirm" :disabled="deletingBusy" class="ui-dialog-btn ui-dialog-btn--danger" @click="confirmDelete">
          {{ t('admin.decorations.delete') }}
        </button>
      </template>
    </ModalDialog>
  </div>
</template>

<style scoped>
/* 继承全局 ui-danger-action-text 与 admin-table-card 样式 */
</style>
