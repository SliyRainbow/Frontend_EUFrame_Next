<script setup lang="ts">
/** 高级通行证套餐管理：配置15天或30天套餐的价格与上下架，已售记录保留成交信息。 */
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRuntimeConfig } from '#imports'
import PageHeader from '../../components/content/common/PageHeader.vue'
import AdminStatusBadge from '../../components/admin/AdminStatusBadge.vue'
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import ModalDialog from '../../components/ui/ModalDialog.vue'
import DataTable, { type AdminTableColumn } from '../../components/admin/DataTable.vue'
import AdminContentPassPlanDialog from '../../components/admin/AdminContentPassPlanDialog.vue'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useSeo } from '../../composables/ui/useSeo'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { deletePassPlan, fetchPassPlans, type PassPlan } from '../../features/content-pass/api/content-pass-admin'
import { durationLabel, priceSummary } from '../../features/system-shop/presentation/wallet-price'

definePageMeta({ layout: 'admin', middleware: ['admin', 'administrator'] })

const { t } = useI18n()
const feedback = useFeedback()
const apiBase = useRuntimeConfig().public.apiBase as string | undefined
useSeo({ title: () => t('admin.contentPassPlans.title'), robots: 'noindex,nofollow' })

const plans = ref<PassPlan[]>([])
const pending = ref(false)
const loadFailed = ref(false)
const dialogOpen = ref(false)
const editing = ref<PassPlan | null>(null)
const deleting = ref<PassPlan | null>(null)
const deletingBusy = ref(false)
const { sessionKey } = useAuthSession()
const reads = useRequestScope(sessionKey)
const writes = useRequestScope(sessionKey)
watch(sessionKey, () => {
  plans.value = []; pending.value = false; loadFailed.value = false; deletingBusy.value = false
  deleting.value = null; editing.value = null; dialogOpen.value = false
}, { flush: 'sync' })

const columns = computed<AdminTableColumn[]>(() => [
  { key: 'name', label: t('admin.contentPassPlans.columns.name') },
  { key: 'price', label: t('admin.contentPassPlans.columns.price') },
  { key: 'status', label: t('admin.contentPassPlans.columns.status') },
  { key: 'purchases', label: t('admin.contentPassPlans.columns.purchases'), align: 'right' },
  { key: 'actions', label: t('admin.users.columns.actions'), align: 'right' }
])

async function load() {
  const request = reads.begin(true)
  pending.value = true
  loadFailed.value = false
  try {
    const result = await fetchPassPlans({ apiBase, signal: request.signal })
    if (request.current()) plans.value = result
  } catch {
    if (request.current()) loadFailed.value = true
  } finally {
    if (request.current()) pending.value = false
    request.finish()
  }
}

function openCreate() {
  editing.value = null
  dialogOpen.value = true
}

function openEdit(plan: PassPlan) {
  editing.value = plan
  dialogOpen.value = true
}

function onSaved() {
  dialogOpen.value = false
  void load()
}

/** 为什么删不了：卖出过的只能下架，在卖的先下架。 */
function deleteBlocker(plan: PassPlan): string | null {
  if (plan.purchaseCount > 0) return t('admin.contentPassPlans.deleteBlocked.sold')
  if (plan.listed) return t('admin.contentPassPlans.deleteBlocked.listed')
  return null
}

async function confirmDelete() {
  const target = deleting.value
  if (!target || deletingBusy.value) return
  const request = writes.begin()
  deletingBusy.value = true
  try {
    await deletePassPlan(target.id, { apiBase, signal: request.signal })
    if (!request.current()) return
    feedback.success(t('admin.contentPassPlans.deleted', { name: target.name }))
    if (deleting.value === target) deleting.value = null
    void load()
  } catch {
    // 全局错误钩子已提示（刚好有人买了、或刚被上架）
  } finally {
    if (request.current()) deletingBusy.value = false
    request.finish()
  }
}

