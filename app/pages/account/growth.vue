<script setup lang="ts">
import EmptyState from '../../components/ui/EmptyState.vue'
import LoadErrorState from '../../components/ui/LoadErrorState.vue'
/**
 * 我的等级：左卡（当前等级 + M3 Cookie 调性勋章 + 升级进度）+ 右卡（M3 Expressive 多彩几何装饰 + 圆胶囊阶梯预览） + 经验任务/经验记录 tab。
 *
 * 严格遵循 Nuxt UI（全站统一 i-lucide-medal 等级图标）与 Material Design 3 动态语义容器色阶，
 * 借鉴 Google 原生 Material You 应用的 RoundedPolygon（Cookie / Clover / Pill / Soft Star）几何装饰构图美化留白区域。
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import LevelBadge from '../../components/shared/LevelBadge.vue'
import PaginationBar from '../../components/shared/PaginationBar.vue'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useSeo } from '../../composables/ui/useSeo'
import { EXP_LOG_RETENTION_DAYS, useExperienceLogs } from '../../composables/user/useExperienceLogs'
import { useGrowth } from '../../composables/user/useGrowth'
import type { GrowthTaskVO } from '../../features/user/api/growth'
import { formatBusinessDateTime } from '../../utils/dateTime'

definePageMeta({})
const { t, locale } = useI18n()
const { isAuthenticated } = useAuthSession()
const { stats, levelRules, pending: growthPending, error: growthError, load: loadGrowth } = useGrowth()

useSeo({
  title: () => t('seo.account.growth'),
  robots: 'noindex,follow'
})

function retryLoadGrowth() {
  void loadGrowth().catch(() => undefined)
}

onMounted(() => {
  if (isAuthenticated.value) retryLoadGrowth()
})

type GrowthTab = 'tasks' | 'logs'
const activeTab = ref<GrowthTab>('tasks')
const tabs: { key: GrowthTab, labelKey: string }[] = [
  { key: 'tasks', labelKey: 'account.growth.tabs.tasks' },
  { key: 'logs', labelKey: 'account.growth.tabs.logs' }
]

const {
  pageData: logsPage,
  current: logCurrentPage,
  items: expLogs,
  totalPages: logTotalPages,
  totalElements: logTotalElements,
  pending: logsPending,
  error: logsError,
  reload: reloadLogs,
  goToPage: goToLogPage
} = useExperienceLogs(() => activeTab.value === 'logs')

/** Google Material 3 Expressive RoundedPolygon 标准数学轮廓（12 瓣 Cookie、4 瓣 Clover、圆角四芒星） */
const M3_COOKIE_52 = 'M50.8 26L50.47 27.07L49.56 28.06L48.31 28.94L47.03 29.71L46.02 30.44L45.51 31.23L45.56 32.17L46.06 33.3L46.79 34.61L47.43 35.99L47.72 37.31L47.48 38.4L46.66 39.16L45.37 39.57L43.85 39.7L42.36 39.72L41.12 39.86L40.28 40.28L39.86 41.12L39.72 42.36L39.7 43.85L39.57 45.37L39.16 46.66L38.4 47.48L37.31 47.72L35.99 47.43L34.61 46.79L33.3 46.06L32.17 45.56L31.23 45.51L30.44 46.02L29.71 47.03L28.94 48.31L28.06 49.56L27.07 50.47L26 50.8L24.93 50.47L23.94 49.56L23.06 48.31L22.29 47.03L21.56 46.02L20.77 45.51L19.83 45.56L18.7 46.06L17.39 46.79L16.01 47.43L14.69 47.72L13.6 47.48L12.84 46.66L12.43 45.37L12.3 43.85L12.28 42.36L12.14 41.12L11.72 40.28L10.88 39.86L9.64 39.72L8.15 39.7L6.63 39.57L5.34 39.16L4.52 38.4L4.28 37.31L4.57 35.99L5.21 34.61L5.94 33.3L6.44 32.17L6.49 31.23L5.98 30.44L4.97 29.71L3.69 28.94L2.44 28.06L1.53 27.07L1.2 26L1.53 24.93L2.44 23.94L3.69 23.06L4.97 22.29L5.98 21.56L6.49 20.77L6.44 19.83L5.94 18.7L5.21 17.39L4.57 16.01L4.28 14.69L4.52 13.6L5.34 12.84L6.63 12.43L8.15 12.3L9.64 12.28L10.88 12.14L11.72 11.72L12.14 10.88L12.28 9.64L12.3 8.15L12.43 6.63L12.84 5.34L13.6 4.52L14.69 4.28L16.01 4.57L17.39 5.21L18.7 5.94L19.83 6.44L20.77 6.49L21.56 5.98L22.29 4.97L23.06 3.69L23.94 2.44L24.93 1.53L26 1.2L27.07 1.53L28.06 2.44L28.94 3.69L29.71 4.97L30.44 5.98L31.23 6.49L32.17 6.44L33.3 5.94L34.61 5.21L35.99 4.57L37.31 4.28L38.4 4.52L39.16 5.34L39.57 6.63L39.7 8.15L39.72 9.64L39.86 10.88L40.28 11.72L41.12 12.14L42.36 12.28L43.85 12.3L45.37 12.43L46.66 12.84L47.48 13.6L47.72 14.69L47.43 16.01L46.79 17.39L46.06 18.7L45.56 19.83L45.51 20.77L46.02 21.56L47.03 22.29L48.31 23.06L49.56 23.94L50.47 24.93Z'
const M3_COOKIE_80 = 'M77.6 40L77.08 41.62L75.66 43.12L73.71 44.44L71.71 45.59L70.15 46.68L69.36 47.87L69.45 49.29L70.26 51.01L71.41 53.01L72.45 55.13L72.92 57.14L72.56 58.8L71.3 59.94L69.33 60.53L66.97 60.7L64.67 60.7L62.77 60.86L61.5 61.5L60.86 62.77L60.7 64.67L60.7 66.97L60.53 69.33L59.94 71.3L58.8 72.56L57.14 72.92L55.13 72.45L53.01 71.41L51.01 70.26L49.29 69.45L47.87 69.36L46.68 70.15L45.59 71.71L44.44 73.71L43.12 75.66L41.62 77.08L40 77.6L38.38 77.08L36.88 75.66L35.56 73.71L34.41 71.71L33.32 70.15L32.13 69.36L30.71 69.45L28.99 70.26L26.99 71.41L24.87 72.45L22.86 72.92L21.2 72.56L20.06 71.3L19.47 69.33L19.3 66.97L19.3 64.67L19.14 62.77L18.5 61.5L17.23 60.86L15.33 60.7L13.03 60.7L10.67 60.53L8.7 59.94L7.44 58.8L7.08 57.14L7.55 55.13L8.59 53.01L9.74 51.01L10.55 49.29L10.64 47.87L9.85 46.68L8.29 45.59L6.29 44.44L4.34 43.12L2.92 41.62L2.4 40L2.92 38.38L4.34 36.88L6.29 35.56L8.29 34.41L9.85 33.32L10.64 32.13L10.55 30.71L9.74 28.99L8.59 26.99L7.55 24.87L7.08 22.86L7.44 21.2L8.7 20.06L10.67 19.47L13.03 19.3L15.33 19.3L17.23 19.14L18.5 18.5L19.14 17.23L19.3 15.33L19.3 13.03L19.47 10.67L20.06 8.7L21.2 7.44L22.86 7.08L24.87 7.55L26.99 8.59L28.99 9.74L30.71 10.55L32.13 10.64L33.32 9.85L34.41 8.29L35.56 6.29L36.88 4.34L38.38 2.92L40 2.4L41.62 2.92L43.12 4.34L44.44 6.29L45.59 8.29L46.68 9.85L47.87 10.64L49.29 10.55L51.01 9.74L53.01 8.59L55.13 7.55L57.14 7.08L58.8 7.44L59.94 8.7L60.53 10.67L60.7 13.03L60.7 15.33L60.86 17.23L61.5 18.5L62.77 19.14L64.67 19.3L66.97 19.3L69.33 19.47L71.3 20.06L72.56 21.2L72.92 22.86L72.45 24.87L71.41 26.99L70.26 28.99L69.45 30.71L69.36 32.13L70.15 33.32L71.71 34.41L73.71 35.56L75.66 36.88L77.08 38.38Z'
const M3_CLOVER_44 = 'M34.3 22L34.37 22.65L34.59 23.32L34.94 24.05L35.39 24.85L35.91 25.73L36.46 26.7L36.99 27.76L37.47 28.89L37.86 30.08L38.11 31.3L38.2 32.52L38.1 33.7L37.8 34.8L37.31 35.79L36.64 36.64L35.79 37.31L34.8 37.8L33.7 38.1L32.52 38.2L31.3 38.11L30.08 37.86L28.89 37.47L27.76 36.99L26.7 36.46L25.73 35.91L24.85 35.39L24.05 34.94L23.32 34.59L22.65 34.37L22 34.3L21.35 34.37L20.68 34.59L19.95 34.94L19.15 35.39L18.27 35.91L17.3 36.46L16.24 36.99L15.11 37.47L13.92 37.86L12.7 38.11L11.48 38.2L10.3 38.1L9.2 37.8L8.21 37.31L7.36 36.64L6.69 35.79L6.2 34.8L5.9 33.7L5.8 32.52L5.89 31.3L6.14 30.08L6.53 28.89L7.01 27.76L7.54 26.7L8.09 25.73L8.61 24.85L9.06 24.05L9.41 23.32L9.63 22.65L9.7 22L9.63 21.35L9.41 20.68L9.06 19.95L8.61 19.15L8.09 18.27L7.54 17.3L7.01 16.24L6.53 15.11L6.14 13.92L5.89 12.7L5.8 11.48L5.9 10.3L6.2 9.2L6.69 8.21L7.36 7.36L8.21 6.69L9.2 6.2L10.3 5.9L11.48 5.8L12.7 5.89L13.92 6.14L15.11 6.53L16.24 7.01L17.3 7.54L18.27 8.09L19.15 8.61L19.95 9.06L20.68 9.41L21.35 9.63L22 9.7L22.65 9.63L23.32 9.41L24.05 9.06L24.85 8.61L25.73 8.09L26.7 7.54L27.76 7.01L28.89 6.53L30.08 6.14L31.3 5.89L32.52 5.8L33.7 5.9L34.8 6.2L35.79 6.69L36.64 7.36L37.31 8.21L37.8 9.2L38.1 10.3L38.2 11.48L38.11 12.7L37.86 13.92L37.47 15.11L36.99 16.24L36.46 17.3L35.91 18.27L35.39 19.15L34.94 19.95L34.59 20.68L34.37 21.35Z'
const M3_STAR4_24 = 'M23.4 12L23.27 12.74L22.88 13.43L22.26 14.04L21.47 14.54L20.55 14.9L19.58 15.14L18.61 15.26L17.72 15.3L16.94 15.3L16.31 15.3L15.84 15.37L15.54 15.54L15.37 15.84L15.3 16.31L15.3 16.94L15.3 17.72L15.26 18.61L15.14 19.58L14.9 20.55L14.54 21.47L14.04 22.26L13.43 22.88L12.74 23.27L12 23.4L11.26 23.27L10.57 22.88L9.96 22.26L9.46 21.47L9.1 20.55L8.86 19.58L8.74 18.61L8.7 17.72L8.7 16.94L8.7 16.31L8.63 15.84L8.46 15.54L8.16 15.37L7.69 15.3L7.06 15.3L6.28 15.3L5.39 15.26L4.42 15.14L3.45 14.9L2.53 14.54L1.74 14.04L1.12 13.43L0.73 12.74L0.6 12L0.73 11.26L1.12 10.57L1.74 9.96L2.53 9.46L3.45 9.1L4.42 8.86L5.39 8.74L6.28 8.7L7.06 8.7L7.69 8.7L8.16 8.63L8.46 8.46L8.63 8.16L8.7 7.69L8.7 7.06L8.7 6.28L8.74 5.39L8.86 4.42L9.1 3.45L9.46 2.53L9.96 1.74L10.57 1.12L11.26 0.73L12 0.6L12.74 0.73L13.43 1.12L14.04 1.74L14.54 2.53L14.9 3.45L15.14 4.42L15.26 5.39L15.3 6.28L15.3 7.06L15.3 7.69L15.37 8.16L15.54 8.46L15.84 8.63L16.31 8.7L16.94 8.7L17.72 8.7L18.61 8.74L19.58 8.86L20.55 9.1L21.47 9.46L22.26 9.96L22.88 10.57L23.27 11.26Z'

