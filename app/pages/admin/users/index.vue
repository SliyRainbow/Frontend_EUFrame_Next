<script setup lang="ts">
/**
 * 用户管理列表。
 *
 * 关键约定：
 *   - 搜索框 v-model 与 composable 内部 keyword ref 不直接绑定——绑定后会出现"输入即过滤"
 *     的体验，用户每敲一个字符就发一次请求。这里维护一份页面本地的 input ref，按 Enter 或
 *     点击搜索按钮时才调 search()。
 *   - 状态显示走 i18n + 颜色 badge；balance 是 BigDecimal 字符串，直接显示原值。
 */
import { onMounted, ref } from 'vue'
import { definePageMeta, navigateTo, useI18n } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import DataTable, { type AdminTableColumn } from '../../../components/admin/DataTable.vue'
import Pagination from '../../../components/admin/Pagination.vue'
import { useAdminUsers } from '../../../composables/admin/useAdminUsers'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useSeo } from '../../../composables/ui/useSeo'
import { ApiError } from '../../../services/http'
import { ACCOUNT_STATUS } from '../../../features/user/api/user-admin'
import type { AdminUserView } from '../../../features/user/api/user-admin'

definePageMeta({
  layout: 'admin',
  middleware: ['admin']
})

const { t } = useI18n()
const list = useAdminUsers()
const feedback = useFeedback()

useSeo({
  title: () => t('admin.users.title'),
  robots: 'noindex,nofollow'
})

const inputKeyword = ref('')

const columns: AdminTableColumn[] = [
  { key: 'id', label: t('admin.users.columns.id'), width: '5rem' },
  { key: 'nickname', label: t('admin.users.columns.nickname') },
  { key: 'username', label: t('admin.users.columns.username') },
  { key: 'email', label: t('admin.users.columns.email') },
  { key: 'role', label: t('admin.users.columns.role'), width: '8rem' },
  { key: 'status', label: t('admin.users.columns.status'), width: '6rem' },
  { key: 'balance', label: t('admin.users.columns.balance'), align: 'right', width: '7rem' },
  { key: 'points', label: t('admin.users.columns.points'), align: 'right', width: '6rem' },
  { key: 'createdAt', label: t('admin.users.columns.createdAt'), width: '11rem' },
  { key: 'actions', label: t('admin.users.columns.actions'), align: 'right', width: '5rem' }
]

async function reload() {
  try {
    await list.load()
  } catch (err) {
    if (err instanceof ApiError) err.silent = true
    feedback.error(err instanceof Error ? err : t('admin.common.operationFailed'))
  }
}

async function onSearch() {
  try {
    await list.search(inputKeyword.value)
  } catch (err) {
    if (err instanceof ApiError) err.silent = true
    feedback.error(err instanceof Error ? err : t('admin.common.operationFailed'))
  }
}

async function onPageChange(p: number) {
  try {
    await list.goToPage(p)
  } catch (err) {
    if (err instanceof ApiError) err.silent = true
    feedback.error(err instanceof Error ? err : t('admin.common.operationFailed'))
  }
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const ts = Date.parse(iso)
  if (!Number.isFinite(ts)) return iso
  const d = new Date(ts)
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const mi = String(d.getMinutes()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}`
}

function valueFromEvent(event: Event): string {
  return (event.target as EventTarget & { value?: string }).value ?? ''
}

function openUser(id: string) {
  return navigateTo(`/admin/users/${id}`)
}

onMounted(() => {
  inputKeyword.value = list.keyword.value
  void reload()
})

/** 状态码 → 列表里的徽标：系统占位账号单独标出，不混在「封禁」里 */
function statusBadge(status: number): { labelKey: string; cls: string } {
  if (status === ACCOUNT_STATUS.ACTIVE) {
    return { labelKey: 'admin.users.status.active', cls: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-300' }
  }
  if (status === ACCOUNT_STATUS.SYSTEM) {
    return { labelKey: 'admin.users.status.system', cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' }
  }
  return { labelKey: 'admin.users.status.banned', cls: 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-300' }
}
</script>

<!-- Material Web components use native named slots; this is not Vue's deprecated slot API. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section data-testid="admin-users-page" class="space-y-5">
    <PageHeader
      icon="i-lucide-users"
      :title="t('admin.users.title')"
      :description="t('admin.users.subtitle')"
    >
      <template #actions>
        <md-outlined-button
          type="button"
          :disabled="list.pending.value"
          @click="reload"
        >
          <UIcon
            slot="icon"
            name="i-lucide-refresh-cw"
            :class="list.pending.value ? 'animate-spin' : ''"
          />
          {{ t('admin.common.refresh') }}
        </md-outlined-button>
      </template>
    </PageHeader>

    <form
      class="admin-user-search"
      role="search"
      @submit.prevent="onSearch"
    >
      <md-outlined-text-field
        class="admin-user-search__field"
        type="search"
        :label="t('admin.common.keywordPlaceholder')"
        :value="inputKeyword"
        @input="inputKeyword = valueFromEvent($event)"
      >
        <UIcon slot="leading-icon" name="i-lucide-search" />
      </md-outlined-text-field>
      <md-filled-button
        type="submit"
        :disabled="list.pending.value"
      >
        {{ t('admin.common.confirm') }}
      </md-filled-button>
    </form>

    <DataTable
      :columns="columns"
      :rows="list.items.value"
      :loading="list.pending.value && !list.items.value.length"
      :empty-text="t('admin.common.empty')"
      :row-key="row => (row as AdminUserView).id"
    >
      <template #cell-status="{ row }">
        <span
          :data-testid="`admin-user-status-${(row as AdminUserView).id}`"
          :class="['inline-flex h-6 items-center rounded-full px-2 text-xs font-semibold', statusBadge((row as AdminUserView).status).cls]"
        >
          {{ t(statusBadge((row as AdminUserView).status).labelKey) }}
        </span>
      </template>
      <template #cell-role="{ row }">
        <span class="font-mono text-xs text-slate-500 dark:text-slate-400">{{ (row as AdminUserView).role || '—' }}</span>
      </template>
      <template #cell-balance="{ row }">
        <span class="font-mono tabular-nums">{{ (row as AdminUserView).balance ?? '0' }}</span>
      </template>
      <template #cell-points="{ row }">
        <span class="font-mono tabular-nums">{{ (row as AdminUserView).points ?? 0 }}</span>
      </template>
      <template #cell-createdAt="{ row }">
        {{ formatDate((row as AdminUserView).createdAt) }}
      </template>
      <template #cell-actions="{ row }">
        <md-text-button
          trailing-icon
          @click="openUser((row as AdminUserView).id)"
        >
          {{ t('admin.common.edit') }}
          <UIcon slot="icon" name="i-lucide-chevron-right" />
        </md-text-button>
      </template>
    </DataTable>

    <Pagination
      :model-value="list.currentPage.value"
      :total-pages="list.totalPages.value"
      :total-elements="list.totalElements.value"
      :disabled="list.pending.value"
      @update:model-value="onPageChange"
    />
  </section>
</template>

<style scoped>
.admin-user-search {
  display:grid;
  grid-template-columns:minmax(0,1fr) max-content;
  align-items:center;
  gap:12px;
  padding:4px 0;
}
.admin-user-search__field { width:100%; }
@media (max-width:640px) {
  .admin-user-search { grid-template-columns:1fr; }
  .admin-user-search md-filled-button { width:100%; }
}
</style>
