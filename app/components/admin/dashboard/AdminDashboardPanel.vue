<script setup lang="ts">
/**
 * 管理后台工作台仪表盘面板。
 *
 * 汇总全站核心资产统计、跨模块待处理队列（复用 `useAdminNavBadges` 单次聚合计数，零额外扇出请求）、
 * 内容状态健康分布、最新注册用户与角色感知的快捷管理入口。
 */
import { computed, onMounted } from 'vue'
import { useI18n } from '#imports'
import PageHeader from '../../ui/PageHeader.vue'
import StatusBadge from '../../ui/StatusBadge.vue'
import StatCard from '../StatCard.vue'
import EmptyState from '../../ui/EmptyState.vue'
import LoadErrorState from '../../ui/LoadErrorState.vue'
import { useAdminDashboard } from '../../../composables/admin/useAdminDashboard'
import { useAdminNavBadges } from '../../../composables/admin/useAdminNavBadges'
import { useAuthSession } from '../../../composables/auth/useAuthSession'
import { useFeedback } from '../../../composables/ui/useFeedback'
import type { ReviewQueueItem } from '../../../features/content/model/review'
import type { AdminUserView } from '../../../features/user/api/admin'
import { ApiError } from '../../../services/http'
import { formatBusinessTimestamp } from '../../../utils/dateTime'
import { resolveErrorMessage } from '../../../utils/errorMessage'

const { t, locale } = useI18n()
const { isAdministrator } = useAuthSession()
const { stats, pendingContents, recentUsers, pending, error, queueFailed, lastUpdated, load } = useAdminDashboard()
const navBadges = useAdminNavBadges()
const feedback = useFeedback()
const errorMessage = computed(() => (error.value ? resolveErrorMessage(error.value, t, 'api.admin.fetchAdminDashboardStats') : ''))

function todoHint(count: number | undefined, key: 'afterSales' | 'refunds' | 'withdrawals'): string {
  if (count === undefined) return t(`admin.dashboard.quick.${key}Hint`)
  return count > 0 ? t(`admin.dashboard.quick.${key}Pending`, { count }) : t(`admin.dashboard.quick.${key}Clear`)
}

function todoTone(count: number | undefined): string {
  return (count ?? 0) > 0
    ? 'bg-[var(--md-custom-color-warning-container)] text-[var(--md-custom-color-on-warning-container)]'
    : 'bg-[var(--md-custom-color-success-container)] text-[var(--md-custom-color-on-success-container)]'
}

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

interface DashboardTodoCard {
  key: string
  to: string
  icon: string
  title: string
  hint: string
  count: number
}

