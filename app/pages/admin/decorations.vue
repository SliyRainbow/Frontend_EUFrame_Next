<script setup lang="ts">
/**
 * 系统商城的装扮目录：头像框与头衔的上架、定价、上下架。
 *
 * 系统商城由平台经营，与商户商城分开：这里卖的是站内装扮，用户用钱包里的积分或余额买，钱不经过任何店铺。
 * 删除只对没上架、也没人买过的开放——卖出过的有人拥有，只能下架（下架后拥有者照常穿戴）。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRuntimeConfig } from '#imports'
import PageHeader from '../../components/content/common/PageHeader.vue'
import AdminStatusBadge from '../../components/admin/AdminStatusBadge.vue'
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import ModalDialog from '../../components/ui/ModalDialog.vue'
import DataTable, { type AdminTableColumn } from '../../components/admin/DataTable.vue'
import PaginationBar from '../../components/shared/PaginationBar.vue'
import AdminDecorationDialog from '../../components/admin/AdminDecorationDialog.vue'
import DecorationPreview from '../../components/decoration/DecorationPreview.vue'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useSeo } from '../../composables/ui/useSeo'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { deleteCatalogItem, fetchCatalog, type CatalogItem } from '../../features/decoration/api/decoration-admin'
import { DECORATION_KINDS, type DecorationKind } from '../../features/decoration/model/decoration'
import { kindLabel } from '../../features/decoration/presentation/decoration'
import { durationLabel, priceSummary } from '../../features/system-shop/presentation/wallet-price'

definePageMeta({ layout: 'admin', middleware: ['admin', 'administrator'] })

const { t } = useI18n()
const feedback = useFeedback()
const apiBase = useRuntimeConfig().public.apiBase as string | undefined
useSeo({ title: () => t('admin.decorations.title'), robots: 'noindex,nofollow' })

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

function selectKind(next: DecorationKind | null, event?: Event) {
  if (kind.value === next) {
    if (event?.currentTarget) (event.currentTarget as EventTarget & { selected?: boolean }).selected = true
    return
  }
  kind.value = next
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

/** 为什么删不了：在卖的先下架，卖出过的只能下架。 */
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
    // 全局错误钩子已提示（刚好有人买了、或刚被上架）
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

<!-- Material Web 组件走原生具名 slot（icon），不是 Vue 的废弃 slot 语法。 -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <div data-testid="admin-decorations-page" class="space-y-4">
    <PageHeader icon="i-lucide-sparkles" :title="t('admin.decorations.title')" :description="t('admin.decorations.description')">
      <template #actions>
        <md-filled-button data-testid="admin-decorations-create" @click="openCreate">
          <UIcon slot="icon" name="i-lucide-plus" />
          {{ t('admin.decorations.create') }}
        </md-filled-button>
      </template>
    </PageHeader>

    <div class="rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container-low)] p-3">
      <md-chip-set :aria-label="t('admin.decorations.title')">
        <md-filter-chip
          data-testid="admin-decorations-kind-all"
          :label="t('admin.decorations.allKinds')"
          :selected="kind === null || undefined"
          @click="selectKind(null, $event)"
        />
        <md-filter-chip
          v-for="value in DECORATION_KINDS"
          :key="value"
          :data-testid="`admin-decorations-kind-${value.toLowerCase()}`"
          :label="kindLabel(value, t)"
          :selected="kind === value || undefined"
          @click="selectKind(value, $event)"
        />
      </md-chip-set>
    </div>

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
      :row-key="row => (row as CatalogItem).id"
      data-testid="admin-decorations-table"
    >
      <template #cell-preview="{ row }">
        <div class="grid h-20 place-items-center rounded-[var(--md-sys-shape-medium)] bg-[var(--md-sys-color-surface-container)]">
          <DecorationPreview :item="row as CatalogItem" />
        </div>
      </template>

      <template #cell-name="{ row }">
        <p class="font-medium text-[var(--md-sys-color-on-surface)]">{{ (row as CatalogItem).name }}</p>
        <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {{ kindLabel((row as CatalogItem).kind, t) }} · {{ durationLabel((row as CatalogItem).durationDays, t) }}
        </p>
      </template>

      <template #cell-price="{ row }">
        <span class="text-sm tabular-nums text-[var(--md-sys-color-on-surface)]">{{ priceSummary(row as CatalogItem, t) }}</span>
      </template>

      <template #cell-status="{ row }">
        <AdminStatusBadge
          :tone="(row as CatalogItem).listed ? 'success' : 'neutral'"
          :label="(row as CatalogItem).listed ? t('admin.decorations.status.listed') : t('admin.decorations.status.unlisted')"
        />
      </template>

      <template #cell-owners="{ row }">
        <span class="text-sm tabular-nums text-[var(--md-sys-color-on-surface-variant)]">{{ (row as CatalogItem).ownerCount }}</span>
      </template>

      <template #cell-actions="{ row }">
        <div class="flex flex-nowrap items-center justify-end gap-1 whitespace-nowrap">
          <md-text-button :data-testid="`admin-decorations-edit-${(row as CatalogItem).id}`" @click="openEdit(row as CatalogItem)">
            {{ t('admin.decorations.edit') }}
          </md-text-button>
          <md-text-button
            class="danger-action"
            :data-testid="`admin-decorations-delete-${(row as CatalogItem).id}`"
            :disabled="deleteBlocker(row as CatalogItem) !== null || undefined"
            :title="deleteBlocker(row as CatalogItem) ?? undefined"
            @click="deleting = row as CatalogItem"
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

    <AdminDecorationDialog :open="dialogOpen" :editing="editing" @close="dialogOpen = false" @saved="onSaved" />

    <ModalDialog
      :open="deleting !== null"
      :title="t('admin.decorations.deleteTitle')"
      icon="i-lucide-trash-2"
      data-testid="admin-decorations-delete-dialog"
      @close="deleting = null"
    >
      <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface)]">
        {{ t('admin.decorations.deleteConfirm', { name: deleting?.name ?? '' }) }}
      </p>
      <template #actions>
        <md-text-button @click="deleting = null">{{ t('common.cancel') }}</md-text-button>
        <md-filled-button class="ui-danger-action" data-testid="admin-decorations-delete-confirm" :disabled="deletingBusy || undefined" @click="confirmDelete">
          {{ t('admin.decorations.delete') }}
        </md-filled-button>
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
