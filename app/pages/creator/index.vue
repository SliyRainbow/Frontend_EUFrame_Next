<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { definePageMeta, useI18n, useRouter } from '#imports'
import CreatorMobileTabs from '../../components/creator/CreatorMobileTabs.vue'
import CreatorOverviewCharts from '../../components/creator/CreatorOverviewCharts.vue'
import { useCreatorDashboard } from '../../composables/content/useCreatorDashboard'
import { useSeo } from '../../composables/ui/useSeo'
import { resolveCreatorWorkRoute } from '../../features/content/presentation/article-detail-route'
import { CONTENT_TYPE_ICONS } from '../../features/content/presentation/content-type-icons'
import type { CreatorWorkItem, CreatorWorkStatus } from '../../features/content/api/content-creator-dashboard'


definePageMeta({ layout: 'default', layoutProps: { mode: 'creator' }, middleware: 'auth' })

const { t, locale } = useI18n()
const router = useRouter()
const { dashboard, pending, error, hasWorks, load } = useCreatorDashboard()

useSeo({
  title: () => t('creator.dashboard.seoTitle'),
  description: () => t('creator.dashboard.seoDescription'),
  robots: 'noindex,nofollow'
})

const published = computed(() => dashboard.value?.statusCounts.PUBLISHED ?? 0)
const inReview = computed(() => dashboard.value?.statusCounts.IN_REVIEW ?? 0)
const drafts = computed(() => (dashboard.value?.statusCounts.DRAFT ?? 0) + (dashboard.value?.statusCounts.REJECTED ?? 0))
const totalWorks = computed(() => dashboard.value ? Object.values(dashboard.value.statusCounts).reduce((sum, value) => sum + value, 0) : 0)
const updatedAt = computed(() => formatDate(dashboard.value?.generatedAt, true))

const summaryMetrics = computed(() => [
  { key: 'published', label: t('creator.dashboard.summary.published'), value: published.value },
  { key: 'review', label: t('creator.dashboard.summary.inReview'), value: inReview.value },
  { key: 'drafts', label: t('creator.dashboard.summary.toImprove'), value: drafts.value },
  { key: 'views', label: t('creator.dashboard.summary.views'), value: dashboard.value?.totals.totalViews ?? 0 },
  { key: 'likes', label: t('creator.dashboard.summary.likes'), value: dashboard.value?.totals.totalLikes ?? 0 }
])

function formatNumber(value: number): string {
  return new Intl.NumberFormat(locale.value).format(value)
}

