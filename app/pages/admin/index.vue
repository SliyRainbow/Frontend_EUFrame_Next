<script setup lang="ts">
import EmptyState from '../../components/ui/EmptyState.vue'
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
import { computed, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n, useRuntimeConfig } from '#imports'
import PageHeader from '../../components/content/common/PageHeader.vue'
import AdminStatusBadge from '../../components/admin/AdminStatusBadge.vue'
import StatCard from '../../components/admin/StatCard.vue'
import { useAdminDashboard } from '../../composables/admin/useAdminDashboard'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useSeo } from '../../composables/ui/useSeo'
import { useRequestScope } from '../../composables/ui/useRequestScope'
import { fetchAdminAfterSales } from '../../features/commerce/api/after-sale-admin'
import { fetchAdminRefunds } from '../../features/commerce/api/refund-admin'
import { fetchAdminWithdrawals } from '../../features/commerce/api/withdrawal-admin'
import type { ReviewQueueItem } from '../../features/content/model/content-review'
import type { AdminUserView } from '../../features/user/api/user-admin'
import { ApiError } from '../../services/http'

definePageMeta({ layout: 'admin', middleware: ['admin'] })

const { t, locale } = useI18n()
const { isAdministrator, sessionKey } = useAuthSession()
const todoReads = useRequestScope(() => JSON.stringify([sessionKey.value, isAdministrator.value]))
const { stats, pendingContents, recentUsers, pending, error, queueFailed, lastUpdated, load } = useAdminDashboard()
const feedback = useFeedback()
const config = useRuntimeConfig()
const apiBase = config.public.apiBase as string | undefined

/**
 * 商城待办计数（只给管理员）：等平台裁定的售后、结果不明的退款、排队等打款的提现。只要总数，所以列表接口各取 1 条。
 * 与待审列表同一态度——增强信息，取不到就不标数字，不弹错误、不拖累仪表盘。
 */
const commerceTodo = ref<{ escalated: number | null, unknownRefunds: number | null, queuedWithdrawals: number | null }>({
  escalated: null, unknownRefunds: null, queuedWithdrawals: null
})
watch([sessionKey, isAdministrator], () => {
  commerceTodo.value = { escalated: null, unknownRefunds: null, queuedWithdrawals: null }
}, { flush: 'sync' })

function quietCount(request: Promise<{ totalElements: number }>): Promise<number | null> {
  return request.then((page) => page.totalElements, (reason: unknown) => {
    // 在拒绝落地的同一轮微任务里置 silent，赶在全局错误插件之前
    if (reason instanceof ApiError) reason.silent = true
    return null
  })
}

async function loadCommerceTodo() {
  if (!isAdministrator.value) return
  const request = todoReads.begin(true)
  try {
    const [escalated, unknownRefunds, queuedWithdrawals] = await Promise.all([
      quietCount(fetchAdminAfterSales({ status: 'ESCALATED', page: 1, size: 1 }, { apiBase, signal: request.signal })),
      quietCount(fetchAdminRefunds({ status: 'UNKNOWN', page: 1, size: 1 }, { apiBase, signal: request.signal })),
      quietCount(fetchAdminWithdrawals({ status: 'REQUESTED', page: 1, size: 1 }, { apiBase, signal: request.signal }))
    ])
    if (request.current()) commerceTodo.value = { escalated, unknownRefunds, queuedWithdrawals }
  } finally { request.finish() }
}

/** 待办入口的说明：有几件写几件，没有就说没有，取不到就退回入口本身的说明。 */
function todoHint(count: number | null, key: 'afterSales' | 'refunds' | 'withdrawals'): string {
  if (count === null) return t(`admin.dashboard.quick.${key}Hint`)
  return count > 0 ? t(`admin.dashboard.quick.${key}Pending`, { count }) : t(`admin.dashboard.quick.${key}Clear`)
}

function todoTone(count: number | null): string {
  return count !== null && count > 0
    ? 'bg-[var(--md-custom-color-warning-container)] text-[var(--md-custom-color-on-warning-container)]'
    : 'bg-[var(--md-custom-color-success-container)] text-[var(--md-custom-color-on-success-container)]'
}

