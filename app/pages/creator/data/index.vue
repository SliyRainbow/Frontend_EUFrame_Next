<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { definePageMeta, useI18n, useRouter } from '#imports'
import CreatorMobileTabs from '../../../components/creator/CreatorMobileTabs.vue'
import { useCreatorDashboard } from '../../../composables/content/useCreatorDashboard'
import { resolveCreatorWorkRoute } from '../../../features/content/presentation/article-detail-route'
import { useSeo } from '../../../composables/ui/useSeo'


definePageMeta({ layout: 'default', layoutProps: { mode: 'creator' }, middleware: 'auth' })

const { t, locale } = useI18n()
const router = useRouter()
const { dashboard, pending, error, load } = useCreatorDashboard()

useSeo({ title: () => t('creator.data.seoTitle'), robots: 'noindex,nofollow' })

const totalPublished = computed(() => dashboard.value ? Object.values(dashboard.value.publishedByType).reduce((sum, value) => sum + value, 0) : 0)
const maxTopViews = computed(() => Math.max(1, ...(dashboard.value?.topItems.map(item => item.views) ?? [1])))
const metrics = computed(() => [
  { key: 'views', icon: 'i-lucide-eye', label: t('creator.metrics.views'), value: dashboard.value?.totals.totalViews ?? 0, tone: 'text-blue-600 dark:text-blue-300' },
  { key: 'likes', icon: 'i-lucide-thumbs-up', label: t('creator.metrics.likes'), value: dashboard.value?.totals.totalLikes ?? 0, tone: 'text-rose-600 dark:text-rose-300' },
  { key: 'comments', icon: 'i-lucide-message-square', label: t('creator.metrics.comments'), value: dashboard.value?.totals.totalComments ?? 0, tone: 'text-emerald-600 dark:text-emerald-300' },
  { key: 'favorites', icon: 'i-lucide-bookmark', label: t('creator.metrics.favorites'), value: dashboard.value?.totals.totalFavorites ?? 0, tone: 'text-violet-600 dark:text-violet-300' }
])
const typeRows = computed(() => [
  { type: 'VIDEO' as const, icon: 'i-lucide-video', count: dashboard.value?.publishedByType.VIDEO ?? 0 },
  { type: 'MUSIC' as const, icon: 'i-lucide-music-2', count: dashboard.value?.publishedByType.MUSIC ?? 0 }
])

function formatNumber(value: number): string {
  return new Intl.NumberFormat(locale.value).format(value)
}

function barWidth(value: number): string {
  return `${Math.max(value > 0 ? 4 : 0, Math.round(value / maxTopViews.value * 100))}%`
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
      <h1 class="text-xl font-bold text-slate-900 dark:text-slate-100">{{ t('creator.data.title') }}</h1>
      <p class="mt-1 text-sm text-slate-500 dark:text-slate-400">{{ t('creator.data.description') }}</p>
    </header>

    <div v-if="pending && !dashboard" data-testid="creator-data-loading" class="space-y-4">
      <div class="grid grid-cols-2 gap-3 lg:grid-cols-4"><div v-for="index in 4" :key="index" class="h-24 animate-pulse rounded-md bg-slate-200 dark:bg-slate-800" /></div>
      <div class="h-72 animate-pulse rounded-md bg-slate-200 dark:bg-slate-800" />
    </div>

    <section v-else-if="error && !dashboard" data-testid="creator-data-error" class="flex min-h-48 flex-col items-center justify-center gap-3 rounded-md border border-rose-200 bg-rose-50 p-5 text-center dark:border-rose-900/50 dark:bg-rose-950/30">
      <p class="text-sm text-rose-700 dark:text-rose-200">{{ t('creator.data.loadFailed') }}</p>
      <button type="button" class="h-9 rounded-md bg-rose-600 px-4 text-sm font-semibold text-white" @click="reload">{{ t('creator.actions.retry') }}</button>
    </section>

    <template v-else-if="dashboard">
      <section data-testid="creator-data-totals" class="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-slate-200 bg-slate-200 dark:border-slate-800 dark:bg-slate-800 lg:grid-cols-4">
        <div v-for="metric in metrics" :key="metric.key" class="bg-white p-4 dark:bg-slate-900">
          <div class="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400"><UIcon :name="metric.icon" :class="['size-4', metric.tone]" />{{ metric.label }}</div>
          <p class="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">{{ formatNumber(metric.value) }}</p>
        </div>
      </section>

      <div class="grid gap-5 lg:grid-cols-[minmax(16rem,1fr)_minmax(0,2fr)]">
        <section data-testid="creator-data-types" class="rounded-md border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div class="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <h2 class="text-sm font-bold text-slate-900 dark:text-slate-100">{{ t('creator.data.types.title') }}</h2>
            <p class="mt-0.5 text-xs text-slate-500">{{ t('creator.data.types.publishedTotal', { count: totalPublished }) }}</p>
          </div>
          <div class="divide-y divide-slate-100 dark:divide-slate-800">
            <div v-for="row in typeRows" :key="row.type" class="flex items-center gap-3 px-4 py-4">
              <span class="grid size-9 place-items-center rounded-md bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"><UIcon :name="row.icon" class="size-4" /></span>
              <span class="min-w-0 flex-1 text-sm font-semibold text-slate-700 dark:text-slate-200">{{ t(`creator.types.${row.type}.label`) }}</span>
              <span class="text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">{{ formatNumber(row.count) }}</span>
            </div>
          </div>
        </section>

        <section data-testid="creator-data-top" class="overflow-hidden rounded-md border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div class="border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <h2 class="text-sm font-bold text-slate-900 dark:text-slate-100">{{ t('creator.data.top.title') }}</h2>
            <p class="mt-0.5 text-xs text-slate-500">{{ t('creator.data.top.description') }}</p>
          </div>
          <div v-if="dashboard.topItems.length" class="space-y-4 p-4">
            <button v-for="(item, index) in dashboard.topItems" :key="item.id" type="button" class="grid w-full grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-3 rounded-md text-left hover:bg-slate-50 dark:hover:bg-slate-800/70" @click="openTopWork(item)">
              <span class="text-center text-xs font-bold text-slate-400">{{ index + 1 }}</span>
              <div class="min-w-0">
                <div class="flex items-center justify-between gap-3">
                  <p class="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{{ item.title }}</p>
                  <p class="shrink-0 text-xs tabular-nums text-slate-500">{{ formatNumber(item.views) }}</p>
                </div>
                <div class="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div class="h-full rounded-full bg-blue-600 dark:bg-blue-400" :style="{ width: barWidth(item.views) }" />
                </div>
              </div>
              <span class="hidden text-xs tabular-nums text-slate-500 sm:block">{{ formatNumber(item.likes) }} {{ t('creator.metrics.likes') }}</span>
            </button>
          </div>
          <p v-else class="px-4 py-10 text-center text-sm text-slate-500">{{ t('creator.data.top.empty') }}</p>
        </section>
      </div>

      <section data-testid="creator-data-methodology" class="border-l-4 border-amber-400 bg-amber-50 px-4 py-3 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
        <div class="flex items-start gap-3">
          <UIcon name="i-lucide-info" class="mt-0.5 size-4 shrink-0" />
          <div>
            <h2 class="text-sm font-bold">{{ t('creator.data.methodology.title') }}</h2>
            <p class="mt-1 text-xs leading-5 opacity-80">{{ t('creator.data.methodology.description') }}</p>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>