const expProgress = computed(() => {
  const s = stats.value
  if (!s || s.nextLevelExp <= 0) return 0
  return Math.min(100, Math.max(0, Math.round((s.currentExp / s.nextLevelExp) * 100)))
})

/**
 * 满级判定：expToNextLevel <= 0 视为满级（与后端约定一致）。
 */
const isMaxLevel = computed(() => {
  const s = stats.value
  if (!s) return false
  return s.expToNextLevel <= 0
})

const currentLevelName = computed(() => {
  const cur = stats.value?.currentLevel
  if (cur === undefined || !levelRules.value?.length) return null
  return levelRules.value.find(r => r.level === cur)?.name?.trim() || null
})

/**
 * 右卡数据状态：loading / error / empty / ready。
 */
const levelStepsState = computed<'loading' | 'error' | 'empty' | 'ready'>(() => {
  if (levelRules.value === null) {
    if (growthError.value) return 'error'
    return 'loading'
  }
  if (!levelRules.value.length) return 'empty'
  return 'ready'
})

interface LevelStep {
  level: number
  minExp: number
  isCurrent: boolean
  isPassed: boolean
  barHeightPx: number
}

const BAR_MAX_PX = 64
const SKELETON_STEP_HEIGHTS = [10, 20, 32, 44, 54, 64] as const

