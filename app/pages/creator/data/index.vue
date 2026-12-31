<script setup lang="ts">
import EmptyState from '../../../components/ui/EmptyState.vue'
import LoadErrorState from '../../../components/ui/LoadErrorState.vue'
import { computed, onMounted } from 'vue'
import { definePageMeta, useI18n, useRouter } from '#imports'
import CreatorMobileTabs from '../../../components/creator/CreatorMobileTabs.vue'
import CreatorOverviewCharts from '../../../components/creator/CreatorOverviewCharts.vue'
import CreatorInteractionChart from '../../../components/creator/CreatorInteractionChart.vue'
import CreatorWorkCover from '../../../components/creator/CreatorWorkCover.vue'
import { useCreatorDashboard } from '../../../composables/content/useCreatorDashboard'
import { resolveCreatorWorkRoute } from '../../../features/content/presentation/articleDetailRoute'
import { useSeo } from '../../../composables/ui/useSeo'

definePageMeta({ layout: 'default', layoutProps: { mode: 'creator' }, middleware: 'auth' })

const { t, n } = useI18n()
const router = useRouter()
const { dashboard, pending, error, load } = useCreatorDashboard()

useSeo({ title: () => t('creator.data.seoTitle'), robots: 'noindex,nofollow' })

const maxTopViews = computed(() => Math.max(1, ...(dashboard.value?.topItems.map(item => item.views) ?? [1])))
const metrics = computed(() => [
  { key: 'views', icon: 'i-lucide-eye', label: t('creator.metrics.views'), value: dashboard.value?.totals.totalViews ?? 0, tone: 'text-blue-600 dark:text-blue-300' },
  { key: 'likes', icon: 'i-lucide-thumbs-up', label: t('creator.metrics.likes'), value: dashboard.value?.totals.totalLikes ?? 0, tone: 'text-rose-600 dark:text-rose-300' },
  { key: 'comments', icon: 'i-lucide-message-square', label: t('creator.metrics.comments'), value: dashboard.value?.totals.totalComments ?? 0, tone: 'text-emerald-600 dark:text-emerald-300' },
  { key: 'favorites', icon: 'i-lucide-bookmark', label: t('creator.metrics.favorites'), value: dashboard.value?.totals.totalFavorites ?? 0, tone: 'text-violet-600 dark:text-violet-300' }
])

function barWidth(value: number): string {
  return `${Math.max(0, value / maxTopViews.value * 100)}%`
}

function openTopWork(item: NonNullable<typeof dashboard.value>['topItems'][number]) {
  const target = resolveCreatorWorkRoute(item)
  if (target) void router.push(target)
}

async function reload() {
  try { await load() } catch { /* visible page error */ }
}

onMounted(() => { void reload() })
</script>

<template>
  <div data-testid="creator-data-page" class="mx-auto w-full max-w-[80rem] space-y-5 pb-4">
    <CreatorMobileTabs />

    <header class="border-b border-slate-200 pb-4 dark:border-slate-800">
      <h1 class="text-xl font-bold text-slate-900 dark:text-slate-100">
        {{ t('creator.data.title') }}
      </h1>
      <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">
        {{ t('creator.data.description') }}
      </p>
    </header>

    <div v-if="pending && !dashboard" data-testid="creator-data-loading" class="space-y-4">
      <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div v-for="index in 4" :key="index" class="h-24 animate-pulse rounded-md bg-slate-200 dark:bg-slate-800" />
      </div>
      <div class="h-72 animate-pulse rounded-md bg-slate-200 dark:bg-slate-800" />
    </div>

    <LoadErrorState v-else-if="error && !dashboard" data-testid="creator-data-error" :pending="pending" :message="t('creator.data.loadFailed')" @retry="reload" />

    <template v-else-if="dashboard">
      <section data-testid="creator-data-totals" class="grid grid-cols-2 gap-px overflow-hidden rounded-md bg-slate-200 dark:bg-slate-800 lg:grid-cols-4">
        <div v-for="metric in metrics" :key="metric.key" class="bg-white p-4 dark:bg-slate-900">
          <div class="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <UIcon :name="metric.icon" :class="['size-4', metric.tone]" />{{ metric.label }}
          </div>
          <p class="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {{ n(metric.value) }}
          </p>
        </div>
      </section>

      <CreatorOverviewCharts :dashboard="dashboard" />

      <div class="grid gap-5 lg:grid-cols-[minmax(16rem,1fr)_minmax(0,2fr)]">
        <CreatorInteractionChart :totals="dashboard.totals" />

        <section data-testid="creator-data-top" class="overflow-hidden rounded-md bg-white dark:bg-slate-900">
          <div class="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <h2 class="text-sm font-bold text-slate-900 dark:text-slate-100">
              {{ t('creator.data.top.title') }}
            </h2>
            <p class="mt-0.5 text-xs text-slate-500">
              {{ t('creator.data.top.description') }}
            </p>
          </div>
          <div v-if="dashboard.topItems.length" class="space-y-4 p-4">
            <button v-for="(item, index) in dashboard.topItems" :key="item.id" type="button" class="grid w-full grid-cols-[1.5rem_auto_minmax(0,1fr)_auto] items-center gap-3 rounded-md text-left hover:bg-slate-50 dark:hover:bg-slate-800/70" @click="openTopWork(item)">
              <span class="text-center text-xs font-bold text-slate-400">{{ index + 1 }}</span>
              <CreatorWorkCover :cover-url="item.coverUrl" :type="item.type" size="sm" :test-id="`creator-data-top-cover-${item.id}`" />
              <div class="min-w-0">
                <div class="flex items-center justify-between gap-3">
                  <p class="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {{ item.title }}
                  </p>
                  <p class="shrink-0 text-xs tabular-nums text-slate-500">
                    {{ n(item.views) }}
                  </p>
                </div>
                <div class="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div class="h-full rounded-full bg-blue-600 dark:bg-blue-400" :style="{ width: barWidth(item.views) }" />
                </div>
              </div>
              <span class="hidden text-xs tabular-nums text-slate-500 sm:block">{{ n(item.likes) }} {{ t('creator.metrics.likes') }}</span>
            </button>
          </div>
          <EmptyState v-else compact icon="i-lucide-bar-chart-3" :message="t('creator.data.top.empty')" />
        </section>
      </div>

      <section
        data-testid="creator-data-methodology"
        class="rounded-2xl border border-[var(--md-sys-color-outline-variant)]/60 bg-[var(--md-sys-color-surface-container-low)] px-4 py-3.5 text-[var(--md-sys-color-on-surface)]"
      >
        <div class="flex items-start gap-3">
          <span class="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]">
            <UIcon name="i-lucide-info" class="size-4" />
          </span>
          <div class="min-w-0">
            <h2 class="text-sm font-semibold leading-5">
              {{ t('creator.data.methodology.title') }}
            </h2>
            <p class="mt-1 text-xs leading-5 text-[var(--md-sys-color-on-surface-variant)]">
              {{ t('creator.data.methodology.description') }}
            </p>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>
