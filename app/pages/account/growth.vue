<script setup lang="ts">
/**
 * 我的等级：左卡（当前等级 + 进度）+ 右卡（等级阈值阶梯图） + 经验任务/经验记录 tab。
 *
 * AccountShell 由父路由 /account 提供，本页只渲染右侧主区。Tab 切换是组件内部状态，
 * 不走路由，因此页面其它部分都不会刷新。
 *
 * 数据：
 * - useGrowth 提供 stats（含 dailyTasks / onceTasks / recentLogs / nextLevelExp 等）+ levelRules
 * - 阶梯图把 levelRules 截到 10 级以内，柱高按 minExp 占最大值的比例画
 */
import { computed, onMounted, ref } from 'vue'
import { definePageMeta, useI18n } from '#imports'
import LevelBadge from '../../components/shared/LevelBadge.vue'
import { useAuthSession } from '../../composables/auth/useAuthSession'
import { useSeo } from '../../composables/ui/useSeo'
import { useGrowth } from '../../composables/user/useGrowth'
import type { GrowthTaskVO } from '../../services/user/growth'

definePageMeta({})

const { t } = useI18n()
const { isAuthenticated } = useAuthSession()
const { stats, levelRules, pending: growthPending, error: growthError, load: loadGrowth } = useGrowth()

useSeo({
  title: () => t('seo.account.growth'),
  robots: 'noindex,follow'
})

onMounted(() => {
  if (isAuthenticated.value) void loadGrowth()
})

type GrowthTab = 'tasks' | 'logs'
const activeTab = ref<GrowthTab>('tasks')
const tabs: { key: GrowthTab, labelKey: string }[] = [
  { key: 'tasks', labelKey: 'account.growth.tabs.tasks' },
  { key: 'logs',  labelKey: 'account.growth.tabs.logs' }
]

// 当前等级进度
const expProgress = computed(() => {
  const s = stats.value
  if (!s || s.nextLevelExp <= 0) return 0
  return Math.min(100, Math.max(0, Math.round((s.currentExp / s.nextLevelExp) * 100)))
})

/**
 * 满级判定：expToNextLevel <= 0 视为满级（与后端约定一致）。
 * UI 上把"还需 X 经验"换成"已满级"，进度条已经填满。
 */
const isMaxLevel = computed(() => {
  const s = stats.value
  if (!s) return false
  return s.expToNextLevel <= 0
})

/**
 * 当前等级 tier，给左卡的胶囊背景 / 闪电图标用。与 LevelBadge 同档配色。
 *   0: emerald(LV1-3)  1: cyan(LV4-6)  2: violet(LV7-9)  3: rose(LV10+)
 */
const currentTier = computed<0 | 1 | 2 | 3>(() => {
  const lv = stats.value?.currentLevel ?? 1
  if (lv <= 3) return 0
  if (lv <= 6) return 1
  if (lv <= 9) return 2
  return 3
})

/**
 * 左卡右上角胶囊背景色 + 闪电图标色。和 currentTier 联动。
 */
const tierBadgeBgClass = computed(() => {
  switch (currentTier.value) {
    case 0: return 'bg-emerald-50 dark:bg-emerald-950/40'
    case 1: return 'bg-cyan-50 dark:bg-cyan-950/40'
    case 2: return 'bg-violet-50 dark:bg-violet-950/40'
    default: return 'bg-rose-50 dark:bg-rose-950/40'
  }
})
const tierBadgeIconClass = computed(() => {
  switch (currentTier.value) {
    case 0: return 'text-emerald-500'
    case 1: return 'text-cyan-500'
    case 2: return 'text-violet-500'
    default: return 'text-rose-500'
  }
})

/**
 * 进度条渐变色：起点对应 tier 主色，终点统一蓝色，呼应参考图"绿→蓝"的色彩流。
 */