/** 首屏（含 SSR 尚未触发 onMounted 阶段）在拿到 stats 或报错前统一展示同构骨架屏，避免闪出「—」或「加载中...」文字 */
const statsLoading = computed(() => !stats.value && !growthError.value)

/**
 * MD3 圆胶囊阶梯柱高：0 经验起点呈 8px 圆胶囊点，其余等级融合阶梯序号与平方根经验曲线平滑递进至 64px。
 */
const levelSteps = computed<LevelStep[]>(() => {
  const rules = levelRules.value
  const s = stats.value
  if (!rules?.length) return []
  const cur = s?.currentLevel ?? 1
  const maxExp = Math.max(...rules.map(r => r.minExp), 1)
  const count = rules.length
  return rules.map((r, idx) => {
    let barHeightPx = 8
    if (r.minExp > 0 || count === 1) {
      const stepRatio = count > 1 ? idx / (count - 1) : 1
      const expRatio = Math.sqrt(Math.max(0, r.minExp) / maxExp)
      const ratio = 0.58 * stepRatio + 0.42 * expRatio
      barHeightPx = Math.round(16 + ratio * (BAR_MAX_PX - 16))
    }
    return {
      level: r.level,
      minExp: r.minExp,
      isCurrent: r.level === cur,
      isPassed: r.level < cur,
      barHeightPx
    }
  })
})