const todoItems = computed<DashboardTodoCard[]>(() => {
  const counts = navBadges.counts?.value
  const pendingWorks = stats.value?.pendingReviews ?? counts?.content ?? 0
  const items: DashboardTodoCard[] = [
    {
      key: 'works',
      to: '/admin/content?view=queue',
      icon: 'i-lucide-file-check-2',
      title: t('admin.dashboard.todos.works'),
      hint: t('admin.dashboard.todos.worksHint'),
      count: pendingWorks
    },
    {
      key: 'topics',
      to: '/admin/forum?status=PENDING',
      icon: 'i-lucide-messages-square',
      title: t('admin.dashboard.todos.topics'),
      hint: t('admin.dashboard.todos.topicsHint'),
      count: counts?.forumTopics ?? 0
    },
    {
      key: 'comments',
      to: '/admin/comments?status=pending',
      icon: 'i-lucide-message-square-text',
      title: t('admin.dashboard.todos.comments'),
      hint: t('admin.dashboard.todos.commentsHint'),
      count: counts?.comments ?? 0
    },
    {
      key: 'reports',
      to: '/admin/reports',
      icon: 'i-lucide-flag',
      title: t('admin.dashboard.todos.reports'),
      hint: t('admin.dashboard.todos.reportsHint'),
      count: navBadges.openReports?.value ?? 0
    }
  ]

  if (isAdministrator.value) {
    const merchants = counts?.merchantApplications ?? 0
    const products = counts?.products ?? 0
    const afterSales = counts?.afterSales ?? 0
    const refunds = counts?.refunds ?? 0
    const withdrawals = counts?.withdrawals ?? 0
    items.push(
      {
        key: 'moderatorApps',
        to: '/admin/forum/moderators',
        icon: 'i-lucide-user-check',
        title: t('admin.dashboard.todos.moderatorApps'),
        hint: t('admin.dashboard.todos.moderatorAppsHint'),
        count: counts?.moderatorApplications ?? 0
      },
      {
        key: 'commerceSupply',
        to: products > 0 && merchants === 0
          ? '/admin/commerce/products'
          : '/admin/commerce/merchant-applications',
        icon: 'i-lucide-store',
        title: t('admin.dashboard.todos.commerceSupply'),
        hint: t('admin.dashboard.todos.commerceSupplyHint', { merchants, products }),
        count: merchants + products
      },
      {
        key: 'afterSales',
        to: '/admin/commerce/after-sales',
        icon: 'i-lucide-scale',
        title: t('admin.dashboard.quick.afterSales'),
        hint: t('admin.dashboard.quick.afterSalesPending', { count: afterSales }),
        count: afterSales
      },
      {
        key: 'refunds',
        to: '/admin/commerce/refunds',
        icon: 'i-lucide-hand-coins',
        title: t('admin.dashboard.quick.refunds'),
        hint: t('admin.dashboard.quick.refundsPending', { count: refunds }),
        count: refunds
      },
      {
        key: 'withdrawals',
        to: '/admin/commerce/withdrawals',
        icon: 'i-lucide-banknote',
        title: t('admin.dashboard.quick.withdrawals'),
        hint: t('admin.dashboard.quick.withdrawalsPending', { count: withdrawals }),
        count: withdrawals
      }
    )
  }

  return items
})

const totalPendingTodos = computed(() => todoItems.value.reduce((sum, item) => sum + item.count, 0))

const contentBreakdown = computed(() => [
  { key: 'published', label: t('admin.dashboard.status.published'), value: stats.value?.publishedContents ?? 0, color: 'bg-[var(--md-custom-color-success)]' },
  { key: 'pending', label: t('admin.dashboard.status.pending'), value: stats.value?.pendingReviews ?? 0, color: 'bg-[var(--md-custom-color-warning)]' },
  { key: 'rejected', label: t('admin.dashboard.status.rejected'), value: stats.value?.rejectedContents ?? 0, color: 'bg-[var(--md-sys-color-error)]' },
  { key: 'draft', label: t('admin.dashboard.status.draft'), value: stats.value?.draftContents ?? 0, color: 'bg-[var(--md-sys-color-primary)]' },
  { key: 'archived', label: t('admin.dashboard.status.archived'), value: stats.value?.archivedContents ?? 0, color: 'bg-[var(--md-sys-color-outline)]' }
])