onMounted(() => { void load() })
</script>

<!-- Material Web 组件走原生具名 slot（icon），不是 Vue 的废弃 slot 语法。 -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <div data-testid="admin-content-pass-plans-page" class="space-y-4">
    <PageHeader icon="i-lucide-badge-check" :title="t('admin.contentPassPlans.title')" :description="t('admin.contentPassPlans.description')">
      <template #actions>
        <md-filled-button data-testid="admin-content-pass-plans-create" @click="openCreate">
          <UIcon slot="icon" name="i-lucide-plus" />
          {{ t('admin.contentPassPlans.create') }}
        </md-filled-button>
      </template>
    </PageHeader>

    <LoadErrorState
      v-if="loadFailed && !plans.length"
      compact
      :message="t('admin.common.operationFailed')"
      :pending="pending"
      @retry="load"
    />

    <DataTable
      v-else
      :columns="columns"
      :rows="plans"
      :loading="pending && !plans.length"
      :refreshing="pending && plans.length > 0"
      :empty-text="t('admin.contentPassPlans.empty')"
      :row-key="row => (row as PassPlan).id"
      data-testid="admin-content-pass-plans-table"
    >
      <template #cell-name="{ row }">
        <p class="font-medium text-[var(--md-sys-color-on-surface)]">{{ (row as PassPlan).name }}</p>
        <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ durationLabel((row as PassPlan).durationDays, t) }}</p>
      </template>

      <template #cell-price="{ row }">
        <span class="text-sm tabular-nums text-[var(--md-sys-color-on-surface)]">{{ priceSummary(row as PassPlan, t) }}</span>
      </template>

      <template #cell-status="{ row }">
        <AdminStatusBadge
          :tone="(row as PassPlan).listed ? 'success' : 'neutral'"
          :label="(row as PassPlan).listed ? t('admin.contentPassPlans.status.listed') : t('admin.contentPassPlans.status.unlisted')"
        />
      </template>

      <template #cell-purchases="{ row }">
        <span class="text-sm tabular-nums text-[var(--md-sys-color-on-surface-variant)]">{{ (row as PassPlan).purchaseCount }}</span>
      </template>

      <template #cell-actions="{ row }">
        <div class="flex flex-nowrap items-center justify-end gap-1 whitespace-nowrap">
          <md-text-button :data-testid="`admin-content-pass-plans-edit-${(row as PassPlan).id}`" @click="openEdit(row as PassPlan)">
            {{ t('admin.contentPassPlans.edit') }}
          </md-text-button>
          <md-text-button
            class="danger-action"
            :data-testid="`admin-content-pass-plans-delete-${(row as PassPlan).id}`"
            :disabled="deleteBlocker(row as PassPlan) !== null || undefined"
            :title="deleteBlocker(row as PassPlan) ?? undefined"
            @click="deleting = row as PassPlan"
          >
            {{ t('admin.contentPassPlans.delete') }}
          </md-text-button>
        </div>
      </template>
    </DataTable>

    <AdminContentPassPlanDialog :open="dialogOpen" :editing="editing" @close="dialogOpen = false" @saved="onSaved" />

    <ModalDialog
      :open="deleting !== null"
      :title="t('admin.contentPassPlans.deleteTitle')"
      icon="i-lucide-trash-2"
      data-testid="admin-content-pass-plans-delete-dialog"
      @close="deleting = null"
    >
      <p class="text-sm leading-relaxed text-[var(--md-sys-color-on-surface)]">
        {{ t('admin.contentPassPlans.deleteConfirm', { name: deleting?.name ?? '' }) }}
      </p>
      <template #actions>
        <md-text-button @click="deleting = null">{{ t('common.cancel') }}</md-text-button>
        <md-filled-button class="ui-danger-action" data-testid="admin-content-pass-plans-delete-confirm" :disabled="deletingBusy || undefined" @click="confirmDelete">
          {{ t('admin.contentPassPlans.delete') }}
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
