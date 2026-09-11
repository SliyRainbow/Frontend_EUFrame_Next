<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import PageHeader from '../../components/content/common/PageHeader.vue'
import StatCard from '../../components/admin/StatCard.vue'
import { useAdminDashboard } from '../../composables/admin/useAdminDashboard'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useFeedback } from '../../composables/ui/useFeedback'
import { useSeo } from '../../composables/ui/useSeo'
import type { AdminContentItem } from '../../services/admin/content'
import type { AdminUserView } from '../../services/admin/users'
import { ApiError } from '../../services/http'

definePageMeta({ layout: 'admin', middleware: ['admin'] })

const { t, locale } = useI18n()
const { isAdministrator } = useAuthSession()
const { stats, pendingContents, recentUsers, pending, error, lastUpdated, load } = useAdminDashboard()
const feedback = useFeedback()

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
    { to: '/admin/content', icon: 'i-lucide-file-check-2', title: t('admin.dashboard.quick.review'), description: t('admin.dashboard.quick.reviewHint'), tone: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300' },
    { to: '/admin/users', icon: 'i-lucide-user-round-cog', title: t('admin.dashboard.quick.users'), description: t('admin.dashboard.quick.usersHint'), tone: 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300' }
  ]
  if (isAdministrator.value) actions.push(
    { to: '/admin/growth', icon: 'i-lucide-chart-no-axes-combined', title: t('admin.dashboard.quick.growth'), description: t('admin.dashboard.quick.growthHint'), tone: 'bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300' },
    {
      to: '/admin/system/storage', icon: 'i-lucide-database-zap', title: t('admin.dashboard.quick.storage'),
      description: t('admin.dashboard.quick.storageHint'), tone: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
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

function contentTypeLabel(type: AdminContentItem['type']): string {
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

onMounted(() => { if (!stats.value) void reload() })
</script>

<!-- Material Web components expose native named icon slots. -->
<!-- eslint-disable vue/no-deprecated-slot-attribute -->
<template>
  <section data-testid="admin-dashboard" class="space-y-5 pb-8">
    <PageHeader icon="i-lucide-layout-dashboard" :title="t('admin.dashboard.title')" :description="t('admin.dashboard.subtitle')">
      <template #actions>
        <div class="flex items-center gap-3">
          <span v-if="lastUpdated" class="hidden text-xs text-slate-400 lg:inline">{{ t('admin.dashboard.updatedAt', { time: formatDate(lastUpdated) }) }}</span>
          <md-outlined-button type="button" :disabled="pending" @click="reload">
            <UIcon slot="icon" name="i-lucide-refresh-cw" :class="pending ? 'animate-spin' : ''" />
            {{ t('admin.common.refresh') }}
          </md-outlined-button>
        </div>
      </template>
    </PageHeader>

    <div v-if="error && !stats" class="flex items-center justify-between gap-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-300">
      <span class="flex items-center gap-2"><UIcon name="i-lucide-circle-alert" class="size-5" />{{ error }}</span>
      <md-text-button type="button" @click="reload">{{ t('admin.common.reload') }}</md-text-button>
    </div>

    <div class="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
      <StatCard icon="i-lucide-users" tone="blue" :label="t('admin.dashboard.stats.totalUsers')" :value="formatNumber(stats?.totalUsers)" :hint="t('admin.dashboard.stats.totalUsersHint')" />
      <StatCard icon="i-lucide-layers-3" tone="emerald" :label="t('admin.dashboard.stats.totalContents')" :value="formatNumber(stats?.totalContents)" :hint="t('admin.dashboard.stats.totalContentsHint')" />
      <StatCard icon="i-lucide-clock-3" tone="amber" :label="t('admin.dashboard.stats.pendingReviews')" :value="formatNumber(stats?.pendingReviews)" :hint="t('admin.dashboard.stats.pendingHint', { rate: pendingRate })" />
      <StatCard icon="i-lucide-badge-check" tone="slate" :label="t('admin.dashboard.stats.published')" :value="formatNumber(stats?.publishedContents)" :hint="t('admin.dashboard.stats.publishedHint', { rate: publishedRate })" />
    </div>

    <div class="grid gap-5 2xl:grid-cols-[minmax(0,1.6fr)_minmax(320px,.75fr)]">
      <section class="overflow-hidden rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)]">
        <header class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--md-sys-color-outline-variant)] px-5 py-4">
          <div>
            <div class="flex items-center gap-2"><span class="grid size-8 place-items-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-300"><UIcon name="i-lucide-inbox" class="size-4" /></span><h2 class="font-bold text-slate-900 dark:text-white">{{ t('admin.dashboard.queue.title') }}</h2></div>
            <p class="mt-1 text-xs text-slate-500">{{ t('admin.dashboard.queue.subtitle') }}</p>
          </div>
          <NuxtLink to="/admin/content" class="admin-text-link">{{ t('admin.dashboard.queue.openWorkbench') }}<UIcon name="i-lucide-arrow-right" class="size-4" /></NuxtLink>
        </header>

        <div v-if="pending && !pendingContents.length" class="space-y-3 p-5">
          <div v-for="item in 4" :key="item" class="h-14 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
        </div>
        <div v-else-if="pendingContents.length" class="divide-y divide-slate-100 dark:divide-slate-800">
          <NuxtLink v-for="item in pendingContents" :key="item.id" to="/admin/content" class="group grid gap-3 px-5 py-4 transition hover:bg-slate-50 dark:hover:bg-slate-800/50 md:grid-cols-[auto_minmax(0,1fr)_auto]">
            <span class="h-11 w-[72px] overflow-hidden rounded-lg bg-slate-100 dark:bg-slate-800"><img v-if="item.coverUrl" :src="item.coverUrl" alt="" class="size-full object-cover"><span v-else class="grid size-full place-items-center text-slate-400"><UIcon name="i-lucide-image-off" class="size-4" /></span></span>
            <span class="min-w-0"><strong class="block truncate text-sm text-slate-800 group-hover:text-blue-600 dark:text-slate-100">{{ item.title }}</strong><span class="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-400"><span>{{ contentTypeLabel(item.type) }}</span><span>{{ item.authorNickname || `@${item.authorUsername}` }}</span><span>{{ formatDate(item.createdAt) }}</span></span></span>
            <span class="self-center rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">{{ t('admin.dashboard.status.pending') }}</span>
          </NuxtLink>
        </div>
        <div v-else class="grid min-h-64 place-items-center p-8 text-center">
          <div><span class="mx-auto grid size-14 place-items-center rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-300"><UIcon name="i-lucide-circle-check-big" class="size-7" /></span><h3 class="mt-3 font-bold text-slate-800 dark:text-slate-100">{{ t('admin.dashboard.queue.emptyTitle') }}</h3><p class="mt-1 text-sm text-slate-500">{{ t('admin.dashboard.queue.emptyHint') }}</p></div>
        </div>
      </section>

      <section class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-5">
        <div class="flex items-start justify-between gap-3"><div><h2 class="font-bold text-slate-900 dark:text-white">{{ t('admin.dashboard.health.title') }}</h2><p class="mt-1 text-xs text-slate-500">{{ t('admin.dashboard.health.subtitle') }}</p></div><span :class="['rounded-full px-2.5 py-1 text-xs font-semibold', reviewAttention ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300']">{{ reviewAttention ? t('admin.dashboard.health.attention') : t('admin.dashboard.health.normal') }}</span></div>
        <div class="mt-6 grid grid-cols-3 gap-3 text-center">
          <div class="rounded-2xl bg-slate-50 p-3 dark:bg-slate-800/60"><strong class="block text-xl text-slate-900 dark:text-white">{{ publishedRate }}%</strong><span class="text-xs text-slate-500">{{ t('admin.dashboard.health.publishedRate') }}</span></div>
          <div class="rounded-2xl bg-slate-50 p-3 dark:bg-slate-800/60"><strong class="block text-xl text-slate-900 dark:text-white">{{ pendingRate }}%</strong><span class="text-xs text-slate-500">{{ t('admin.dashboard.health.pendingRate') }}</span></div>
          <div class="rounded-2xl bg-slate-50 p-3 dark:bg-slate-800/60"><strong class="block text-xl text-slate-900 dark:text-white">{{ rejectedRate }}%</strong><span class="text-xs text-slate-500">{{ t('admin.dashboard.health.rejectedRate') }}</span></div>
        </div>
        <div class="mt-6 space-y-3">
          <div v-for="item in contentBreakdown" :key="item.key">
            <div class="mb-1.5 flex justify-between text-xs"><span class="text-slate-500">{{ item.label }}</span><strong class="text-slate-700 dark:text-slate-200">{{ formatNumber(item.value) }}</strong></div>
            <div class="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div :class="['h-full rounded-full transition-all', item.color]" :style="{ width: `${percentage(item.value, stats?.totalContents ?? 0)}%` }" /></div>
          </div>
        </div>
        <p v-if="!dataConsistent" class="mt-4 rounded-lg bg-amber-50 p-2 text-xs text-amber-700 dark:bg-amber-950/30 dark:text-amber-300">{{ t('admin.dashboard.health.inconsistent') }}</p>
      </section>
    </div>

    <div class="grid gap-5 xl:grid-cols-2 2xl:grid-cols-[1.05fr_.95fr]">
      <section class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)]">
        <header class="flex items-center justify-between border-b border-[var(--md-sys-color-outline-variant)] px-5 py-4"><div><h2 class="font-bold text-slate-900 dark:text-white">{{ t('admin.dashboard.users.title') }}</h2><p class="mt-1 text-xs text-slate-500">{{ t('admin.dashboard.users.subtitle') }}</p></div><NuxtLink to="/admin/users" class="admin-text-link">{{ t('admin.dashboard.users.manage') }}<UIcon name="i-lucide-arrow-right" class="size-4" /></NuxtLink></header>
        <div v-if="recentUsers.length" class="divide-y divide-slate-100 dark:divide-slate-800">
          <NuxtLink v-for="user in recentUsers" :key="user.id" :to="`/admin/users/${user.id}`" class="flex items-center gap-3 px-5 py-3.5 transition hover:bg-slate-50 dark:hover:bg-slate-800/50">
            <span class="grid size-9 shrink-0 place-items-center rounded-full bg-blue-50 text-sm font-bold text-blue-700 dark:bg-blue-950/40 dark:text-blue-300">{{ userInitial(user) }}</span>
            <span class="min-w-0 flex-1"><strong class="block truncate text-sm text-slate-800 dark:text-slate-100">{{ userDisplayName(user) }}</strong><span class="block truncate text-xs text-slate-400">@{{ user.username || '—' }} · {{ formatDate(user.createdAt) }}</span></span>
            <span :class="['rounded-full px-2 py-1 text-[11px] font-semibold', user.status === 1 ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300']">{{ user.status === 1 ? t('admin.users.status.active') : t('admin.users.status.banned') }}</span>
          </NuxtLink>
        </div>
        <div v-else class="grid min-h-52 place-items-center text-sm text-slate-400">{{ t('admin.common.empty') }}</div>
      </section>

      <section class="rounded-[var(--md-sys-shape-extra-large)] bg-[var(--md-sys-color-surface-container-low)] p-5">
        <div><h2 class="font-bold text-slate-900 dark:text-white">{{ t('admin.dashboard.quick.title') }}</h2><p class="mt-1 text-xs text-slate-500">{{ t('admin.dashboard.quick.subtitle') }}</p></div>
        <div class="mt-5 grid gap-3 sm:grid-cols-2">
          <NuxtLink v-for="action in quickActions" :key="action.to" :to="action.to" class="group flex min-h-28 items-start gap-3 rounded-[var(--md-sys-shape-large)] bg-[var(--md-sys-color-surface-container)] p-4 transition-colors hover:bg-[var(--md-sys-color-surface-container-high)]">
            <span :class="['grid size-10 shrink-0 place-items-center rounded-xl', action.tone]"><UIcon :name="action.icon" class="size-5" /></span>
            <span class="min-w-0"><strong class="flex items-center gap-1 text-sm text-slate-800 group-hover:text-blue-600 dark:text-slate-100">{{ action.title }}<UIcon name="i-lucide-arrow-up-right" class="size-3.5" /></strong><span class="mt-1 block text-xs leading-5 text-slate-500">{{ action.description }}</span></span>
          </NuxtLink>
        </div>
      </section>
    </div>
  </section>
</template>

<style scoped>
.admin-text-link { display: inline-flex; align-items: center; gap: .25rem; font-size: .75rem; font-weight: 700; color: rgb(37 99 235); }
.admin-text-link:hover { text-decoration: underline; }
</style>