const progressGradientClass = computed(() => {
  switch (currentTier.value) {
    case 0: return 'from-emerald-500 to-blue-500'
    case 1: return 'from-cyan-500 to-blue-500'
    case 2: return 'from-violet-500 to-blue-500'
    default: return 'from-rose-500 to-blue-500'
  }
})

/**
 * 右卡数据状态：loading / error / empty / ready。
 * 模板用这个驱动渲染，避免"空数组也显示加载中"的旧 bug。
 */
const levelStepsState = computed<'loading' | 'error' | 'empty' | 'ready'>(() => {
  if (levelRules.value === null) {
    if (growthError.value) return 'error'
    return 'loading'
  }
  if (!levelRules.value.length) return 'empty'
  return 'ready'
})

// 阶梯图：从首级到末级，全部展示（柱图自身横向滚动，避免截断后看不到目标等级）。
interface LevelStep {
  level: number
  minExp: number
  isCurrent: boolean
  isPassed: boolean
  heightPct: number
}

const levelSteps = computed<LevelStep[]>(() => {
  const rules = levelRules.value
  const s = stats.value
  if (!rules?.length) return []
  const cur = s?.currentLevel ?? 1
  const max = Math.max(...rules.map(r => r.minExp), 1)
  return rules.map(r => ({
    level: r.level,
    minExp: r.minExp,
    isCurrent: r.level === cur,
    isPassed: r.level < cur,
    // 0 经验时也给一点点高度，避免变成空柱
    heightPct: Math.max(8, Math.round((r.minExp / max) * 100))
  }))
})

/**
 * 柱子配色：按等级分档与 LevelBadge 对齐，体现"梯度感"。
 *   通过的等级（深色填充） / 当前等级（亮色 + 阴影） / 未达成（浅灰）
 */
function barClass(step: LevelStep): string {
  if (step.isCurrent) {
    if (step.level <= 3) return 'bg-emerald-500 ring-4 ring-emerald-100 dark:ring-emerald-950/40 shadow-md shadow-emerald-500/30'
    if (step.level <= 6) return 'bg-cyan-500 ring-4 ring-cyan-100 dark:ring-cyan-950/40 shadow-md shadow-cyan-500/30'
    if (step.level <= 9) return 'bg-violet-500 ring-4 ring-violet-100 dark:ring-violet-950/40 shadow-md shadow-violet-500/30'
    return 'bg-rose-500 ring-4 ring-rose-100 dark:ring-rose-950/40 shadow-md shadow-rose-500/30'
  }
  if (step.isPassed) {
    return 'bg-slate-300 dark:bg-slate-600'
  }
  return 'bg-slate-200 dark:bg-slate-700'
}

// 任务两组拼一起，分日常 / 推荐
const dailyTasks = computed<GrowthTaskVO[]>(() => stats.value?.dailyTasks ?? [])
const onceTasks = computed<GrowthTaskVO[]>(() => stats.value?.onceTasks ?? [])
const recentLogs = computed(() => stats.value?.recentLogs ?? [])

// 进度条百分比
function taskProgress(task: GrowthTaskVO): number {
  if (task.totalCount <= 0) return 0
  return Math.min(100, Math.max(0, Math.round((task.doneCount / task.totalCount) * 100)))
}
</script>