function stepBarClass(step: LevelStep): string {
  if (step.isCurrent) return 'bg-[var(--md-sys-color-primary)]'
  if (step.isPassed) return 'bg-[var(--md-sys-color-primary)]/40'
  return 'bg-[var(--md-sys-color-primary-container)]/45 dark:bg-[var(--md-sys-color-surface-container-highest)]'
}

function stepBadgeTone(step: LevelStep): 'filled' | 'tonal' | 'muted' {
  if (step.isCurrent) return 'filled'
  if (step.isPassed) return 'tonal'
  return 'muted'
}

const dailyTasks = computed<GrowthTaskVO[]>(() => stats.value?.dailyTasks ?? [])
const onceTasks = computed<GrowthTaskVO[]>(() => stats.value?.onceTasks ?? [])

function taskProgress(task: GrowthTaskVO): number {
  if (task.totalCount <= 0) return 0
  return Math.min(100, Math.max(0, Math.round((task.doneCount / task.totalCount) * 100)))
}

const stepsScroller = ref<HTMLElement | null>(null)
const canScrollLeft = ref(false)
const canScrollRight = ref(false)

function syncStepsScrollState() {
  const el = stepsScroller.value
  if (!el) {
    canScrollLeft.value = false
    canScrollRight.value = false
    return
  }
  canScrollLeft.value = el.scrollLeft > 2
  canScrollRight.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 2
}

function scrollStepsBy(delta: number) {
  stepsScroller.value?.scrollBy({ left: delta, behavior: 'smooth' })
}

let resizeObserver: ResizeObserver | null = null

watch(levelSteps, async () => {
  await nextTick()
  syncStepsScrollState()
  const el = stepsScroller.value
  if (el && typeof ResizeObserver !== 'undefined' && !resizeObserver) {
    resizeObserver = new ResizeObserver(() => syncStepsScrollState())
    resizeObserver.observe(el)
  }
}, { immediate: true })

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  resizeObserver = null
})
</script>