useSeo({ title: () => t('admin.dashboard.title'), robots: 'noindex,nofollow' })

const countedContents = computed(() => {
  const value = stats.value
  if (!value) return 0
  return value.pendingReviews + value.publishedContents + value.rejectedContents
    + value.draftContents + value.archivedContents
})
const publishedRate = computed(() => percentage(stats.value?.publishedContents ?? 0, stats.value?.totalContents ?? 0))
const pendingRate = computed(() => percentage(stats.value?.pendingReviews ?? 0, stats.value?.totalContents ?? 0))
const rejectedRate = computed(() => percentage(stats.value?.rejectedContents ?? 0, stats.value?.totalContents ?? 0))
const reviewAttention = computed(() => (stats.value?.pendingReviews ?? 0) > 0)
const dataConsistent = computed(() => !stats.value || countedContents.value === stats.value.totalContents)

const contentBreakdown = computed(() => [
  { key: 'published', label: t('admin.dashboard.status.published'), value: stats.value?.publishedContents ?? 0, color: 'bg-emerald-500' },
  { key: 'pending', label: t('admin.dashboard.status.pending'), value: stats.value?.pendingReviews ?? 0, color: 'bg-amber-500' },
  { key: 'rejected', label: t('admin.dashboard.status.rejected'), value: stats.value?.rejectedContents ?? 0, color: 'bg-rose-500' },
  { key: 'draft', label: t('admin.dashboard.status.draft'), value: stats.value?.draftContents ?? 0, color: 'bg-blue-500' },
  { key: 'archived', label: t('admin.dashboard.status.archived'), value: stats.value?.archivedContents ?? 0, color: 'bg-slate-400' }
])

const quickActions = computed(() => {
  const actions = [
    { to: '/admin/content', icon: 'i-lucide-file-check-2', title: t('admin.dashboard.quick.review'), description: t('admin.dashboard.quick.reviewHint'), tone: 'bg-[var(--md-custom-color-warning-container)] text-[var(--md-custom-color-on-warning-container)]' },
    { to: '/admin/reports', icon: 'i-lucide-flag', title: t('admin.reports.title'), description: t('admin.reports.description'), tone: 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]' },
    { to: '/admin/users', icon: 'i-lucide-user-round-cog', title: t('admin.dashboard.quick.users'), description: t('admin.dashboard.quick.usersHint'), tone: 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]' }
  ]
  if (isAdministrator.value) actions.push(
    { to: '/admin/commerce/merchant-applications', icon: 'i-lucide-store', title: t('admin.nav.items.merchantApplications'), description: t('admin.merchantApplications.description'), tone: 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]' },
    // 商城待办：钱等着平台处理的三件事，计数写在说明里
    {
      to: '/admin/commerce/after-sales', icon: 'i-lucide-scale', title: t('admin.dashboard.quick.afterSales'),
      description: todoHint(commerceTodo.value.escalated, 'afterSales'), tone: todoTone(commerceTodo.value.escalated)
    },
    {
      to: '/admin/commerce/refunds', icon: 'i-lucide-hand-coins', title: t('admin.dashboard.quick.refunds'),
      description: todoHint(commerceTodo.value.unknownRefunds, 'refunds'), tone: todoTone(commerceTodo.value.unknownRefunds)
    },
    {
      to: '/admin/commerce/withdrawals', icon: 'i-lucide-banknote', title: t('admin.dashboard.quick.withdrawals'),
      description: todoHint(commerceTodo.value.queuedWithdrawals, 'withdrawals'), tone: todoTone(commerceTodo.value.queuedWithdrawals)
    },
    { to: '/admin/growth', icon: 'i-lucide-chart-no-axes-combined', title: t('admin.dashboard.quick.growth'), description: t('admin.dashboard.quick.growthHint'), tone: 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]' },
    {
      to: '/admin/system/storage', icon: 'i-lucide-database-zap', title: t('admin.dashboard.quick.storage'),
      description: t('admin.dashboard.quick.storageHint'), tone: 'bg-[var(--md-custom-color-success-container)] text-[var(--md-custom-color-on-success-container)]'
    }
  )
  return actions
})

