<script setup lang="ts">
/**
 * 签到日历视图组件。
 *
 * 抽离自 [CheckInPopover.vue](../layout/CheckInPopover.vue) 的栅格逻辑，
 * 让顶栏 popover（紧凑版）和成长中心页（放大版 + 周期奖励行）共用同一份渲染。
 *
 * 设计取舍：
 * - 组件不持有数据，calendar 由父组件从 [useCheckIn](../../composables/user/useCheckIn.ts) 注入。
 *   这样 popover 与成长中心页天然共享同一份模块级状态——任何一处签到，另一处立即同步。
 * - size: 'sm' 占用小（顶栏 popover 用），'lg' 占用大（成长中心页用）。
 * - showCycleRewards: 是否在日历下方展示周期奖励 7 格。仅 'lg' 推荐打开。
 */
import { computed } from 'vue'
import { useI18n } from '#imports'
import type { SignInCalendarVO } from '../../services/user/growth'

const props = withDefaults(defineProps<{
  calendar: SignInCalendarVO | null
  size?: 'sm' | 'lg'
  showCycleRewards?: boolean
}>(), {
  size: 'sm',
  showCycleRewards: false
})

const { t, tm } = useI18n()
const weekdays = computed(() => tm('checkIn.weekdays') as string[])

interface CalendarCell {
  key: string
  day: number | null
  signed: boolean
  isToday: boolean
}

const cells = computed<CalendarCell[]>(() => {
  const data = props.calendar
  if (!data) return []
  // firstDayOfWeekSunday: 周日=1..周六=7，对应 grid 起始偏移
  const offset = data.firstDayOfWeekSunday - 1
  const signedSet = new Set(data.signedDays)
  const result: CalendarCell[] = []
  for (let i = 0; i < offset; i++) {
    result.push({ key: `pad-${i}`, day: null, signed: false, isToday: false })
  }
  for (let day = 1; day <= data.daysInMonth; day++) {
    result.push({
      key: `day-${day}`,
      day,
      signed: signedSet.has(day),
      isToday: data.todayDay === day
    })
  }
  return result
})

const cellSizeClass = computed(() => props.size === 'lg' ? 'size-10 text-sm' : 'size-8 text-xs')
const gapClass = computed(() => props.size === 'lg' ? 'gap-2' : 'gap-1.5')
</script>

<template>
  <div data-testid="signin-calendar" :data-size="size" class="select-none">
    <div class="grid grid-cols-7 text-center">
      <div
        v-for="weekday in weekdays"
        :key="weekday"
        class="text-xs font-medium text-slate-400"
      >
        {{ weekday }}
      </div>
    </div>

    <div :class="['mt-2 grid grid-cols-7', gapClass]">
      <div
        v-for="cell in cells"
        :key="cell.key"
        data-testid="signin-day"
        :data-day="cell.day ?? ''"
        :class="[
          'mx-auto grid place-items-center rounded-md font-medium transition',
          cellSizeClass,
          cell.day === null
            ? 'invisible'
            : cell.signed
              ? 'is-checked bg-blue-600 text-white shadow-sm dark:bg-blue-500'
              : 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500',
          cell.isToday && !cell.signed
            ? 'ring-2 ring-blue-500 ring-offset-1 ring-offset-white dark:ring-offset-slate-950'
            : '',
          cell.isToday && cell.signed ? 'ring-2 ring-blue-300/60' : ''
        ]"
      >
        {{ cell.day ?? '' }}
      </div>
    </div>

    <div
      v-if="showCycleRewards && calendar?.cycleRewards?.length"
      data-testid="signin-cycle-rewards"
      class="mt-6 rounded-[var(--md-sys-shape-extra-large)] border border-slate-100 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/40"
    >
      <div class="mb-3 flex items-center justify-between text-xs">
        <span class="font-semibold text-slate-600 dark:text-slate-300">{{ t('checkIn.cycleRewardsTitle') }}</span>
        <span class="text-slate-400">{{ t('checkIn.streakDays', { days: calendar.continueDays }) }}</span>
      </div>
      <div class="flex flex-wrap gap-2">
        <div
          v-for="reward in calendar.cycleRewards"
          :key="reward.dayNumber"
          class="flex min-w-16 flex-col items-center gap-1 rounded-lg border px-2 py-2 text-center"
          :class="reward.dayNumber <= calendar.continueDays
            ? 'border-blue-200 bg-blue-50 text-blue-600 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-300'
            : reward.dayNumber === calendar.nextCycleDay
              ? 'border-blue-300 bg-white text-blue-600 ring-2 ring-blue-200 dark:border-blue-800 dark:bg-slate-900 dark:text-blue-300'
              : 'border-slate-100 bg-white text-slate-400 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-500'"
        >
          <span class="text-[0.625rem] font-semibold">{{ t('checkIn.dayLabel', { day: reward.dayNumber }) }}</span>
          <span class="text-xs font-bold">+{{ reward.rewardPoints }}</span>
          <span class="text-[0.625rem]">+{{ reward.rewardExp }} EXP</span>
        </div>
      </div>
    </div>
  </div>
</template>