const quickActions = computed(() => {
  const counts = navBadges.counts?.value
  const actions = [
    { to: '/admin/operations/curation', icon: 'i-lucide-gallery-horizontal-end', title: t('admin.nav.items.heroPicks'), description: t('admin.heroPicks.description'), tone: 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]' },
    { to: '/admin/system/announcement', icon: 'i-lucide-megaphone', title: t('admin.system.entries.announcement.title'), description: t('admin.system.entries.announcement.desc'), tone: 'bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)]' },
    { to: '/admin/comments?scope=commerce', icon: 'i-lucide-shopping-bag', title: t('admin.nav.items.evaluations'), description: t('admin.evaluations.description'), tone: 'bg-[var(--md-custom-color-warning-container)] text-[var(--md-custom-color-on-warning-container)]' },
    { to: '/admin/users', icon: 'i-lucide-user-round-cog', title: t('admin.dashboard.quick.users'), description: t('admin.dashboard.quick.usersHint'), tone: 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]' }
  ]
  if (isAdministrator.value) {
    actions.push(
      { to: '/admin/commerce/merchant-applications', icon: 'i-lucide-store', title: t('admin.nav.items.merchantApplications'), description: t('admin.merchantApplications.description'), tone: 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]' },
      {
        to: '/admin/commerce/after-sales',
        icon: 'i-lucide-scale',
        title: t('admin.dashboard.quick.afterSales'),
        description: todoHint(counts?.afterSales, 'afterSales'),
        tone: todoTone(counts?.afterSales)
      },
      {
        to: '/admin/commerce/refunds',
        icon: 'i-lucide-hand-coins',
        title: t('admin.dashboard.quick.refunds'),
        description: todoHint(counts?.refunds, 'refunds'),
        tone: todoTone(counts?.refunds)
      },
      {
        to: '/admin/commerce/withdrawals',
        icon: 'i-lucide-banknote',
        title: t('admin.dashboard.quick.withdrawals'),
        description: todoHint(counts?.withdrawals, 'withdrawals'),
        tone: todoTone(counts?.withdrawals)
      },
      { to: '/admin/operations/growth', icon: 'i-lucide-chart-no-axes-combined', title: t('admin.dashboard.quick.growth'), description: t('admin.dashboard.quick.growthHint'), tone: 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]' },
      {
        to: '/admin/system',
        icon: 'i-lucide-settings',
        title: t('admin.nav.items.systemSettings'),
        description: t('admin.system.subtitle'),
        tone: 'bg-[var(--md-custom-color-success-container)] text-[var(--md-custom-color-on-success-container)]'
      }
    )
  }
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
    await Promise.all([load(), navBadges.refresh?.()])
  } catch (err) {
    if (err instanceof ApiError) err.silent = true
    feedback.error(err instanceof Error ? err : t('admin.common.operationFailed'))
  }
}

onMounted(() => {
  void load().catch((err) => {
    if (err instanceof ApiError) err.silent = true
    feedback.error(err instanceof Error ? err : t('admin.common.operationFailed'))
  })
  void navBadges.ensureLoaded?.()
})
</script>

