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
import { definePageMeta, useI18n } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import DataTable, { type AdminTableColumn } from '../../../components/admin/DataTable.vue'
import Pagination from '../../../components/admin/Pagination.vue'
import { useAdminUsers } from '../../../composables/admin/useAdminUsers'
import { useFeedback } from '../../../composables/ui/useFeedback'
import { useSeo } from '../../../composables/ui/useSeo'
import { ApiError } from '../../../services/http'
import type { AdminUserView } from '../../../services/admin/users'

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

function rowKey(row: AdminUserView): number {
  return row.id
}

onMounted(() => {
  inputKeyword.value = list.keyword.value
  void reload()
})
</script>

<template>
  <section data-testid="admin-users-page" class="space-y-5">
    <PageHeader
      icon="i-lucide-users"
      :title="t('admin.users.title')"
      :description="t('admin.users.subtitle')"
    >
      <template #actions>
        <button
          type="button"
          class="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          :disabled="list.pending.value"
          @click="reload"
        >
          <UIcon
            name="i-lucide-refresh-cw"
            :class="['size-3.5', list.pending.value ? 'animate-spin' : '']"
          />
          {{ t('admin.common.refresh') }}
        </button>
      </template>
    </PageHeader>

    <form
      class="flex items-center gap-2 rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900"
      @submit.prevent="onSearch"
    >
      <UIcon name="i-lucide-search" class="ml-1 size-4 text-slate-400" />
      <input
        v-model="inputKeyword"
        type="text"
        :placeholder="t('admin.common.keywordPlaceholder')"
        class="h-9 flex-1 rounded-md bg-transparent px-2 text-sm text-slate-700 outline-none placeholder:text-slate-400 dark:text-slate-200"
      >
      <button
        type="submit"
        class="inline-flex h-9 items-center rounded-md bg-blue-600 px-4 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:opacity-60"
        :disabled="list.pending.value"
      >
        {{ t('admin.common.confirm') }}
      </button>
    </form>

    <DataTable
      :columns="columns"
      :rows="list.items.value"
      :loading="list.pending.value && !list.items.value.length"
      :empty-text="t('admin.common.empty')"
      :row-key="rowKey"
    >
      <template #cell-status="{ row }">
        <span
          :class="[
            'inline-flex h-6 items-center rounded-full px-2 text-xs font-semibold',
            (row as AdminUserView).status === 1
              ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-300'
              : 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-300'
          ]"
        >
          {{ (row as AdminUserView).status === 1 ? t('admin.users.status.active') : t('admin.users.status.banned') }}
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
        <NuxtLink
          :to="`/admin/users/${(row as AdminUserView).id}`"
          class="inline-flex h-7 items-center rounded-md border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          {{ t('admin.common.edit') }}
        </NuxtLink>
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