<template>
  <section data-testid="account-growth" class="space-y-4">
    <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.48fr)]">
      <!-- 左卡：当前等级与升级进度（右上角采用 M3 Expressive 12 瓣 Cookie 调性勋章托底） -->
      <article class="ef-account-panel relative flex flex-col justify-between overflow-hidden p-5 sm:p-6">
        <div v-if="statsLoading" data-testid="growth-current-skeleton" aria-hidden="true" class="flex flex-1 flex-col justify-between">
          <div class="flex items-start justify-between gap-4">
            <div class="min-w-0 flex-1">
              <div class="text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('account.growth.level.title') }}
              </div>
              <div class="ef-shimmer mt-2 h-9 w-24 rounded-xl" />
            </div>
            <div class="ef-shimmer size-13 shrink-0 rounded-full" />
          </div>

          <div class="mt-6 space-y-2.5">
            <div class="flex items-center justify-between gap-2">
              <div class="ef-shimmer h-5 w-12 rounded-full" />
              <div class="ef-shimmer h-4 w-9 rounded-full" />
            </div>
            <div class="ef-shimmer h-2 w-full rounded-full" />
            <div class="flex items-center justify-between gap-2">
              <div class="ef-shimmer h-3.5 w-20 rounded-full" />
              <div class="ef-shimmer h-3.5 w-28 rounded-full" />
            </div>
          </div>
        </div>

        <LoadErrorState
          v-else-if="!stats"
          compact
          :message="t('account.growth.level.loadFailed')"
          :pending="growthPending || undefined"
          @retry="retryLoadGrowth"
        />

        <template v-else>
          <div class="relative z-10 flex items-start justify-between gap-4">
            <div class="min-w-0 flex-1">
              <div class="text-xs font-medium text-[var(--md-sys-color-on-surface-variant)]">
                {{ t('account.growth.level.title') }}
              </div>
              <div class="mt-1.5 flex flex-wrap items-center gap-2.5">
                <h2 class="text-3xl font-extrabold tracking-tight tabular-nums text-[var(--md-sys-color-on-surface)] sm:text-4xl">
                  Lv.{{ stats.currentLevel }}
                </h2>
                <span
                  v-if="currentLevelName"
                  class="inline-flex h-6 items-center rounded-full bg-[var(--md-sys-color-secondary-container)] px-2.5 text-xs font-semibold text-[var(--md-sys-color-on-secondary-container)]"
                >
                  {{ currentLevelName }}
                </span>
              </div>
            </div>

            <!-- Google M3 12 瓣 Cookie 勋章底托 + 勋章装饰 -->
            <div class="relative grid size-13 shrink-0 place-items-center" aria-hidden="true">
              <svg class="absolute inset-0 size-full" viewBox="0 0 52 52" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path :d="M3_COOKIE_52" fill="var(--md-sys-color-primary-container)" />
              </svg>
              <svg class="pointer-events-none absolute -left-2 -top-1 size-4 opacity-80 dark:opacity-50" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path :d="M3_STAR4_24" fill="var(--md-sys-color-tertiary-container)" />
              </svg>
              <UIcon name="i-lucide-medal" class="relative z-10 size-6 text-[var(--md-sys-color-on-primary-container)]" />
            </div>
          </div>

          <div class="relative z-10 mt-6 space-y-2.5">
            <div class="flex items-center justify-between gap-2">
              <LevelBadge :level="stats.currentLevel" size="sm" />
              <span class="text-xs font-semibold tabular-nums text-[var(--md-sys-color-primary)]">
                {{ isMaxLevel ? '100%' : `${expProgress}%` }}
              </span>
            </div>

            <div class="h-2 w-full overflow-hidden rounded-full bg-[var(--md-sys-color-surface-container-highest)]">
              <div
                class="h-full rounded-full bg-[var(--md-sys-color-primary)] transition-all duration-300"
                :style="{ width: `${isMaxLevel ? 100 : expProgress}%` }"
              />
            </div>

            <div class="flex items-center justify-between gap-2 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              <span class="tabular-nums">
                <strong class="font-semibold text-[var(--md-sys-color-on-surface)]">{{ stats.currentExp }}</strong>
                <span> / {{ stats.nextLevelExp }}</span>
              </span>
              <span class="tabular-nums">
                <template v-if="isMaxLevel">{{ t('account.growth.level.maxed') }}</template>
                <template v-else>{{ t('account.growth.level.toNext', { exp: stats.expToNextLevel }) }}</template>
              </span>
            </div>
          </div>
        </template>
      </article>

      <!-- 右卡：等级预览 + Google Material You 多彩几何装饰图案（Cookie / Clover / Pill / Soft Star） -->
      <article class="ef-account-panel relative flex flex-col justify-between overflow-hidden p-5 sm:p-6">
        <!-- M3 Expressive 多彩几何装饰层：沿阶梯图左上方与右上角对角留白排布，不干扰数字读数 -->
        <div
          aria-hidden="true"
          class="pointer-events-none absolute inset-0 select-none overflow-hidden"
        >
          <!-- 右上角暖珀色 12 瓣 M3 Cookie（裁切露半，营造 Pixel 原生卡片感） -->
          <svg
            class="
              absolute -right-4 -top-5 size-20
              opacity-55 dark:opacity-28
            "
            viewBox="0 0 80 80"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path :d="M3_COOKIE_80" fill="var(--md-custom-color-warning-container)" />
          </svg>
          <!-- 上方偏右暖粉 4 瓣 M3 Clover 四叶花 -->
          <svg
            class="
              absolute right-20 top-3 size-10
              opacity-70 dark:opacity-35
            "
            viewBox="0 0 44 44"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path :d="M3_CLOVER_44" fill="var(--md-sys-color-tertiary-container)" />
          </svg>
          <!-- 上方居中偏左柔薄荷绿倾斜 M3 胶囊（Pill） -->
          <span
            class="
              absolute left-[40%] top-4 h-3.5 w-9 -rotate-24 rounded-full
              bg-[var(--md-custom-color-success-container)]
              opacity-55 dark:opacity-28
            "
          />
          <!-- 左中留白区（Lv.1 起点上方天空）主色柔紫圆角四芒星与暖粉圆点 -->
          <svg
            class="
              absolute left-9 top-14 size-6
              opacity-75 dark:opacity-40
            "
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path :d="M3_STAR4_24" fill="var(--md-sys-color-primary-container)" />
          </svg>
          <span
            class="
              absolute left-20 top-12 size-2.5 rounded-full
              bg-[var(--md-sys-color-tertiary-container)]
              opacity-75 dark:opacity-35
            "
          />
          <span
            class="
              absolute left-[56%] top-8 size-2 rounded-full
              bg-[var(--md-sys-color-primary-container)]
              opacity-80 dark:opacity-40
            "
          />
        </div>

        <div class="relative z-10 mb-2 flex items-center justify-between gap-2">
          <h2 class="text-base font-bold text-[var(--md-sys-color-on-surface)]">
            {{ t('account.growth.level.preview') }}
          </h2>
          <div v-if="canScrollLeft || canScrollRight" class="flex items-center gap-1">
            <button
              type="button"
              :disabled="!canScrollLeft"
              :aria-label="t('common.pagination.prev')"
              class="grid size-7 place-items-center rounded-full bg-[var(--ef-content-card-surface)]/90 text-[var(--md-sys-color-on-surface-variant)] backdrop-blur-xs transition hover:bg-[var(--md-sys-color-secondary-container)] hover:text-[var(--md-sys-color-on-secondary-container)] disabled:cursor-default disabled:opacity-35"
              @click="scrollStepsBy(-180)"
            >
              <UIcon name="i-lucide-chevron-left" class="size-4" />
            </button>
            <button
              type="button"
              :disabled="!canScrollRight"
              :aria-label="t('common.pagination.next')"
              class="grid size-7 place-items-center rounded-full bg-[var(--ef-content-card-surface)]/90 text-[var(--md-sys-color-on-surface-variant)] backdrop-blur-xs transition hover:bg-[var(--md-sys-color-secondary-container)] hover:text-[var(--md-sys-color-on-secondary-container)] disabled:cursor-default disabled:opacity-35"
              @click="scrollStepsBy(180)"
            >
              <UIcon name="i-lucide-chevron-right" class="size-4" />
            </button>
          </div>
        </div>

        <div
          v-if="levelStepsState === 'loading'"
          data-testid="growth-preview-skeleton"
          aria-hidden="true"
          class="relative z-10 flex items-end justify-between gap-2 pt-3 sm:gap-3"
        >
          <div
            v-for="(h, idx) in SKELETON_STEP_HEIGHTS"
            :key="idx"
            class="flex min-w-[44px] flex-1 flex-col items-center justify-end gap-2"
          >
            <div class="ef-shimmer h-3 w-8 rounded-full" />
            <div class="ef-shimmer w-2.5 shrink-0 rounded-full" :style="{ height: `${h}px` }" />
            <div class="ef-shimmer h-5 w-11 rounded-full" />
          </div>
        </div>
        <LoadErrorState
          v-else-if="levelStepsState === 'error'"
          class="relative z-10"
          compact
          :message="t('account.growth.level.loadFailed')"
          :pending="growthPending || undefined"
          @retry="retryLoadGrowth"
        />
        <EmptyState v-else-if="levelStepsState === 'empty'" class="relative z-10" compact icon="i-lucide-trending-up" :message="t('account.growth.level.empty')" />
        <div
          v-else
          ref="stepsScroller"
          class="ef-level-scroll relative z-10 overflow-x-auto pt-1"
          :class="[
            canScrollLeft && canScrollRight ? 'ef-level-scroll--fade-both' : '',
            !canScrollLeft && canScrollRight ? 'ef-level-scroll--fade-right' : '',
            canScrollLeft && !canScrollRight ? 'ef-level-scroll--fade-left' : ''
          ]"
          @scroll.passive="syncStepsScrollState"
        >
          <div
            class="flex min-w-full items-end justify-between gap-2 sm:gap-3"
            :style="{ minWidth: `${levelSteps.length * 54}px` }"
          >
            <div
              v-for="step in levelSteps"
              :key="step.level"
              class="flex min-w-[48px] flex-1 flex-col items-center justify-end gap-2 pt-2"
            >
              <span
                :class="[
                  'text-xs leading-none tabular-nums',
                  step.isCurrent
                    ? 'font-bold text-[var(--md-sys-color-primary)]'
                    : 'font-medium text-[var(--md-sys-color-on-surface-variant)]'
                ]"
              >
                {{ step.minExp }}
              </span>
              <div
                :class="[
                  'shrink-0 rounded-full transition-all',
                  step.isCurrent ? 'w-3' : 'w-2.5',
                  stepBarClass(step)
                ]"
                :style="{ height: `${step.barHeightPx}px` }"
              />
              <LevelBadge
                :level="step.level"
                size="sm"
                :tone="stepBadgeTone(step)"
              />
            </div>
          </div>
        </div>
      </article>
    </div>

    <!-- 经验任务与经验记录 -->
    <section class="ef-account-panel overflow-hidden">
      <header class="flex items-center gap-6 border-b border-[var(--md-sys-color-outline-variant)]/35 px-5 sm:px-6">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          type="button"
          :class="[
            'relative h-12 text-sm font-semibold transition',
            activeTab === tab.key
              ? 'text-[var(--md-sys-color-primary)]'
              : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
          ]"
          @click="activeTab = tab.key"
        >
          {{ t(tab.labelKey) }}
          <span
            v-if="activeTab === tab.key"
            class="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-[var(--md-sys-color-primary)]"
          />
        </button>
        <span
          v-if="activeTab === 'logs'"
          data-testid="growth-logs-retention-hint"
          class="ml-auto text-right text-xs text-[var(--md-sys-color-on-surface-variant)]"
        >
          {{ t('account.growth.expLog.retentionHint', { days: EXP_LOG_RETENTION_DAYS }) }}
        </span>
      </header>

      <div :class="activeTab === 'logs' ? 'px-5 py-3.5 sm:px-6' : 'px-5 py-4 sm:px-6 sm:py-5'">
        <div v-if="activeTab === 'tasks'" class="space-y-6">
          <div v-if="statsLoading" data-testid="growth-tasks-skeleton" aria-hidden="true" class="space-y-3">
            <div class="flex items-center gap-2">
              <div class="ef-shimmer h-4 w-20 rounded-full" />
              <div class="ef-shimmer h-3.5 w-28 rounded-full" />
            </div>
            <ul class="grid gap-3 lg:grid-cols-2">
              <li
                v-for="idx in 4"
                :key="idx"
                class="ef-account-subcard flex items-center justify-between gap-4 px-4 py-3.5"
              >
                <div class="min-w-0 flex-1 space-y-2">
                  <div class="ef-shimmer h-4 w-28 rounded-full" />
                  <div class="flex items-center gap-1.5">
                    <div class="ef-shimmer h-5 w-16 rounded-full" />
                    <div class="ef-shimmer h-5 w-12 rounded-full" />
                  </div>
                </div>
                <div class="flex shrink-0 flex-col items-end gap-2">
                  <div class="ef-shimmer h-3.5 w-8 rounded-full" />
                  <div class="ef-shimmer h-1.5 w-20 rounded-full sm:w-24" />
                </div>
              </li>
            </ul>
          </div>

          <LoadErrorState
            v-else-if="growthError"
            data-testid="growth-tasks-error"
            compact
            :message="t('account.growth.tasks.loadFailed')"
            :pending="growthPending || undefined"
            @retry="retryLoadGrowth"
          />

          <template v-else>
            <section v-if="dailyTasks.length">
              <div class="mb-3 flex flex-wrap items-baseline gap-2">
                <h3 class="text-sm font-bold text-[var(--md-sys-color-on-surface)]">
                  {{ t('account.growth.tasks.daily') }}
                </h3>
                <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                  {{ t('account.growth.tasks.dailyHint') }}
                </span>
              </div>
              <ul class="grid gap-3 lg:grid-cols-2">
                <li
                  v-for="task in dailyTasks"
                  :key="task.taskCode || task.name"
                  class="ef-account-subcard flex items-center justify-between gap-4 px-4 py-3.5"
                >
                  <div class="min-w-0 flex-1">
                    <div class="truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                      {{ task.name }}
                    </div>
                    <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span
                        v-if="task.rewardExp"
                        class="inline-flex h-5 items-center gap-1 rounded-full bg-[var(--md-sys-color-primary-container)]/75 px-2 text-[0.6875rem] font-semibold tabular-nums text-[var(--md-sys-color-on-primary-container)]"
                      >
                        <UIcon name="i-lucide-zap" class="size-3" />
                        <span>+{{ task.rewardExp }} EXP</span>
                      </span>
                      <span
                        v-if="task.rewardPoints"
                        class="inline-flex h-5 items-center gap-1 rounded-full bg-[var(--md-sys-color-secondary-container)] px-2 text-[0.6875rem] font-semibold tabular-nums text-[var(--md-sys-color-on-secondary-container)]"
                      >
                        <UIcon name="i-lucide-coins" class="size-3" />
                        <span>+{{ task.rewardPoints }}</span>
                      </span>
                    </div>
                  </div>

                  <div class="flex shrink-0 flex-col items-end gap-2">
                    <div class="text-xs tabular-nums">
                      <span
                        :class="task.doneCount > 0
                          ? 'font-bold text-[var(--md-sys-color-primary)]'
                          : 'font-semibold text-[var(--md-sys-color-on-surface-variant)]'"
                      >{{ task.doneCount }}</span>
                      <span class="text-[var(--md-sys-color-on-surface-variant)]">/{{ task.totalCount }}</span>
                    </div>
                    <div class="h-1.5 w-20 overflow-hidden rounded-full bg-[var(--md-sys-color-surface-container-highest)] sm:w-24">
                      <div
                        class="h-full rounded-full bg-[var(--md-sys-color-primary)] transition-all"
                        :style="{ width: `${taskProgress(task)}%` }"
                      />
                    </div>
                  </div>
                </li>
              </ul>
            </section>

            <section v-if="onceTasks.length">
              <h3 class="mb-3 text-sm font-bold text-[var(--md-sys-color-on-surface)]">
                {{ t('account.growth.tasks.recommended') }}
              </h3>
              <ul class="grid gap-3 lg:grid-cols-2">
                <li
                  v-for="task in onceTasks"
                  :key="task.taskCode || task.name"
                  class="ef-account-subcard flex items-center justify-between gap-4 px-4 py-3.5"
                >
                  <div class="min-w-0 flex-1">
                    <div class="truncate text-sm font-semibold text-[var(--md-sys-color-on-surface)]">
                      {{ task.name }}
                    </div>
                    <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span
                        v-if="task.rewardExp"
                        class="inline-flex h-5 items-center gap-1 rounded-full bg-[var(--md-sys-color-primary-container)]/75 px-2 text-[0.6875rem] font-semibold tabular-nums text-[var(--md-sys-color-on-primary-container)]"
                      >
                        <UIcon name="i-lucide-zap" class="size-3" />
                        <span>+{{ task.rewardExp }} EXP</span>
                      </span>
                      <span
                        v-if="task.rewardPoints"
                        class="inline-flex h-5 items-center gap-1 rounded-full bg-[var(--md-sys-color-secondary-container)] px-2 text-[0.6875rem] font-semibold tabular-nums text-[var(--md-sys-color-on-secondary-container)]"
                      >
                        <UIcon name="i-lucide-coins" class="size-3" />
                        <span>+{{ task.rewardPoints }}</span>
                      </span>
                    </div>
                  </div>

                  <div class="flex shrink-0 flex-col items-end gap-2">
                    <div class="text-xs tabular-nums">
                      <span
                        :class="task.doneCount > 0
                          ? 'font-bold text-[var(--md-sys-color-primary)]'
                          : 'font-semibold text-[var(--md-sys-color-on-surface-variant)]'"
                      >{{ task.doneCount }}</span>
                      <span class="text-[var(--md-sys-color-on-surface-variant)]">/{{ task.totalCount }}</span>
                    </div>
                    <div class="h-1.5 w-20 overflow-hidden rounded-full bg-[var(--md-sys-color-surface-container-highest)] sm:w-24">
                      <div
                        class="h-full rounded-full bg-[var(--md-sys-color-primary)] transition-all"
                        :style="{ width: `${taskProgress(task)}%` }"
                      />
                    </div>
                  </div>
                </li>
              </ul>
            </section>

            <EmptyState v-if="!dailyTasks.length && !onceTasks.length" plain icon="i-lucide-list-checks" :message="t('account.growth.tasks.empty')" />
          </template>
        </div>

        <div v-else>
          <LoadErrorState
            v-if="logsError"
            data-testid="growth-logs-error"
            compact
            :pending="logsPending"
            :message="t('account.growth.expLog.loadFailed')"
            @retry="reloadLogs()"
          />
          <div
            v-else-if="(!logsPage || logsPending) && !expLogs.length"
            data-testid="growth-logs-skeleton"
            aria-hidden="true"
            class="divide-y divide-[var(--md-sys-color-outline-variant)]/35"
          >
            <div v-for="idx in 4" :key="idx" class="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div class="ef-shimmer h-4 w-40 rounded-full" />
              <div class="ef-shimmer h-3.5 w-24 rounded-full" />
              <div class="ef-shimmer h-4 w-14 rounded-full" />
            </div>
          </div>
          <EmptyState v-else-if="!expLogs.length" plain icon="i-lucide-history" :message="t('account.growth.expLog.empty')" />
          <ul v-else data-testid="growth-logs-list" class="divide-y divide-[var(--md-sys-color-outline-variant)]/35">
            <li v-for="(log, idx) in expLogs" :key="idx" class="flex items-center justify-between gap-3 py-3 text-sm first:pt-0 last:pb-0">
              <div class="min-w-0 flex-1 truncate text-[var(--md-sys-color-on-surface)]">
                {{ log.description }}
              </div>
              <span class="shrink-0 text-xs tabular-nums text-[var(--md-sys-color-on-surface-variant)]">{{ formatBusinessDateTime(log.createTime, locale) }}</span>
              <span
                :class="[
                  'shrink-0 font-bold tabular-nums',
                  log.changeExp >= 0
                    ? 'text-[var(--md-sys-color-primary)]'
                    : 'text-[var(--md-sys-color-error)]'
                ]"
              >
                {{ log.changeExp >= 0 ? '+' : '' }}{{ log.changeExp }} EXP
              </span>
            </li>
          </ul>
        </div>
      </div>

      <footer
        v-if="activeTab === 'logs' && logTotalPages > 1"
        class="border-t border-[var(--md-sys-color-outline-variant)]/35 bg-[var(--ef-content-card-surface)]/45 px-5 py-3 sm:px-6"
      >
        <PaginationBar
          embedded
          :current="logCurrentPage"
          :total-pages="logTotalPages"
          :total-elements="logTotalElements"
          :disabled="logsPending"
          @change="goToLogPage"
        />
      </footer>
    </section>
  </section>
</template>

<style scoped>
.ef-level-scroll {
  scrollbar-width: none;
}
.ef-level-scroll::-webkit-scrollbar {
  display: none;
}
.ef-level-scroll--fade-right {
  mask-image: linear-gradient(to right, #000 90%, transparent 100%);
}
.ef-level-scroll--fade-left {
  mask-image: linear-gradient(to right, transparent 0%, #000 10%);
}
.ef-level-scroll--fade-both {
  mask-image: linear-gradient(to right, transparent 0%, #000 8%, #000 92%, transparent 100%);
}
</style>