function formatDate(value?: string | null, withTime = false): string {
  if (!value) return t('creator.common.notAvailable')
  const parsed = Date.parse(value)
  if (!Number.isFinite(parsed)) return value
  return new Intl.DateTimeFormat(locale.value, withTime
    ? { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { year: 'numeric', month: 'short', day: 'numeric' }
  ).format(new Date(parsed))
}

function statusClass(status: CreatorWorkStatus): string {
  if (status === 'PUBLISHED') return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
  if (status === 'REJECTED') return 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
  if (status === 'IN_REVIEW') return 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
  return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
}

function workIcon(item: CreatorWorkItem): string {
  return CONTENT_TYPE_ICONS[item.type]
}

function openWork(item: CreatorWorkItem) {
  const target = resolveCreatorWorkRoute(item)
  if (target) void router.push(target)
}

async function reload() {
  try { await load() } catch { /* the page owns the visible retry state */ }
}

onMounted(() => { void reload() })
</script>

<template>
  <div data-testid="creator-dashboard" class="mx-auto w-full max-w-[80rem] space-y-5 pb-4">
    <CreatorMobileTabs />

    <header class="border-b border-slate-200 pb-4 dark:border-slate-800">
      <div class="min-w-0">
        <h1 class="text-xl font-bold text-slate-900 dark:text-slate-100">{{ t('creator.dashboard.title') }}</h1>
        <p class="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {{ t('creator.dashboard.updatedAt', { date: updatedAt }) }}
        </p>
      </div>
    </header>

    <div v-if="pending && !dashboard" data-testid="creator-dashboard-loading" class="space-y-4">
      <div class="h-24 animate-pulse rounded-md bg-slate-200 dark:bg-slate-800" />
      <div class="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]">
        <div class="h-80 animate-pulse rounded-md bg-slate-200 dark:bg-slate-800" />
        <div class="h-80 animate-pulse rounded-md bg-slate-200 dark:bg-slate-800" />
      </div>
    </div>

    <section v-else-if="error && !dashboard" data-testid="creator-dashboard-error" class="flex min-h-48 flex-col items-center justify-center gap-3 rounded-md border border-rose-200 bg-rose-50 p-5 text-center dark:border-rose-900/50 dark:bg-rose-950/30">
      <UIcon name="i-lucide-circle-alert" class="size-6 text-rose-600 dark:text-rose-300" />
      <p class="text-sm text-rose-700 dark:text-rose-200">{{ t('creator.dashboard.loadFailed') }}</p>
      <button type="button" class="h-9 rounded-md bg-rose-600 px-4 text-sm font-semibold text-white" @click="reload">{{ t('creator.actions.retry') }}</button>
    </section>

    <template v-else-if="dashboard">
      <section data-testid="creator-summary" class="grid grid-cols-2 border-y border-slate-200 dark:border-slate-800 sm:grid-cols-5">
        <div v-for="(metric, index) in summaryMetrics" :key="metric.key" class="min-w-0 px-3 py-3 sm:px-4" :class="index ? 'border-l border-slate-200 dark:border-slate-800' : ''">
          <p class="truncate text-xs text-slate-500 dark:text-slate-400">{{ metric.label }}</p>
          <p class="mt-1 text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">{{ formatNumber(metric.value) }}</p>
        </div>
      </section>

      <CreatorOverviewCharts v-if="hasWorks" :dashboard="dashboard" />

      <section v-if="!hasWorks" data-testid="creator-dashboard-empty" class="flex flex-col gap-4 rounded-md border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center">
        <div class="flex min-w-0 items-start gap-3">
          <span class="grid size-10 shrink-0 place-items-center rounded-md bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-300"><UIcon name="i-lucide-rocket" class="size-5" /></span>
          <div>
            <h2 class="font-semibold text-slate-900 dark:text-slate-100">{{ t('creator.dashboard.onboarding.title') }}</h2>
            <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">{{ t('creator.dashboard.onboarding.description') }}</p>
          </div>
        </div>
      </section>

      <div v-else class="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]">
        <main class="min-w-0 space-y-5">
          <section data-testid="creator-recent-items" class="overflow-hidden rounded-md border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div class="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
              <h2 class="text-sm font-bold text-slate-900 dark:text-slate-100">{{ t('creator.dashboard.recent.title') }}</h2>
              <button type="button" class="text-xs font-semibold text-blue-600 dark:text-blue-300" @click="router.push('/creator/content')">{{ t('creator.dashboard.viewAll') }}</button>
            </div>
            <div class="divide-y divide-slate-100 dark:divide-slate-800">
              <button v-for="item in dashboard.recentItems" :key="item.id" type="button" class="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70" @click="openWork(item)">
                <span class="grid size-9 shrink-0 place-items-center rounded-md bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"><UIcon :name="workIcon(item)" class="size-4" /></span>
                <span class="min-w-0 flex-1">
                  <span class="block truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{{ item.title }}</span>
                  <span class="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{{ formatDate(item.updatedAt) }}</span>
                </span>
                <span :class="['shrink-0 rounded-full px-2 py-1 text-xs font-semibold', statusClass(item.status)]">{{ t(`creator.status.${item.status}`) }}</span>
              </button>
              <p v-if="!dashboard.recentItems.length" class="px-4 py-8 text-center text-sm text-slate-500">{{ t('creator.dashboard.recent.empty') }}</p>
            </div>
          </section>

          <section data-testid="creator-top-items" class="overflow-hidden rounded-md border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div class="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
              <h2 class="text-sm font-bold text-slate-900 dark:text-slate-100">{{ t('creator.dashboard.top.title') }}</h2>
            </div>
            <div class="divide-y divide-slate-100 dark:divide-slate-800">
              <button v-for="(item, index) in dashboard.topItems" :key="item.id" type="button" class="grid w-full grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70" @click="openWork(item)">
                <span class="text-center text-sm font-bold tabular-nums text-slate-400">{{ index + 1 }}</span>
                <div class="min-w-0">
                  <p class="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{{ item.title }}</p>
                  <p class="mt-0.5 text-xs text-slate-500">{{ t(`creator.types.${item.type}.label`) }}</p>
                </div>
                <div class="text-right text-xs text-slate-500 dark:text-slate-400">
                  <p class="font-semibold tabular-nums text-slate-700 dark:text-slate-200">{{ formatNumber(item.views) }} {{ t('creator.metrics.views') }}</p>
                  <p>{{ formatNumber(item.likes) }} {{ t('creator.metrics.likes') }}</p>
                </div>
              </button>
              <p v-if="!dashboard.topItems.length" class="px-4 py-8 text-center text-sm text-slate-500">{{ t('creator.dashboard.top.empty') }}</p>
            </div>
          </section>
        </main>

        <aside class="min-w-0 space-y-5">
          <section data-testid="creator-pending-items" class="overflow-hidden rounded-md border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div class="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
              <h2 class="text-sm font-bold text-slate-900 dark:text-slate-100">{{ t('creator.dashboard.pending.title') }}</h2>
            </div>
            <div class="divide-y divide-slate-100 dark:divide-slate-800">
              <button v-for="item in dashboard.pendingItems" :key="item.id" type="button" class="w-full px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70" @click="openWork(item)">
                <div class="flex items-center gap-2">
                  <!-- 已发布作品待处理的是它的修订稿：标出修订稿的处境 -->
                  <span v-if="item.revisionStatus" :class="['shrink-0 rounded-full px-2 py-1 text-xs font-semibold', statusClass(item.revisionStatus === 'REJECTED' ? 'REJECTED' : 'IN_REVIEW')]">{{ t(`creator.revisionStatus.${item.revisionStatus}`) }}</span>
                  <span v-else :class="['shrink-0 rounded-full px-2 py-1 text-xs font-semibold', statusClass(item.status)]">{{ t(`creator.status.${item.status}`) }}</span>
                  <span class="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{{ item.title }}</span>
                  <UIcon name="i-lucide-chevron-right" class="size-4 shrink-0 text-slate-400" />
                </div>
              </button>
              <p v-if="!dashboard.pendingItems.length" class="px-4 py-6 text-center text-sm text-slate-500">{{ t('creator.dashboard.pending.empty') }}</p>
            </div>
          </section>

          <p class="px-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{{ t('creator.dashboard.workCount', { count: totalWorks }) }}</p>
        </aside>
      </div>
    </template>
  </div>
</template>