<!-- Material Web components expose native named icon slots. -->
<template>
  <section data-testid="admin-dashboard" class="space-y-5 pb-8">
    <PageHeader icon="i-lucide-layout-dashboard" :title="t('admin.dashboard.title')" :description="t('admin.dashboard.subtitle')">
      <template v-if="lastUpdated" #actions>
        <span class="hidden text-xs text-[var(--md-sys-color-on-surface-variant)] lg:inline">{{ t('admin.dashboard.updatedAt', { time: formatBusinessTimestamp(lastUpdated, { locale: locale === 'zh-CN' ? 'zh-CN' : 'en-US', preset: 'compactMonthDayTime' }) }) }}</span>
      </template>
    </PageHeader>

    <LoadErrorState v-if="error && !stats" compact :message="errorMessage" :pending="pending" :retry-label="t('admin.common.reload')" @retry="reload" />

    <div class="grid gap-3.5 sm:grid-cols-2 2xl:grid-cols-4">
      <StatCard to="/admin/users" icon="i-lucide-users" tone="blue" :label="t('admin.dashboard.stats.totalUsers')" :value="formatNumber(stats?.totalUsers)" :hint="t('admin.dashboard.stats.totalUsersHint')" />
      <StatCard to="/admin/content?view=all" icon="i-lucide-layers-3" tone="emerald" :label="t('admin.dashboard.stats.totalContents')" :value="formatNumber(stats?.totalContents)" :hint="t('admin.dashboard.stats.totalContentsHint')" />
      <StatCard to="/admin/content?view=queue" icon="i-lucide-clock-3" tone="amber" :label="t('admin.dashboard.stats.pendingReviews')" :value="formatNumber(stats?.pendingReviews)" :hint="t('admin.dashboard.stats.pendingHint', { rate: pendingRate })" />
      <StatCard to="/admin/content?view=published" icon="i-lucide-badge-check" tone="slate" :label="t('admin.dashboard.stats.published')" :value="formatNumber(stats?.publishedContents)" :hint="t('admin.dashboard.stats.publishedHint', { rate: publishedRate })" />
    </div>

    <section data-testid="admin-dashboard-todos" class="admin-surface-card p-5">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div class="flex items-center gap-2">
            <span class="grid size-8 place-items-center rounded-xl bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]">
              <UIcon name="i-lucide-list-todo" class="size-4" />
            </span>
            <h2 class="font-bold text-[var(--md-sys-color-on-surface)]">
              {{ t('admin.dashboard.todos.title') }}
            </h2>
          </div>
          <p class="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('admin.dashboard.todos.subtitle') }}
          </p>
        </div>
        <StatusBadge
          :tone="totalPendingTodos > 0 ? 'warning' : 'success'"
          :label="totalPendingTodos > 0 ? t('admin.dashboard.todos.pendingBadge', { count: totalPendingTodos }) : t('admin.dashboard.todos.allClear')"
        />
      </div>

      <div :class="['mt-4 grid gap-2.5 sm:grid-cols-2', isAdministrator ? 'lg:grid-cols-3' : 'lg:grid-cols-4']">
        <NuxtLink
          v-for="item in todoItems"
          :key="item.key"
          :to="item.to"
          :data-testid="`admin-dashboard-todo-${item.key}`"
          class="group flex flex-col justify-between gap-3 rounded-2xl bg-[var(--md-sys-color-surface-container)] p-3.5 no-underline transition-colors hover:bg-[var(--md-sys-color-surface-container-high)]"
        >
          <div class="flex items-center justify-between gap-2">
            <span
              :class="[
                'grid size-9 shrink-0 place-items-center rounded-xl transition-colors',
                item.count > 0
                  ? 'bg-[var(--md-custom-color-warning-container)] text-[var(--md-custom-color-on-warning-container)]'
                  : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)]'
              ]"
            >
              <UIcon :name="item.icon" class="size-4" />
            </span>
            <span
              :class="[
                'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-extrabold tabular-nums',
                item.count > 0
                  ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                  : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)]'
              ]"
            >
              {{ formatNumber(item.count) }}
            </span>
          </div>
          <div class="min-w-0">
            <strong class="flex items-center gap-1 text-sm text-[var(--md-sys-color-on-surface)] group-hover:text-[var(--md-sys-color-primary)]">
              <span class="truncate">{{ item.title }}</span>
              <UIcon name="i-lucide-arrow-up-right" class="size-3.5 shrink-0 opacity-70 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </strong>
            <span class="mt-0.5 block truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ item.count > 0 ? item.hint : t('admin.dashboard.todos.clearHint') }}
            </span>
          </div>
        </NuxtLink>
      </div>
    </section>

    <div class="grid gap-4 2xl:grid-cols-[minmax(0,1.6fr)_minmax(320px,.75fr)]">
      <section class="admin-surface-card overflow-hidden">
        <header class="admin-panel-header flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div>
            <div class="flex items-center gap-2">
              <span class="grid size-8 place-items-center rounded-xl bg-[var(--md-custom-color-warning-container)] text-[var(--md-custom-color-on-warning-container)]"><UIcon name="i-lucide-inbox" class="size-4" /></span><h2 class="font-bold text-[var(--md-sys-color-on-surface)]">
                {{ t('admin.dashboard.queue.title') }}
              </h2>
            </div>
            <p class="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('admin.dashboard.queue.subtitle') }}
            </p>
          </div>
          <NuxtLink to="/admin/content?view=queue" class="admin-text-link">{{ t('admin.dashboard.queue.openWorkbench') }}<UIcon name="i-lucide-arrow-right" class="size-4" /></NuxtLink>
        </header>

        <div v-if="pending && !pendingContents.length" class="space-y-3 p-5">
          <div v-for="item in 4" :key="item" class="h-14 animate-pulse rounded-xl bg-[var(--md-sys-color-surface-container)]" />
        </div>
        <LoadErrorState v-else-if="queueFailed" compact :message="t('admin.common.operationFailed')" :pending="pending" @retry="reload" />
        <div v-else-if="pendingContents.length" class="admin-panel-list">
          <NuxtLink v-for="item in pendingContents" :key="item.id" :to="{ path: '/admin/content', query: { review: item.id } }" class="group grid gap-3 px-5 py-3.5 no-underline transition hover:bg-[var(--md-sys-color-surface-container)] md:grid-cols-[auto_minmax(0,1fr)_auto]">
            <span class="h-11 w-[72px] overflow-hidden rounded-lg bg-[var(--md-sys-color-surface-container-high)]"><img v-if="item.coverUrl" loading="lazy" decoding="async" :src="item.coverUrl" alt="" class="size-full object-cover"><span v-else class="grid size-full place-items-center text-[var(--md-sys-color-on-surface-variant)]"><UIcon name="i-lucide-image-off" class="size-4" /></span></span>
            <span class="min-w-0"><strong class="block truncate text-sm text-[var(--md-sys-color-on-surface)] group-hover:text-[var(--md-sys-color-primary)]">{{ item.title }}</strong><span class="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-[var(--md-sys-color-on-surface-variant)]"><span>{{ contentTypeLabel(item.type) }}</span><span>{{ item.authorNickname || `@${item.authorUsername}` }}</span><span>{{ formatBusinessTimestamp(item.submittedAt, { locale: locale === 'zh-CN' ? 'zh-CN' : 'en-US', preset: 'compactMonthDayTime' }) }}</span></span></span>
            <StatusBadge class="self-center" tone="warning" :label="t(`admin.content.subject.${item.subject}`)" />
          </NuxtLink>
        </div>
        <EmptyState v-else plain icon="i-lucide-circle-check-big" :title="t('admin.dashboard.queue.emptyTitle')" :message="t('admin.dashboard.queue.emptyHint')" />
      </section>

      <section class="admin-surface-card p-5">
        <div class="flex items-start justify-between gap-3">
          <div>
            <h2 class="font-bold text-[var(--md-sys-color-on-surface)]">
              {{ t('admin.dashboard.health.title') }}
            </h2><p class="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('admin.dashboard.health.subtitle') }}
            </p>
          </div><StatusBadge :tone="reviewAttention ? 'warning' : 'success'" :label="reviewAttention ? t('admin.dashboard.health.attention') : t('admin.dashboard.health.normal')" />
        </div>
        <div class="mt-5 grid grid-cols-1 gap-2.5 text-center sm:grid-cols-3">
          <div class="rounded-2xl bg-[var(--md-sys-color-surface-container)] p-3">
            <strong class="block text-xl text-[var(--md-sys-color-on-surface)]">{{ publishedRate }}%</strong><span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.dashboard.health.publishedRate') }}</span>
          </div>
          <div class="rounded-2xl bg-[var(--md-sys-color-surface-container)] p-3">
            <strong class="block text-xl text-[var(--md-sys-color-on-surface)]">{{ pendingRate }}%</strong><span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.dashboard.health.pendingRate') }}</span>
          </div>
          <div class="rounded-2xl bg-[var(--md-sys-color-surface-container)] p-3">
            <strong class="block text-xl text-[var(--md-sys-color-on-surface)]">{{ rejectedRate }}%</strong><span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">{{ t('admin.dashboard.health.rejectedRate') }}</span>
          </div>
        </div>
        <div class="mt-5 space-y-3">
          <div v-for="item in contentBreakdown" :key="item.key">
            <div class="mb-1.5 flex justify-between text-xs">
              <span class="text-[var(--md-sys-color-on-surface-variant)]">{{ item.label }}</span><strong class="text-[var(--md-sys-color-on-surface)]">{{ formatNumber(item.value) }}</strong>
            </div>
            <div class="h-2 overflow-hidden rounded-full bg-[var(--md-sys-color-surface-container-high)]">
              <div :class="['h-full rounded-full transition-all', item.color]" :style="{ width: `${percentage(item.value, stats?.totalContents ?? 0)}%` }" />
            </div>
          </div>
        </div>
        <p v-if="!dataConsistent" class="mt-4 rounded-xl bg-[var(--md-custom-color-warning-container)] p-2.5 text-xs text-[var(--md-custom-color-on-warning-container)]">
          {{ t('admin.dashboard.health.inconsistent') }}
        </p>
      </section>
    </div>

    <div class="grid gap-4 xl:grid-cols-2 2xl:grid-cols-[1.05fr_.95fr]">
      <section class="admin-surface-card overflow-hidden">
        <header class="admin-panel-header flex items-center justify-between px-5 py-4">
          <div>
            <h2 class="font-bold text-[var(--md-sys-color-on-surface)]">
              {{ t('admin.dashboard.users.title') }}
            </h2><p class="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('admin.dashboard.users.subtitle') }}
            </p>
          </div><NuxtLink to="/admin/users" class="admin-text-link">{{ t('admin.dashboard.users.manage') }}<UIcon name="i-lucide-arrow-right" class="size-4" /></NuxtLink>
        </header>
        <div v-if="recentUsers.length" class="admin-panel-list">
          <NuxtLink v-for="user in recentUsers" :key="user.id" :to="`/admin/users/${user.id}`" class="flex items-center gap-3 px-5 py-3 no-underline transition hover:bg-[var(--md-sys-color-surface-container)]">
            <span class="grid size-9 shrink-0 place-items-center rounded-full bg-[var(--md-sys-color-primary-container)] text-sm font-bold text-[var(--md-sys-color-on-primary-container)]">{{ userInitial(user) }}</span>
            <span class="min-w-0 flex-1"><strong class="block truncate text-sm text-[var(--md-sys-color-on-surface)]">{{ userDisplayName(user) }}</strong><span class="block truncate text-xs text-[var(--md-sys-color-on-surface-variant)]">@{{ user.username || '—' }} · {{ formatBusinessTimestamp(user.createdAt, { locale: locale === 'zh-CN' ? 'zh-CN' : 'en-US', preset: 'compactMonthDayTime' }) }}</span></span>
            <StatusBadge size="sm" :tone="user.status === 1 ? 'success' : 'danger'" :label="user.status === 1 ? t('admin.users.status.active') : t('admin.users.status.banned')" />
          </NuxtLink>
        </div>
        <EmptyState v-else plain icon="i-lucide-users" :message="t('admin.common.empty')" />
      </section>

      <section class="admin-surface-card p-5">
        <div>
          <h2 class="font-bold text-[var(--md-sys-color-on-surface)]">
            {{ t('admin.dashboard.quick.title') }}
          </h2><p class="mt-1 text-xs text-[var(--md-sys-color-on-surface-variant)]">
            {{ t('admin.dashboard.quick.subtitle') }}
          </p>
        </div>
        <div class="mt-4 grid gap-2.5 sm:grid-cols-2">
          <NuxtLink v-for="action in quickActions" :key="action.to" :to="action.to" class="group flex min-h-20 items-start gap-3 rounded-2xl bg-[var(--md-sys-color-surface-container)] p-3.5 no-underline transition-colors hover:bg-[var(--md-sys-color-surface-container-high)]">
            <span :class="['grid size-10 shrink-0 place-items-center rounded-xl', action.tone]"><UIcon :name="action.icon" class="size-5" /></span>
            <span class="min-w-0"><strong class="flex items-center gap-1 text-sm text-[var(--md-sys-color-on-surface)] group-hover:text-[var(--md-sys-color-primary)]">{{ action.title }}<UIcon name="i-lucide-arrow-up-right" class="size-3.5" /></strong><span class="mt-1 block text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]">{{ action.description }}</span></span>
          </NuxtLink>
        </div>
      </section>
    </div>
  </section>
</template>

<style scoped>
.admin-panel-header {
  border-bottom: 1px solid rgba(121, 116, 126, 0.16);
}

.admin-panel-list > :not(:first-child) {
  border-top: 1px solid rgba(121, 116, 126, 0.14);
}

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
  background: rgba(103, 80, 164, 0.1);
}

@supports (color: color-mix(in srgb, red, blue)) {
  .admin-panel-header {
    border-bottom-color: color-mix(in srgb, var(--md-sys-color-outline-variant) 42%, transparent);
  }

  .admin-panel-list > :not(:first-child) {
    border-top-color: color-mix(in srgb, var(--md-sys-color-outline-variant) 36%, transparent);
  }

  .admin-text-link:hover {
    background: color-mix(in srgb, var(--md-sys-color-primary) 11%, transparent);
  }
}
</style>