<template>
  <section data-testid="account-growth" class="space-y-4">
    <!-- 顶部双卡：当前等级 + 阶梯图 -->
    <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <!--
        当前等级卡（v2）：
          - 顶部 label "当前等级"（淡灰），下方 Lv.X 大字主标题（mono）
          - 右上角圆角胶囊 + 闪电 icon，颜色随当前等级 tier 走
          - 进度条渐变（tier 主色 → 蓝），上方左 LevelBadge 右 经验数字
          - 进度条下方右侧：未满级显示 "还需 X 经验"，满级显示 "已满级"

        布局：article 用 flex-col，下半段（进度条组）加 mt-auto。
        grid 父容器默认 stretch 同行卡片到同高度（被右卡撑高），下半段会自然贴底，
        让上下两段在卡片高度内均匀分布，避免内容塌陷在顶部。
      -->
      <article class="relative flex flex-col overflow-hidden rounded-lg border border-slate-100 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0 flex-1">
            <div class="text-sm text-slate-500 dark:text-slate-400">
              {{ t('account.growth.level.title') }}
            </div>
            <h2 class="mt-1 font-mono text-3xl font-black text-slate-900 dark:text-slate-100">
              {{ stats ? `Lv.${stats.currentLevel}` : '—' }}
            </h2>
          </div>
          <!--
            右上角胶囊：圆角矩形背景 + 闪电图标。
            参考稿里这里是个简洁标识，不必做"奖章感"，颜色随等级走即可。
          -->
          <div
            v-if="stats"
            :class="[
              'grid h-14 w-16 shrink-0 place-items-center rounded-2xl',
              tierBadgeBgClass
            ]"
            aria-hidden="true"
          >
            <UIcon name="i-lucide-zap" :class="['size-7', tierBadgeIconClass]" />
          </div>
        </div>

        <!-- 下半段（进度条组）：mt-auto 把它推到卡片底部，与右卡阶梯图视觉重心对齐 -->
        <div class="mt-auto pt-6">
          <!-- 进度条上方一行：左 LevelBadge，右 X / Y 经验 -->
          <div class="flex items-center justify-between gap-2 text-xs">
            <LevelBadge v-if="stats" :level="stats.currentLevel" size="sm" />
            <span v-else />
            <span class="font-mono tabular-nums text-slate-700 dark:text-slate-300">
              {{ stats ? `${stats.currentExp} / ${stats.nextLevelExp}` : '—' }}
            </span>
          </div>

          <!-- 进度条 -->
          <div class="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              :class="['h-full rounded-full bg-gradient-to-r transition-all', progressGradientClass]"
              :style="{ width: `${expProgress}%` }"
            />
          </div>

          <!-- 进度条下方提示：满级 vs 还需 X 经验 -->
          <div class="mt-2 flex justify-end text-xs">
            <span class="text-slate-500 dark:text-slate-400">
              <template v-if="!stats">{{ t('common.loading') }}</template>
              <template v-else-if="isMaxLevel">{{ t('account.growth.level.maxed') }}</template>
              <template v-else>{{ t('account.growth.level.toNext', { exp: stats.expToNextLevel }) }}</template>
            </span>
          </div>
        </div>
      </article>

      <!-- 等级预览（v2）：标题 + 阶梯柱图。空态/错误态/加载态分别提示，避免空数组卡在转圈。
           高度策略：内容区压到 h-24/h-28，让整卡视觉高度贴齐左卡，不再下方空一截。 -->
      <article class="rounded-lg border border-slate-100 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 class="mb-3 text-base font-bold text-slate-900 dark:text-slate-100">
          {{ t('account.growth.level.preview') }}
        </h2>
        <!-- 加载中 -->
        <div v-if="levelStepsState === 'loading'" class="flex h-24 items-center justify-center text-sm text-slate-400">
          {{ t('common.loading') }}
        </div>
        <!-- 加载失败：明确提示而不是一直转圈 -->
        <div v-else-if="levelStepsState === 'error'" class="flex h-24 flex-col items-center justify-center gap-1 text-sm text-rose-500">
          <UIcon name="i-lucide-alert-circle" class="size-5" />
          <span>{{ t('account.growth.level.loadFailed') }}</span>
        </div>
        <!-- 后端无数据 -->
        <div v-else-if="levelStepsState === 'empty'" class="flex h-24 flex-col items-center justify-center gap-1 text-sm text-slate-400">
          <UIcon name="i-lucide-inbox" class="size-5" />
          <span>{{ t('account.growth.level.empty') }}</span>
        </div>
        <!-- 阶梯柱状图：水平滚动展示全部等级，每柱下方挂 LV 徽章 -->
        <div v-else class="overflow-x-auto pb-1">
          <div class="flex h-28 min-w-full items-end gap-3 sm:gap-4" :style="{ minWidth: `${levelSteps.length * 60}px` }">
            <div
              v-for="step in levelSteps"
              :key="step.level"
              class="flex h-full min-w-[44px] flex-col items-center justify-end gap-1.5"
            >
              <!-- 顶部 minExp 数字 -->
              <span
                :class="[
                  'text-[0.6875rem] font-mono tabular-nums',
                  step.isCurrent ? 'font-bold text-slate-700 dark:text-slate-200' : 'text-slate-400'
                ]"
              >
                {{ step.minExp }}
              </span>
              <!-- 柱体 -->
              <div
                :class="['w-3 rounded-t-md transition-all sm:w-3.5', barClass(step)]"
                :style="{ height: `${step.heightPct}%` }"
              />
              <!-- 等级徽章：当前等级用 md 凸显，其它用 sm -->
              <LevelBadge :level="step.level" :size="step.isCurrent ? 'md' : 'sm'" />
            </div>
          </div>
        </div>
      </article>
    </div>

    <!-- 经验任务 / 经验记录 tab -->
    <section class="rounded-lg border border-slate-100 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <header class="flex items-center gap-6 border-b border-slate-100 px-5 dark:border-slate-800">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          type="button"
          :class="[
            'relative h-12 text-sm font-semibold transition',
            activeTab === tab.key
              ? 'text-blue-600 dark:text-blue-300'
              : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
          ]"
          @click="activeTab = tab.key"
        >
          {{ t(tab.labelKey) }}
          <span
            v-if="activeTab === tab.key"
            class="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-blue-600 dark:bg-blue-400"
          />
        </button>
      </header>

      <div class="p-5">
        <!-- Tab: 经验任务 -->
        <div v-if="activeTab === 'tasks'" class="space-y-6">
          <div v-if="growthPending && !stats" class="py-8 text-center text-sm text-slate-400">
            {{ t('common.loading') }}
          </div>

          <!-- 每日任务 -->
          <section v-if="dailyTasks.length">
            <h3 class="mb-3 flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-200">
              <!-- 蓝色竖条标识：与"一次性任务"的橙条一起构成视觉分类，呼应参考稿的彩色 leading bar -->
              <span class="h-4 w-1 rounded-sm bg-blue-500" aria-hidden="true" />
              {{ t('account.growth.tasks.daily') }}
            </h3>
            <ul class="grid gap-3 lg:grid-cols-2">
              <li
                v-for="task in dailyTasks"
                :key="task.taskCode || task.name"
                class="rounded-md border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950"
              >
                <div class="flex items-start justify-between gap-3">
                  <div class="min-w-0 flex-1">
                    <div class="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{{ task.name }}</div>
                    <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span
                        v-if="task.rewardExp"
                        class="inline-flex items-center gap-0.5 rounded bg-amber-50 px-1.5 py-0.5 text-[0.6875rem] font-bold text-amber-600 dark:bg-amber-950/40 dark:text-amber-300"
                      >
                        <UIcon name="i-lucide-zap" class="size-3" /> +{{ task.rewardExp }}
                      </span>
                      <span
                        v-if="task.rewardPoints"
                        class="inline-flex items-center gap-0.5 rounded bg-rose-50 px-1.5 py-0.5 text-[0.6875rem] font-bold text-rose-600 dark:bg-rose-950/40 dark:text-rose-300"
                      >
                        <UIcon name="i-lucide-coins" class="size-3" /> +{{ task.rewardPoints }}
                      </span>
                    </div>
                  </div>
                  <span class="shrink-0 font-mono text-xs text-slate-500 dark:text-slate-400">
                    {{ task.doneCount }}/{{ task.totalCount }}
                  </span>
                </div>
                <div class="mt-2 h-1 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    class="h-full rounded-full bg-blue-500 transition-all"
                    :style="{ width: `${taskProgress(task)}%` }"
                  />
                </div>
              </li>
            </ul>
          </section>

          <!-- 推荐任务（一次性） -->
          <section v-if="onceTasks.length">
            <h3 class="mb-3 flex items-center gap-2 text-sm font-bold text-slate-700 dark:text-slate-200">
              <!-- 橙色竖条：区分一次性任务与每日任务的视觉色 -->
              <span class="h-4 w-1 rounded-sm bg-orange-500" aria-hidden="true" />
              {{ t('account.growth.tasks.recommended') }}
            </h3>
            <ul class="grid gap-3 lg:grid-cols-2">
              <li
                v-for="task in onceTasks"
                :key="task.taskCode || task.name"
                class="rounded-md border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950"
              >
                <div class="flex items-start justify-between gap-3">
                  <div class="min-w-0 flex-1">
                    <div class="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">{{ task.name }}</div>
                    <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span
                        v-if="task.rewardPoints"
                        class="inline-flex items-center gap-0.5 rounded bg-rose-50 px-1.5 py-0.5 text-[0.6875rem] font-bold text-rose-600 dark:bg-rose-950/40 dark:text-rose-300"
                      >
                        <UIcon name="i-lucide-coins" class="size-3" /> +{{ task.rewardPoints }}
                      </span>
                      <span
                        v-if="task.rewardExp"
                        class="inline-flex items-center gap-0.5 rounded bg-amber-50 px-1.5 py-0.5 text-[0.6875rem] font-bold text-amber-600 dark:bg-amber-950/40 dark:text-amber-300"
                      >
                        <UIcon name="i-lucide-zap" class="size-3" /> +{{ task.rewardExp }}
                      </span>
                    </div>
                  </div>
                  <div class="shrink-0 text-right">
                    <div class="font-mono text-xs"
                      :class="task.doneCount > 0 ? 'text-blue-600 dark:text-blue-300' : 'text-slate-500 dark:text-slate-400'">
                      <span v-if="task.doneCount > 0" class="font-bold">{{ task.doneCount }}</span><span v-else>{{ task.doneCount }}</span>/{{ task.totalCount }}
                    </div>
                  </div>
                </div>
                <div class="mt-2 h-1 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    class="h-full rounded-full bg-blue-500 transition-all"
                    :style="{ width: `${taskProgress(task)}%` }"
                  />
                </div>
              </li>
            </ul>
          </section>

          <div v-if="!growthPending && !dailyTasks.length && !onceTasks.length" class="py-12 text-center text-sm text-slate-400">
            {{ t('account.growth.tasks.empty') }}
          </div>
        </div>

        <!-- Tab: 经验记录 -->
        <div v-else>
          <div v-if="growthPending && !stats" class="py-12 text-center text-sm text-slate-400">
            {{ t('common.loading') }}
          </div>
          <div v-else-if="!recentLogs.length" class="flex flex-col items-center justify-center gap-3 py-16">
            <div class="grid size-32 place-items-center rounded-full bg-slate-50 text-slate-300 dark:bg-slate-800 dark:text-slate-600">
              <UIcon name="i-lucide-inbox" class="size-16" />
            </div>
            <p class="text-sm text-slate-400">{{ t('account.growth.expLog.empty') }}</p>
          </div>
          <ul v-else class="divide-y divide-slate-100 dark:divide-slate-800">
            <li v-for="(log, idx) in recentLogs" :key="idx" class="flex items-center justify-between gap-3 py-3 text-sm">
              <div class="min-w-0 flex-1 truncate text-slate-700 dark:text-slate-200">{{ log.description }}</div>
              <span class="shrink-0 text-xs text-slate-400">{{ log.createTime }}</span>
              <span :class="['shrink-0 font-mono font-bold tabular-nums', log.changeExp >= 0 ? 'text-emerald-600 dark:text-emerald-300' : 'text-rose-600 dark:text-rose-300']">
                {{ log.changeExp >= 0 ? '+' : '' }}{{ log.changeExp }} EXP
              </span>
            </li>
          </ul>
        </div>
      </div>
    </section>
  </section>
</template>