function percentage(value: number, total: number): number {
  if (total <= 0) return 0
  return Math.min(100, Math.max(0, Math.round((value / total) * 100)))
}

function formatNumber(value: number | null | undefined): string {
  if (value == null) return '—'
  return new Intl.NumberFormat(locale.value === 'zh-CN' ? 'zh-CN' : 'en-US').format(value)
}

function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat(locale.value === 'zh-CN' ? 'zh-CN' : 'en-US', {
    month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
  }).format(date)
}

function contentTypeLabel(type: ReviewQueueItem['type']): string {
  return t(`admin.dashboard.contentTypes.${type.toLowerCase()}`)
}

function userDisplayName(user: AdminUserView): string {
  return user.nickname?.trim() || user.username?.trim() || `#${user.id}`
}

function userInitial(user: AdminUserView): string {
  return userDisplayName(user).slice(0, 1).toUpperCase()
}

async function reload() {
  try {
    await load()
  } catch (err) {
    if (err instanceof ApiError) err.silent = true
    feedback.error(err instanceof Error ? err : t('admin.common.operationFailed'))
  }
}

onMounted(() => {
  void reload()
  void loadCommerceTodo()
})
</script>

<!-- Material Web components expose native named icon slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section data-testid="admin-dashboard" class="space-y-5 pb-8">
    <PageHeader icon="i-lucide-layout-dashboard" :title="t('admin.dashboard.title')" :description="t('admin.dashboard.subtitle')">
      <template v-if="lastUpdated" #actions>
        <span class="hidden text-xs text-slate-400 lg:inline">{{ t('admin.dashboard.updatedAt', { time: formatDate(lastUpdated) }) }}</span>
      </template>
    </PageHeader>

    <LoadErrorState v-if="error && !stats" compact :message="error" :pending="pending" :retry-label="t('admin.common.reload')" @retry="reload" />

    <div class="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
      <StatCard to="/admin/users" icon="i-lucide-users" tone="blue" :label="t('admin.dashboard.stats.totalUsers')" :value="formatNumber(stats?.totalUsers)" :hint="t('admin.dashboard.stats.totalUsersHint')" />
      <StatCard to="/admin/content?view=all" icon="i-lucide-layers-3" tone="emerald" :label="t('admin.dashboard.stats.totalContents')" :value="formatNumber(stats?.totalContents)" :hint="t('admin.dashboard.stats.totalContentsHint')" />
      <StatCard to="/admin/content" icon="i-lucide-clock-3" tone="amber" :label="t('admin.dashboard.stats.pendingReviews')" :value="formatNumber(stats?.pendingReviews)" :hint="t('admin.dashboard.stats.pendingHint', { rate: pendingRate })" />
      <StatCard to="/admin/content?view=published" icon="i-lucide-badge-check" tone="slate" :label="t('admin.dashboard.stats.published')" :value="formatNumber(stats?.publishedContents)" :hint="t('admin.dashboard.stats.publishedHint', { rate: publishedRate })" />
    </div>

    <div class="grid gap-5 2xl:grid-cols-[minmax(0,1.6fr)_minmax(320px,.75fr)]">
      <section class="overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)]">
        <header class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--md-sys-color-outline-variant)] px-5 py-4">
          <div>
            <div class="flex items-center gap-2"><span class="grid size-8 place-items-center rounded-lg bg-[var(--md-custom-color-warning-container)] text-[var(--md-custom-color-on-warning-container)]"><UIcon name="i-lucide-inbox" class="size-4" /></span><h2 class="font-bold text-[var(--md-sys-color-on-surface)]">{{ t('admin.dashboard.queue.title') }}</h2></div>
            <p class="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.dashboard.queue.subtitle') }}</p>
          </div>
          <NuxtLink to="/admin/content" class="admin-text-link">{{ t('admin.dashboard.queue.openWorkbench') }}<UIcon name="i-lucide-arrow-right" class="size-4" /></NuxtLink>
        </header>

        <div v-if="pending && !pendingContents.length" class="space-y-3 p-5">
          <div v-for="item in 4" :key="item" class="h-14 animate-pulse rounded-xl bg-[var(--md-sys-color-surface-container)]" />
        </div>
        <LoadErrorState v-else-if="queueFailed" compact :message="t('admin.common.operationFailed')" :pending="pending" @retry="reload" />
        <div v-else-if="pendingContents.length" class="divide-y divide-[var(--md-sys-color-outline-variant)]">
          <NuxtLink v-for="item in pendingContents" :key="item.id" :to="{ path: '/admin/content', query: { review: item.id } }" class="group grid gap-3 px-5 py-4 transition hover:bg-[var(--md-sys-color-surface-container)] md:grid-cols-[auto_minmax(0,1fr)_auto]">
            <span class="h-11 w-[72px] overflow-hidden rounded-lg bg-[var(--md-sys-color-surface-container-high)]"><img v-if="item.coverUrl" loading="lazy" decoding="async" :src="item.coverUrl" alt="" class="size-full object-cover"><span v-else class="grid size-full place-items-center text-[var(--md-sys-color-on-surface-variant)]"><UIcon name="i-lucide-image-off" class="size-4" /></span></span>
            <span class="min-w-0"><strong class="block truncate text-sm text-[var(--md-sys-color-on-surface)] group-hover:text-[var(--md-sys-color-primary)]">{{ item.title }}</strong><span class="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-[var(--md-sys-color-on-surface-variant)]"><span>{{ contentTypeLabel(item.type) }}</span><span>{{ item.authorNickname || `@${item.authorUsername}` }}</span><span>{{ formatDate(item.submittedAt) }}</span></span></span>
            <AdminStatusBadge class="self-center" tone="warning" :label="t(`admin.content.subject.${item.subject}`)" />
          </NuxtLink>
        </div>
        <EmptyState v-else plain icon="i-lucide-circle-check-big" :title="t('admin.dashboard.queue.emptyTitle')" :message="t('admin.dashboard.queue.emptyHint')" />
      </section>

      <section class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-5">
        <div class="flex items-start justify-between gap-3"><div><h2 class="font-bold text-[var(--md-sys-color-on-surface)]">{{ t('admin.dashboard.health.title') }}</h2><p class="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.dashboard.health.subtitle') }}</p></div><AdminStatusBadge :tone="reviewAttention ? 'warning' : 'success'" :label="reviewAttention ? t('admin.dashboard.health.attention') : t('admin.dashboard.health.normal')" /></div>
        <div class="mt-6 grid grid-cols-3 gap-3 text-center">
          <div class="rounded-2xl bg-[var(--md-sys-color-surface-container)] p-3"><strong class="block text-xl text-[var(--md-sys-color-on-surface)]">{{ publishedRate }}%</strong><span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.dashboard.health.publishedRate') }}</span></div>
          <div class="rounded-2xl bg-[var(--md-sys-color-surface-container)] p-3"><strong class="block text-xl text-[var(--md-sys-color-on-surface)]">{{ pendingRate }}%</strong><span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.dashboard.health.pendingRate') }}</span></div>
          <div class="rounded-2xl bg-[var(--md-sys-color-surface-container)] p-3"><strong class="block text-xl text-[var(--md-sys-color-on-surface)]">{{ rejectedRate }}%</strong><span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.dashboard.health.rejectedRate') }}</span></div>
        </div>
        <div class="mt-6 space-y-3">
          <div v-for="item in contentBreakdown" :key="item.key">
            <div class="mb-1.5 flex justify-between text-xs"><span class="text-[var(--md-sys-color-on-surface-variant)]">{{ item.label }}</span><strong class="text-[var(--md-sys-color-on-surface)]">{{ formatNumber(item.value) }}</strong></div>
            <div class="h-2 overflow-hidden rounded-full bg-[var(--md-sys-color-surface-container-high)]"><div :class="['h-full rounded-full transition-all', item.color]" :style="{ width: `${percentage(item.value, stats?.totalContents ?? 0)}%` }" /></div>
          </div>
        </div>
        <p v-if="!dataConsistent" class="mt-4 rounded-lg bg-[var(--md-custom-color-warning-container)] p-2.5 text-xs text-[var(--md-custom-color-on-warning-container)]">{{ t('admin.dashboard.health.inconsistent') }}</p>
      </section>
    </div>

    <div class="grid gap-5 xl:grid-cols-2 2xl:grid-cols-[1.05fr_.95fr]">
      <section class="overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)]">
        <header class="flex items-center justify-between border-b border-[var(--md-sys-color-outline-variant)] px-5 py-4"><div><h2 class="font-bold text-[var(--md-sys-color-on-surface)]">{{ t('admin.dashboard.users.title') }}</h2><p class="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.dashboard.users.subtitle') }}</p></div><NuxtLink to="/admin/users" class="admin-text-link">{{ t('admin.dashboard.users.manage') }}<UIcon name="i-lucide-arrow-right" class="size-4" /></NuxtLink></header>
        <div v-if="recentUsers.length" class="divide-y divide-[var(--md-sys-color-outline-variant)]">
          <NuxtLink v-for="user in recentUsers" :key="user.id" :to="`/admin/users/${user.id}`" class="flex items-center gap-3 px-5 py-3.5 transition hover:bg-[var(--md-sys-color-surface-container)]">
            <span class="grid size-9 shrink-0 place-items-center rounded-full bg-[var(--md-sys-color-primary-container)] text-sm font-bold text-[var(--md-sys-color-on-primary-container)]">{{ userInitial(user) }}</span>
            <span class="min-w-0 flex-1"><strong class="block truncate text-sm text-[var(--md-sys-color-on-surface)]">{{ userDisplayName(user) }}</strong><span class="block truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">@{{ user.username || '—' }} · {{ formatDate(user.createdAt) }}</span></span>
            <AdminStatusBadge size="sm" :tone="user.status === 1 ? 'success' : 'danger'" :label="user.status === 1 ? t('admin.users.status.active') : t('admin.users.status.banned')" />
          </NuxtLink>
        </div>
        <EmptyState v-else plain icon="i-lucide-users" :message="t('admin.common.empty')" />
      </section>

      <section class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-5">
        <div><h2 class="font-bold text-[var(--md-sys-color-on-surface)]">{{ t('admin.dashboard.quick.title') }}</h2><p class="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.dashboard.quick.subtitle') }}</p></div>
        <div class="mt-5 grid gap-3 sm:grid-cols-2">
          <NuxtLink v-for="action in quickActions" :key="action.to" :to="action.to" class="group flex min-h-24 items-start gap-3 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container)] p-4 transition-colors hover:bg-[var(--md-sys-color-surface-container-high)]">
            <span :class="['grid size-10 shrink-0 place-items-center rounded-xl', action.tone]"><UIcon :name="action.icon" class="size-5" /></span>
            <span class="min-w-0"><strong class="flex items-center gap-1 text-sm text-[var(--md-sys-color-on-surface)] group-hover:text-[var(--md-sys-color-primary)]">{{ action.title }}<UIcon name="i-lucide-arrow-up-right" class="size-3.5" /></strong><span class="mt-1 block text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]">{{ action.description }}</span></span>
          </NuxtLink>
        </div>
      </section>
    </div>
  </section>
</template>

<style scoped>
.admin-text-link {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  border-radius: var(--md-sys-shape-full);
  padding: 0.375rem 0.75rem;
  margin-inline-end: -0.5rem;
  font-size: 0.75rem;
  font-weight: 700;
  color: var(--md-sys-color-primary);
  text-decoration: none;
  transition: background-color var(--ui-duration-fast) var(--md-motion-emphasized);
}
.admin-text-link:hover {
  background: color-mix(in srgb, var(--md-sys-color-primary) 11%, transparent);
}
</style>
