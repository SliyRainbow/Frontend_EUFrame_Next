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
import { computed, onMounted, ref } from 'vue'
import { definePageMeta, navigateTo, useI18n, useRoute, useRouter } from '#imports'
import PageHeader from '../../../components/content/common/PageHeader.vue'
import AdminListToolbar, { type AdminToolbarTab } from '../../../components/admin/AdminListToolbar.vue'
import AdminStatusBadge, { type AdminStatusTone } from '../../../components/admin/AdminStatusBadge.vue'
import AdminUserAvatar from '../../../components/admin/AdminUserAvatar.vue'
import DataTable, { type AdminTableColumn } from '../../../components/admin/DataTable.vue'
import LoadErrorState from '../../../components/ui/LoadErrorState.vue'
import PaginationBar from '../../../components/shared/PaginationBar.vue'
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

const { t, te } = useI18n()
const route = useRoute()
const router = useRouter()
const list = useAdminUsers()
const feedback = useFeedback()

useSeo({
  title: () => t('admin.users.title'),
  robots: 'noindex,nofollow'
})

const inputKeyword = ref('')
const toolbarTabs = computed<AdminToolbarTab[]>(() => [
  { key: 'all', label: t('admin.forum.topics.filters.all') }
])
const countLabel = computed(() =>
  list.totalElements.value > 0
    ? t('admin.users.totalCount', { count: list.totalElements.value })
    : ''
)

const columns = computed<AdminTableColumn[]>(() => [
  { key: 'id', label: t('admin.users.columns.id'), width: '5rem' },
  { key: 'nickname', label: t('admin.users.columns.nickname') },
  { key: 'username', label: t('admin.users.columns.username') },
  { key: 'email', label: t('admin.users.columns.email') },
  { key: 'role', label: t('admin.users.columns.role'), width: '7.5rem' },
  { key: 'status', label: t('admin.users.columns.status'), width: '6.5rem' },
  { key: 'balance', label: t('admin.users.columns.balance'), align: 'right', width: '7rem' },
  { key: 'points', label: t('admin.users.columns.points'), align: 'right', width: '6rem' },
  { key: 'createdAt', label: t('admin.users.columns.createdAt'), width: '10.5rem' },
  { key: 'actions', label: t('admin.users.columns.actions'), align: 'right', width: '5.5rem' }
])

function syncQuery(keyword: string, page: number) {
  void router.replace({
    query: {
      ...route.query,
      keyword: keyword.trim() || undefined,
      page: page > 1 ? String(page) : undefined
    }
  })
}

async function reload() {
  try {
    await list.load()
  } catch (err) {
    if (err instanceof ApiError) err.silent = true
    feedback.error(err instanceof Error ? err : t('admin.common.operationFailed'))
  }
}

async function onSearch(nextKeyword = inputKeyword.value) {
  inputKeyword.value = nextKeyword
  syncQuery(nextKeyword, 1)
  try {
    await list.search(nextKeyword)
  } catch (err) {
    if (err instanceof ApiError) err.silent = true
    feedback.error(err instanceof Error ? err : t('admin.common.operationFailed'))
  }
}

async function onPageChange(p: number) {
  syncQuery(list.keyword.value, p)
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

function roleLabel(role: string | null | undefined): string {
  if (!role) return '—'
  const key = `admin.system.opt.role.${role}`
  return te(key) ? t(key) : role
}

function openUser(id: string) {
  return navigateTo(`/admin/users/${id}`)
}

onMounted(() => {
  const qKeyword = typeof route.query.keyword === 'string' ? route.query.keyword : list.keyword.value
  const qPage = Number(route.query.page)
  inputKeyword.value = qKeyword
  void list.load({
    keyword: qKeyword,
    page: Number.isInteger(qPage) && qPage > 0 ? qPage : list.currentPage.value
  }).catch((err) => {
    if (err instanceof ApiError) err.silent = true
    feedback.error(err instanceof Error ? err : t('admin.common.operationFailed'))
  })
})

/** 状态码 → 列表里的徽标：系统占位账号单独标出，不混在「封禁」里 */
function statusBadge(status: number): { labelKey: string; tone: AdminStatusTone } {
  if (status === ACCOUNT_STATUS.ACTIVE) {
    return { labelKey: 'admin.users.status.active', tone: 'success' }
  }
  if (status === ACCOUNT_STATUS.SYSTEM) {
    return { labelKey: 'admin.users.status.system', tone: 'neutral' }
  }
  return { labelKey: 'admin.users.status.banned', tone: 'danger' }
}
</script>

<!-- Material Web components use native named slots; this is not Vue's deprecated slot API. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section data-testid="admin-users-page" class="space-y-4">
    <PageHeader
      icon="i-lucide-users"
      :title="t('admin.users.title')"
      :description="t('admin.users.subtitle')"
    />

    <AdminListToolbar
      :tabs="toolbarTabs"
      active-key="all"
      :tabs-label="t('admin.users.title')"
      :count-label="countLabel"
      :pending="list.pending.value"
      searchable
      :search-value="inputKeyword"
      :search-placeholder="t('admin.common.keywordPlaceholder')"
      test-id="admin-users-toolbar"
      @update:search-value="inputKeyword = $event"
      @search="onSearch"
      @refresh="reload"
    />

    <LoadErrorState
      v-if="list.error.value && !list.items.value.length"
      compact
      :message="t('admin.common.operationFailed')"
      :pending="list.pending.value"
      @retry="reload"
    />

    <DataTable
      v-else
      :columns="columns"
      :rows="list.items.value"
      :loading="list.pending.value && !list.items.value.length"
      :refreshing="list.pending.value && list.items.value.length > 0"
      :empty-text="t('admin.common.empty')"
      :row-key="row => (row as AdminUserView).id"
    >
      <template #cell-nickname="{ row }">
        <NuxtLink
          :to="`/admin/users/${(row as AdminUserView).id}`"
          class="admin-shop-link"
        >
          <AdminUserAvatar
            :src="(row as AdminUserView).avatar"
            :name="(row as AdminUserView).nickname || (row as AdminUserView).username || `UID ${(row as AdminUserView).id}`"
            size="sm"
          />
          <span class="truncate">{{ (row as AdminUserView).nickname || '—' }}</span>
        </NuxtLink>
      </template>
      <template #cell-status="{ row }">
        <AdminStatusBadge
          :data-testid="`admin-user-status-${(row as AdminUserView).id}`"
          :tone="statusBadge((row as AdminUserView).status).tone"
          :label="t(statusBadge((row as AdminUserView).status).labelKey)"
        />
      </template>
      <template #cell-role="{ row }">
        <AdminStatusBadge
          size="sm"
          :tone="(row as AdminUserView).role === 'ADMIN' ? 'primary' : (row as AdminUserView).role === 'EDITOR' ? 'info' : 'neutral'"
          :label="roleLabel((row as AdminUserView).role)"
        />
      </template>
      <template #cell-balance="{ row }">
        <span class="font-mono tabular-nums">{{ (row as AdminUserView).balance ?? '0' }}</span>
      </template>
      <template #cell-points="{ row }">
        <span class="font-mono tabular-nums">{{ (row as AdminUserView).points ?? 0 }}</span>
      </template>
      <template #cell-createdAt="{ row }">
        <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ formatDate((row as AdminUserView).createdAt) }}</span>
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

    <PaginationBar
      v-if="list.totalPages.value > 1"
      :current="list.currentPage.value"
      :total-pages="list.totalPages.value"
      :total-elements="list.totalElements.value"
      :disabled="list.pending.value"
      @change="onPageChange"
    />
  </section>
</template>
